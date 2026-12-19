import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Receipt,
  Download,
  Mail,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building2,
  FileText,
  DollarSign,
  Printer,
  Calendar,
  CreditCard,
  Edit,
  ExternalLink,
  Send,
  Sparkles,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  User,
  MapPin,
  X,
  FileCheck2,
  QrCode,
  Trash2,
  RotateCcw,
  Share2,
  Copy,
  Check,
  MessageSquare,
  BellPlus,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { openEmailCompose } from '@/lib/emailCompose';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/ui/dialog';
import { notifySuccess, notifyError } from '@/lib/notify';
import { downloadGeneratedDocumentPdf, sanitizeDocumentHtml } from '@/lib/clientPdfDownload';
import {
  buildInvoiceDocumentData,
  buildUnifiedInvoiceGeneratePayload,
  fetchFullInvoiceIfIncomplete,
  normalizeInvoiceForDocument,
} from '@/lib/invoiceDocumentPayload';
import { loadModuleDocumentSettings } from '@/lib/watermarkHelper';
import { numberToWords } from '@/lib/numberToWords';
import {
  evaluateFilenameFormula,
  getSavedFilenameFormula,
  getSavedDateFormat,
} from '@/lib/filenameFormula';
import { InvoicePreviewModal } from '@/components/common/InvoicePreviewModal';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';
import { QuickEditField } from '@/components/common/QuickEditField';
import { RecordFieldRow } from '@/components/common/RecordFieldRow';
import { quickEditRecord } from '@/lib/quickEditApi';
import { formatAppDate, formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { escapeHtml } from '@/lib/utils';

export interface InvoiceDetail {
  id: string;
  invoice_number: string;
  customer_id?: string;
  customer_public_id?: string;
  customer_org_record_id?: string;
  customer_name: string;
  customer_gstin?: string;
  customer_email?: string;
  customer_phone?: string;
  billing_address?: string;
  shipping_address?: string;
  place_of_supply?: string;
  issue_date: string;
  due_date: string | null;
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'PARTIALLY_PAID' | 'OVERDUE' | 'CANCELLED';
  subtotal: string | number;
  tax_total: string | number;
  grand_total: string | number;
  amount_paid: string | number;
  balance_due: string | number;
  items?: any[];
  notes?: string;
  terms_conditions?: string;
  payment_method?: string;
  payment_mode?: string;
  irn?: string | null;
  ack_no?: string | null;
  ack_date?: string | null;
  einvoice_qr_data?: string | null;
  einvoice_status?: string | null;
  eway_bill_no?: string | null;
  eway_bill_valid_till?: string | null;
  transporter_name?: string | null;
  vehicle_no?: string | null;
  bank_name?: string;
  issue_snapshot?: any;
  cancellation_reason?: string;
  cancelled_at?: string;
  created_at: string;
  payments?: Array<{
    id: string;
    payment_number?: string;
    payment_date?: string;
    payment_mode?: string;
    amount?: number | string;
    allocated_amount?: number | string;
    reference_number?: string;
    is_direct_link?: boolean;
    notes?: string;
  }>;
}

export interface DocumentTemplate {
  id: string;
  name: string;
  module_api_name: string;
  is_default: boolean;
  version: number;
  header_layout?: string;
  color_theme?: string;
  accent_color?: string;
}

interface InvoiceDetailViewProps {
  token: string;
  companyId: string;
  invoice: InvoiceDetail;
  activeCompany?: any;
  isGstRegistered?: boolean;
  onBack: () => void;
  onRefreshInvoice?: () => void;
  onEdit?: (invoice: InvoiceDetail) => void;
  onRecordPayment?: (invoice: InvoiceDetail) => void;
  onIssueCreditNote?: (invoice: InvoiceDetail) => void;
  onCancelInvoice?: (invoice: InvoiceDetail) => void;
}

export const InvoiceDetailView: React.FC<InvoiceDetailViewProps> = ({
  token,
  companyId,
  invoice: initialInvoice,
  activeCompany,
  isGstRegistered = true,
  onBack,
  onRefreshInvoice,
  onEdit,
  onRecordPayment,
  onIssueCreditNote,
  onCancelInvoice,
}) => {
  const [invoice, setInvoice] = useState<InvoiceDetail>(initialInvoice);
  useUserDateTimePreferences();
  const [activeTab, setActiveTab] = useState<'details' | 'preview' | 'payments' | 'emails' | 'timeline'>('details');
  const [emailsRefreshSignal, setEmailsRefreshSignal] = useState<number>(0);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);

  // Share & Collection Portal State
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const [loadingPortalLink, setLoadingPortalLink] = useState<boolean>(false);
  const [portalLinkData, setPortalLinkData] = useState<{
    portalUrl: string;
    whatsappUrl: string;
    viewCount: number;
    paymentClaimedAt?: string | null;
    claimedUtr?: string | null;
    claimedAmount?: number | null;
  } | null>(null);
  const [sharePhone, setSharePhone] = useState<string>(invoice.customer_phone || '');
  const [shareEmail, setShareEmail] = useState<string>(invoice.customer_email || '');
  const [shareMessage, setShareMessage] = useState<string>('');
  const [sendingCollectionChannel, setSendingCollectionChannel] = useState<'EMAIL' | 'WHATSAPP' | null>(null);
  const [copiedPortalLink, setCopiedPortalLink] = useState<boolean>(false);

  // PDF Download State
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [hideGstInTotals, setHideGstInTotals] = useState<boolean>(false);

  // Already Paid Reversal State
  const [reverseConfirm, setReverseConfirm] = useState<
    | { mode: 'all'; amount: number }
    | { mode: 'single'; paymentId: string; paymentNumber?: string; amount: number }
    | null
  >(null);
  const [reversingPayment, setReversingPayment] = useState<boolean>(false);
  const [generatingIrn, setGeneratingIrn] = useState<boolean>(false);
  const [savingEwayBill, setSavingEwayBill] = useState<boolean>(false);
  const [ewayNo, setEwayNo] = useState<string>(initialInvoice.eway_bill_no || '');
  const [ewayValidTill, setEwayValidTill] = useState<string>(
    initialInvoice.eway_bill_valid_till ? String(initialInvoice.eway_bill_valid_till).slice(0, 10) : ''
  );
  const [transporterName, setTransporterName] = useState<string>(initialInvoice.transporter_name || '');
  const [vehicleNo, setVehicleNo] = useState<string>(initialInvoice.vehicle_no || '');

  // Sync if parent refreshes initialInvoice prop
  useEffect(() => {
    setInvoice((prev) => (prev.id === initialInvoice.id ? { ...prev, ...initialInvoice } : initialInvoice));
    setEwayNo(initialInvoice.eway_bill_no || '');
    setEwayValidTill(
      initialInvoice.eway_bill_valid_till ? String(initialInvoice.eway_bill_valid_till).slice(0, 10) : ''
    );
    setTransporterName(initialInvoice.transporter_name || '');
    setVehicleNo(initialInvoice.vehicle_no || '');
  }, [initialInvoice]);

  const handleGenerateEInvoice = async () => {
    setGeneratingIrn(true);
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}/einvoice/generate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to generate GST E-Invoice IRN.');
      }
      if (json.data?.invoice) {
        setInvoice((prev) => ({ ...prev, ...json.data.invoice }));
      }
      notifySuccess('GST E-Invoice IRN generated & stored.');
      onRefreshInvoice?.();
    } catch (err: any) {
      notifyError(err.message || 'E-Invoice generation failed.');
    } finally {
      setGeneratingIrn(false);
    }
  };

  const handleDownloadIrpJson = async () => {
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}/einvoice/irp-json`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Unable to export IRP JSON.');
      }
      const blob = new Blob([JSON.stringify(json.data || json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `IRP_${invoice.invoice_number}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notifySuccess('Downloaded NIC IRP v1.1 JSON.');
    } catch (err: any) {
      notifyError(err.message || 'Failed to export IRP JSON.');
    }
  };

  const handleSaveEwayBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ewayNo.trim()) {
      notifyError('Enter a 12-digit E-Way Bill number.');
      return;
    }
    setSavingEwayBill(true);
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}/eway-bill`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ewayBillNo: ewayNo.trim(),
          ewayBillValidTill: ewayValidTill || undefined,
          transporterName: transporterName.trim() || undefined,
          vehicleNo: vehicleNo.trim().toUpperCase() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to save E-Way Bill.');
      }
      if (json.data) {
        setInvoice((prev) => ({ ...prev, ...json.data }));
      }
      notifySuccess('E-Way Bill metadata saved.');
      onRefreshInvoice?.();
    } catch (err: any) {
      notifyError(err.message || 'Could not save E-Way Bill.');
    } finally {
      setSavingEwayBill(false);
    }
  };

  const handleQuickEditInvoice = async (patch: Record<string, any>) => {
    const updated = await quickEditRecord<InvoiceDetail>(
      `/api/v1/invoices/${invoice.id}`,
      token,
      companyId,
      patch
    );
    setInvoice((prev) => ({ ...prev, ...updated }));
    notifySuccess('Invoice updated.');
    onRefreshInvoice?.();
  };

  // Fetch company logo
  useEffect(() => {
    if (!companyId) return;
    fetch(`/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.data?.logoUrl) {
          setCompanyLogo(data.data.logoUrl);
        }
      })
      .catch(() => {});
  }, [companyId, token]);

  // 1. Fetch available document templates and preselect default
  useEffect(() => {
    const fetchTemplates = async () => {
      setLoadingTemplates(true);
      try {
        const res = await fetch('/api/v1/templates?module=INVOICES', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (res.ok && json.data && json.data.length > 0) {
          setTemplates(json.data);
          // Preselect company default or first template
          const def = json.data.find((t: DocumentTemplate) => t.is_default);
          if (def) {
            setSelectedTemplateId(def.id);
          } else {
            setSelectedTemplateId(json.data[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load templates:', err);
      } finally {
        setLoadingTemplates(false);
      }
    };
    fetchTemplates();
  }, [token]);

  // 2. Fetch full invoice details if items not loaded
  const reloadFullDetails = async () => {
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setInvoice((prev) => ({ ...prev, ...json.data }));
      }
    } catch (err) {
      console.error('Failed to fetch full invoice details:', err);
    }
  };

  useEffect(() => {
    reloadFullDetails();
  }, [invoice.id, token]);

  const handleConfirmReversePayment = async () => {
    if (!reverseConfirm) return;
    setReversingPayment(true);
    try {
      if (reverseConfirm.mode === 'all') {
        const res = await fetch(`/api/v1/invoices/${invoice.id}/reverse-payment`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason: 'Reversed mistake from Invoice Detail View' }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message || json?.message || 'Failed to reverse paid amount');
        }
        if (json?.data) {
          setInvoice((prev) => ({ ...prev, ...json.data, payments: json.data.payments || [] }));
        } else {
          await reloadFullDetails();
        }
        onRefreshInvoice?.();
        notifySuccess(
          'Paid amount reversed',
          `₹${reverseConfirm.amount.toFixed(2)} removed from ${invoice.invoice_number}. Balance due restored.`,
        );
      } else {
        const res = await fetch(`/api/v1/payments/${reverseConfirm.paymentId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message || json?.message || 'Failed to delete payment receipt');
        }
        await reloadFullDetails();
        onRefreshInvoice?.();
        notifySuccess(
          'Payment receipt deleted',
          `${reverseConfirm.paymentNumber || 'Receipt'} (₹${reverseConfirm.amount.toFixed(2)}) moved to Recycle Bin and invoice balance updated.`,
        );
      }
      setReverseConfirm(null);
    } catch (err: any) {
      notifyError('Failed to reverse payment', err?.message || 'Please try again.');
    } finally {
      setReversingPayment(false);
    }
  };

  // 3. Render live preview when template changes or preview tab opens
  const generatePreview = async (templateIdToUse?: string) => {
    const tmplId = templateIdToUse || selectedTemplateId || 'default';
    setLoadingPreview(true);
    try {
      const resolvedInvoice = await fetchFullInvoiceIfIncomplete(invoice, token);
      const normalizedDoc = normalizeInvoiceForDocument(resolvedInvoice, { isGstRegistered });
      const res = await fetch(`/api/v1/templates/${tmplId}/preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entityId: resolvedInvoice.id,
          moduleApiName: 'invoices',
          data: buildInvoiceDocumentData(resolvedInvoice, normalizedDoc, {
            isGstRegistered,
            copyTitle: 'ORIGINAL FOR RECIPIENT',
            hideGstInTotals,
          }),
        }),
      });
      const json = await res.json();
      if (res.ok && (json.data?.html || json.data?.rendered_html)) {
        const raw = json.data.rendered_html || json.data.html;
        const isSwipeSheet = raw.includes('swipe-invoice-sheet');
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
          .replace(/\bbody\s*\{/gi, '.invoice-tab-preview-container, .invoice-template-body-wrap {')
          .replace(/\bbody\s*,/gi, '.invoice-tab-preview-container, .invoice-template-body-wrap,');

        scoped = sanitizeDocumentHtml(scoped);

        const extraCss = `
          <link rel="stylesheet" href="/fonts/template-fonts.css" />
          <style>
            .invoice-tab-preview-container {
              width: 100% !important;
              max-width: 100% !important;
              box-sizing: border-box !important;
              padding: ${previewPadding} !important;
              background-color: #ffffff !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: flex-start !important;
              position: relative !important;
            }
            .invoice-tab-preview-container *,
            .invoice-tab-preview-container *::before,
            .invoice-tab-preview-container *::after {
              box-sizing: border-box !important;
            }
            .invoice-tab-preview-container .invoice-template-body-wrap {
              width: 100% !important;
              box-sizing: border-box !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: flex-start !important;
              flex: 1 0 auto !important;
            }
            .invoice-tab-preview-container table,
            .invoice-tab-preview-container [data-block],
            .invoice-tab-preview-container [data-block="table"],
            .invoice-tab-preview-container [data-block="line-items"],
            .invoice-tab-preview-container [data-block="totals"],
            .invoice-tab-preview-container [data-block="columns"],
            .invoice-tab-preview-container [data-block="image-text"],
            .invoice-tab-preview-container [data-block="text"],
            .invoice-tab-preview-container .header-grid,
            .invoice-tab-preview-container .items-grid-table,
            .invoice-tab-preview-container .totals-bank-grid,
            .invoice-tab-preview-container .footer-sign-row {
              width: 100% !important;
              max-width: 100% !important;
              min-width: 0 !important;
              box-sizing: border-box !important;
              table-layout: fixed !important;
              margin-left: 0 !important;
              margin-right: 0 !important;
            }
            .invoice-tab-preview-container table:not([data-block="table"]:not([data-line-items="true"])) {
              border-collapse: collapse;
            }
            .invoice-tab-preview-container table[data-block="table"]:not([data-line-items="true"]) {
              border-collapse: collapse;
            }
            .invoice-tab-preview-container table[data-border-radius]:not([data-border-radius="0"]):not([data-border-radius=""]),
            .invoice-tab-preview-container table[style*="border-radius"]:not([style*="border-radius: 0"]):not([style*="border-radius:0"]):not([style*="border-radius: 0px"]):not([style*="border-radius:0px"]) {
              border-collapse: separate !important;
              border-spacing: 0 !important;
              overflow: hidden !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"] {
              border-collapse: collapse !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"],
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"],
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"] {
              border-collapse: collapse !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) {
              border-top: 1.5px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) {
              border-right: 1.5px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-bottom="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-bottom="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-bottom="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-bottom="false"]) {
              border-bottom: 1.5px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]),
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) {
              border-left: 1.5px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > tbody > tr > td:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > tbody > tr > td:first-child {
              border-left: 1px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > tbody > tr > td:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > tbody > tr > td:last-child {
              border-right: 1px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th {
              border-top: 1px solid #94a3b8 !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="false"],
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="horizontal"],
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="borderless"] {
              border: none !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:first-child {
              border-left: none !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:last-child {
              border-right: none !important;
            }
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-border="false"] > thead > tr:first-child > th,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="horizontal"] > thead > tr:first-child > th,
            .invoice-tab-preview-container table[data-line-items="true"][data-border-style="borderless"] > thead > tr:first-child > th {
              border-top: none !important;
            }
            .invoice-tab-preview-container table[data-outer-top="false"],
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-top="false"],
            .invoice-tab-preview-container table[data-outer-top="false"] > thead,
            .invoice-tab-preview-container table[data-outer-top="false"] > thead > tr:first-child,
            .invoice-tab-preview-container table[data-outer-top="false"] thead th,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-top="false"] > thead > tr:first-child > th,
            .invoice-tab-preview-container table[data-outer-top="false"] > tbody:first-child > tr:first-child > td,
            .invoice-tab-preview-container table[data-outer-top="false"] > tbody:first-child > tr:first-child > th,
            .invoice-tab-preview-container table[data-line-items="true"][style*="border-top: none"],
            .invoice-tab-preview-container table[data-line-items="true"][style*="border-top:none"],
            .invoice-tab-preview-container table[data-line-items="true"][style*="border-top: 0"],
            .invoice-tab-preview-container table[data-line-items="true"][style*="border-top: none"] thead th,
            .invoice-tab-preview-container table[data-line-items="true"][style*="border-top:none"] thead th,
            .invoice-tab-preview-container table[data-line-items="true"][style*="border-top: 0"] thead th {
              border-top: none !important;
            }
            .invoice-tab-preview-container table[data-outer-right="false"],
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-right="false"],
            .invoice-tab-preview-container table[data-outer-right="false"] > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-outer-right="false"] > tbody > tr > td:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-right="false"] > thead > tr > th:last-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-right="false"] > tbody > tr > td:last-child {
              border-right: none !important;
            }
            .invoice-tab-preview-container table[data-outer-bottom="false"],
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-bottom="false"] {
              border-bottom: none !important;
            }
            .invoice-tab-preview-container table[data-outer-bottom="false"][data-outer-border="true"] > tbody > tr:last-child > td {
              border-bottom: none !important;
            }
            .invoice-tab-preview-container table[data-outer-left="false"],
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-left="false"],
            .invoice-tab-preview-container table[data-outer-left="false"] > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-outer-left="false"] > tbody > tr > td:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-left="false"] > thead > tr > th:first-child,
            .invoice-tab-preview-container table[data-line-items="true"][data-outer-left="false"] > tbody > tr > td:first-child {
              border-left: none !important;
            }
            .invoice-tab-preview-container table[data-h-lines="false"] tbody td,
            .invoice-tab-preview-container table[data-border-style="vertical"] tbody td,
            .invoice-tab-preview-container table[data-border-style="outline"] tbody td,
            .invoice-tab-preview-container table[data-border-style="borderless"] tbody td {
              border-bottom: none !important;
            }
            .invoice-tab-preview-container table[data-header-line="false"] thead th {
              border-bottom: none !important;
            }
            .invoice-tab-preview-container table[data-v-lines="false"] th:not(:last-child),
            .invoice-tab-preview-container table[data-v-lines="false"] td:not(:last-child),
            .invoice-tab-preview-container table[data-border-style="horizontal"] th:not(:last-child),
            .invoice-tab-preview-container table[data-border-style="horizontal"] td:not(:last-child),
            .invoice-tab-preview-container table[data-border-style="outline"] th:not(:last-child),
            .invoice-tab-preview-container table[data-border-style="outline"] td:not(:last-child),
            .invoice-tab-preview-container table[data-border-style="borderless"] th:not(:last-child),
            .invoice-tab-preview-container table[data-border-style="borderless"] td:not(:last-child) {
              border-right: none !important;
            }
            .invoice-tab-preview-container [data-block="text"] {
              margin-top: 4px !important;
              margin-bottom: 14px !important;
              box-sizing: border-box !important;
            }
            .invoice-tab-preview-container [data-block="line-items"] {
              margin-top: 0 !important;
              margin-bottom: 16px !important;
              box-sizing: border-box !important;
            }
            .invoice-tab-preview-container [data-block="line-items"][data-space-after="0"],
            .invoice-tab-preview-container [data-block="line-items"][data-margin="0"],
            .invoice-tab-preview-container [data-block="line-items"][style*="margin: 0"],
            .invoice-tab-preview-container [data-block="line-items"][style*="margin:0"],
            .invoice-tab-preview-container td [data-block="line-items"],
            .invoice-tab-preview-container th [data-block="line-items"] {
              margin-top: 0 !important;
              margin-bottom: 0 !important;
              margin: 0 !important;
            }
            .invoice-tab-preview-container td:has(> [data-block]),
            .invoice-tab-preview-container th:has(> [data-block]),
            .invoice-tab-preview-container td:has([data-block="line-items"]),
            .invoice-tab-preview-container th:has([data-block="line-items"]),
            .invoice-tab-preview-container td:has([data-block="table"]),
            .invoice-tab-preview-container th:has([data-block="table"]),
            .invoice-tab-preview-container td[data-cell-padding="0"],
            .invoice-tab-preview-container th[data-cell-padding="0"],
            .invoice-tab-preview-container td[style*="padding: 0"],
            .invoice-tab-preview-container td[style*="padding:0"],
            .invoice-tab-preview-container th[style*="padding: 0"],
            .invoice-tab-preview-container th[style*="padding:0"] {
              padding: 0 !important;
            }
            .invoice-tab-preview-container [data-block="totals"],
            .invoice-tab-preview-container .totals-bank-grid {
              margin-top: 16px !important;
              margin-bottom: 0 !important;
              box-sizing: border-box !important;
            }
            .invoice-tab-preview-container [data-block="totals"] > div:only-child,
            .invoice-tab-preview-container [data-block="totals"] > .right-pane:last-child {
              margin-left: auto !important;
            }
            .invoice-tab-preview-container .right-pane .calc-row,
            .invoice-tab-preview-container .right-pane .grand-total-row {
              display: flex !important;
              justify-content: space-between !important;
              align-items: center !important;
            }
            .invoice-tab-preview-container [data-block="totals"] > div:first-child:not(:last-child):not([style*="margin-left"]),
            .invoice-tab-preview-container [data-block="bank-details"]:not([style*="margin-left"]),
            .invoice-tab-preview-container .bank-details-box:not([style*="margin-left"]) {
              margin-left: 10px !important;
            }
            .invoice-tab-preview-container [data-block="totals"] > div:last-child:not([style*="margin-right"]),
            .invoice-tab-preview-container .totals-table:not([style*="margin-right"]) {
              margin-right: 10px !important;
            }
            .invoice-tab-preview-container .totals-bank-grid .right-pane .calc-row,
            .invoice-tab-preview-container .totals-bank-grid .right-pane .grand-total-row {
              padding-right: 24px !important;
            }
            .invoice-tab-preview-container [data-block="columns"] {
              margin-top: 16px !important;
              margin-bottom: 16px !important;
              box-sizing: border-box !important;
            }
            .invoice-tab-preview-container table td,
            .invoice-tab-preview-container table th,
            .invoice-tab-preview-container table tr {
              box-sizing: border-box !important;
              word-break: break-word !important;
              overflow-wrap: break-word !important;
              vertical-align: top;
            }
          </style>
        `;

        setPreviewHtml(`${scoped}\n${extraCss}`);
      }
    } catch (err) {
      console.error('Preview error:', err);
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'preview') {
      generatePreview(selectedTemplateId || 'default');
    }
  }, [activeTab, selectedTemplateId, hideGstInTotals]);

  // 4. Download PDF unified with Preview & Download flow
  const handleDownloadInvoice = async () => {
    setDownloadingPdf(true);
    setStatusMessage('Generating PDF with selected template...');
    try {
      const resolvedInvoice = await fetchFullInvoiceIfIncomplete(invoice, token);
      if (resolvedInvoice !== invoice) {
        setInvoice((prev) => ({ ...prev, ...resolvedInvoice }));
      }
      const formula = getSavedFilenameFormula();
      const dateFormat = getSavedDateFormat();
      const computedFilename = evaluateFilenameFormula(
        formula,
        {
          invoiceNumber: resolvedInvoice.invoice_number,
          customerName: resolvedInvoice.customer_name,
          companyName: activeCompany?.displayName || 'AK ENTERPRISES',
          issueDate: resolvedInvoice.issue_date,
          dueDate: resolvedInvoice.due_date || undefined,
          grandTotal: resolvedInvoice.grand_total,
        },
        dateFormat
      );

      const docSettings = loadModuleDocumentSettings('INVOICES');
      const dlResult = await downloadGeneratedDocumentPdf({
        token,
        filename: computedFilename,
        generatePayload: buildUnifiedInvoiceGeneratePayload(resolvedInvoice, {
          moduleApiName: 'invoices',
          templateId: selectedTemplateId,
          isGstRegistered,
          copyTitle: 'ORIGINAL FOR RECIPIENT',
          hideGstInTotals,
        }),
        orientation: docSettings?.pdfOrientation === 'landscape' ? 'LANDSCAPE' : 'PORTRAIT',
      });

      if (!dlResult.ok) {
        // Fallback printable window
        const printWin = window.open('', '_blank');
        if (printWin) {
          printWin.document.write(`
            <html>
              <head>
                <title>${escapeHtml(computedFilename)}</title>
                <style>
                  body { font-family: -apple-system, sans-serif; padding: 30px; color: #1e293b; }
                  table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                  th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
                  th { background: #f8fafc; font-size: 12px; }
                  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 15px; }
                  .total-row { font-weight: bold; font-size: 14px; background: #f1f5f9; }
                </style>
              </head>
              <body>
                <div class="header">
                  <div>
                    <h2>${escapeHtml(activeCompany?.displayName || 'AK Enterprises')}</h2>
                    ${activeCompany?.gstin ? `<p style="font-size:12px;color:#64748b;">GSTIN: ${escapeHtml(activeCompany.gstin)}</p>` : ''}
                  </div>
                  <div style="text-align:right;">
                    <h3>TAX INVOICE</h3>
                    <p style="font-size:13px;font-weight:bold;">${escapeHtml(invoice.invoice_number)}</p>
                    <p style="font-size:12px;color:#64748b;">Date: ${escapeHtml(formatAppDate(invoice.issue_date))}</p>
                  </div>
                </div>
                <div style="margin-top:20px;font-size:12px;">
                  <strong>Billed To:</strong> ${escapeHtml(invoice.customer_name)} | Place of Supply: ${escapeHtml(invoice.place_of_supply || '33-Tamil Nadu')}
                </div>
                <table>
                  <thead>
                    <tr><th>#</th><th>Description</th><th>Qty</th><th>Rate (₹)</th><th>Tax</th><th>Total (₹)</th></tr>
                  </thead>
                  <tbody>
                    ${(invoice.items && invoice.items.length > 0
                      ? invoice.items
                      : [{ description: 'Catalog Products & Services', quantity: 1, unit_price: invoice.subtotal, tax_rate: isGstRegistered ? 5 : 0, total: invoice.grand_total }]
                    ).map((it: any, idx: number) => {
                      const row = normalizeLedgerItem(it);
                      return `
                      <tr>
                        <td>${idx + 1}</td>
                        <td>${escapeHtml(row.name)}${row.isTaxInclusive && row.taxRate > 0 ? ' (Incl. GST)' : ''}</td>
                        <td>${escapeHtml(row.qty)}</td>
                        <td>₹${row.unitPrice.toFixed(2)}</td>
                        <td>${row.taxRate}%</td>
                        <td>₹${row.total.toFixed(2)}</td>
                      </tr>
                    `;
                    }).join('')}
                    <tr class="total-row">
                      <td colspan="5" style="text-align:right;">${isGstRegistered ? 'Taxable Value:' : 'Subtotal:'}</td>
                      <td>₹${Number(invoice.subtotal).toFixed(2)}</td>
                    </tr>
                    ${isGstRegistered ? `<tr class="total-row">
                      <td colspan="5" style="text-align:right;">Total Output GST:</td>
                      <td>₹${Number(invoice.tax_total).toFixed(2)}</td>
                    </tr>` : ''}
                    <tr class="total-row" style="color:#2563eb;font-size:16px;">
                      <td colspan="5" style="text-align:right;">Grand Total:</td>
                      <td>₹${Number(invoice.grand_total).toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
                <div style="margin-top:30px;font-size:11px;color:#64748b;">
                  Computer generated electronic invoice. Thank you for your business.
                </div>
                <script>window.print();</script>
              </body>
            </html>
          `);
          printWin.document.close();
          printWin.document.title = computedFilename;
        }
      }
      const msg = 'Invoice document ready for download/print!';
      setStatusMessage(null);
      notifySuccess(msg);
    } catch (err: any) {
      const errMsg = `Download error: ${err.message}`;
      setStatusMessage(errMsg);
      notifyError(errMsg);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // 5b. Open Share & Collect modal (generates public Invoice Portal URL)
  const handleOpenShareModal = async () => {
    setShareModalOpen(true);
    setLoadingPortalLink(true);
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}/portal-link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Unable to generate portal link');
      }
      const d = json.data;
      setPortalLinkData(d);
      if (d.customerPhone && !sharePhone) setSharePhone(d.customerPhone);
      if (d.customerEmail && !shareEmail) setShareEmail(d.customerEmail);
      const dueAmt = Number(invoice.balance_due ?? invoice.grand_total ?? 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      setShareMessage(
        `Hello ${invoice.customer_name},\n\nHere is your invoice ${invoice.invoice_number} from ${activeCompany?.displayName || 'our team'} for ₹${dueAmt}.\n\nView invoice, download PDF, or pay online via UPI:\n${d.portalUrl}`
      );
    } catch (err: any) {
      notifyError(err?.message || 'Failed to prepare invoice payment link');
    } finally {
      setLoadingPortalLink(false);
    }
  };

  const handleCopyPortalUrl = () => {
    if (!portalLinkData?.portalUrl || !navigator.clipboard) return;
    navigator.clipboard.writeText(portalLinkData.portalUrl).then(() => {
      setCopiedPortalLink(true);
      notifySuccess('Invoice portal link copied.');
      window.setTimeout(() => setCopiedPortalLink(false), 1800);
    }).catch(() => {});
  };

  const handleSendCollectionChannel = async (channel: 'WHATSAPP' | 'EMAIL') => {
    setSendingCollectionChannel(channel);
    try {
      const res = await fetch(`/api/v1/invoices/${invoice.id}/send-collection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify({
          channel,
          phone: sharePhone.trim() || undefined,
          email: shareEmail.trim() || undefined,
          customMessage: shareMessage.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || `Failed to share via ${channel}`);
      }
      const d = json.data;
      if (channel === 'WHATSAPP') {
        if (d.whatsappSent) {
          notifySuccess('Payment link sent via WhatsApp Cloud API.');
        } else if (d.whatsappUrl) {
          window.open(d.whatsappUrl, '_blank', 'noopener,noreferrer');
          notifySuccess('Opened WhatsApp click-to-chat with your invoice payment link.');
        }
      } else {
        if (d.emailSent) {
          notifySuccess(`Payment link email sent to ${shareEmail}.`);
          setEmailsRefreshSignal((n) => n + 1);
        } else {
          notifyError(d.emailError || 'Email delivery reported an error.');
        }
      }
    } catch (err: any) {
      notifyError(err?.message || `Failed to send ${channel.toLowerCase()} message`);
    } finally {
      setSendingCollectionChannel(null);
    }
  };

  const normalizeLedgerItem = (item: any) => {
    const name = item.productName || item.product_name || item.item_name || item.name || item.description || 'Catalog Item';
    const description = item.description && item.description !== name ? String(item.description) : '';
    const hsn = item.hsnSac || item.hsn_sac || item.hsn_code || '1904';
    const qty = Number(item.quantity ?? item.qty ?? 1);
    const unitPrice = Number(item.unitPrice ?? item.unit_price ?? item.rate ?? item.sellingPrice ?? item.selling_price ?? 0);
    const discount = Number(item.discountPercent ?? item.discount_percent ?? item.discount ?? 0);
    const taxRate = isGstRegistered ? Number(item.taxRate ?? item.tax_rate ?? item.taxPercent ?? 0) : 0;
    const isTaxInclusive = Boolean(item.isTaxInclusive ?? item.is_tax_inclusive);
    const netAmount = item.netAmount !== undefined && item.netAmount !== null
      ? Number(item.netAmount)
      : Math.max(0, qty * unitPrice * (1 - discount / 100));
    const taxable = item.taxableValue !== undefined && item.taxableValue !== null
      ? Number(item.taxableValue)
      : item.taxable_amount !== undefined && item.taxable_amount !== null
        ? Number(item.taxable_amount)
        : (isTaxInclusive && taxRate > 0 ? Math.round((netAmount / (1 + taxRate / 100)) * 100) / 100 : netAmount);
    const tax = isGstRegistered
      ? Number(
          item.totalTax ?? item.tax_amount ??
          (taxRate > 0
            ? (isTaxInclusive ? Math.round((netAmount - taxable) * 100) / 100 : Math.round(((taxable * taxRate) / 100) * 100) / 100)
            : 0)
        )
      : 0;
    const total = Number(item.lineTotal ?? item.total ?? item.amount ?? (taxable + tax));
    return { name, description, hsn, qty, unitPrice, discount, taxRate, isTaxInclusive, taxable, tax, total };
  };

  const itemsList = invoice.items && invoice.items.length > 0 ? invoice.items : [
    {
      description: 'Standard Goods & Services',
      hsn_code: '1904',
      quantity: 1,
      unit_price: Number(invoice.subtotal),
      discount: 0,
      tax_rate: isGstRegistered && Number(invoice.subtotal) > 0
        ? Math.round((Number(invoice.tax_total || 0) / Number(invoice.subtotal)) * 100)
        : 0,
      taxable_amount: Number(invoice.subtotal),
      tax_amount: Number(invoice.tax_total),
      total: Number(invoice.grand_total),
    },
  ];

  const ledgerTotals = (() => {
    const invAny = invoice as any;
    const snapFin = invAny?.issue_snapshot?.financials || {};
    const subtotalNum = Number(invoice.subtotal ?? snapFin.subtotal ?? 0);
    const taxTotalNum = isGstRegistered ? Number(invoice.tax_total ?? snapFin.taxTotal ?? 0) : 0;
    const igstNum = isGstRegistered ? Number(invAny.igst_total ?? snapFin.igstTotal ?? 0) : 0;
    const rawCgst = Number(invAny.cgst_total ?? snapFin.cgstTotal ?? 0);
    const rawSgst = Number(invAny.sgst_total ?? snapFin.sgstTotal ?? 0);
    const cgstNum = isGstRegistered && igstNum <= 0
      ? (rawCgst > 0 ? rawCgst : Math.round((taxTotalNum / 2) * 100) / 100)
      : 0;
    const sgstNum = isGstRegistered && igstNum <= 0
      ? (rawSgst > 0 ? rawSgst : Math.round((taxTotalNum - cgstNum) * 100) / 100)
      : 0;
    const extraDiscountNum = Number(invAny.extra_discount ?? snapFin.extraDiscount ?? 0);
    const itemsGrossNum = Math.round(
      itemsList.reduce((sum: number, it: any) => {
        const q = Number(it.quantity ?? it.qty ?? 1) || 0;
        const p = Number(it.unitPrice ?? it.unit_price ?? it.rate ?? it.sellingPrice ?? it.selling_price ?? 0) || 0;
        return sum + (q * p);
      }, 0) * 100
    ) / 100;
    const itemsDiscountNum = Math.round(
      itemsList.reduce((sum: number, it: any) => {
        const explicitAmt = Number(it.discountAmount ?? it.discount_amount ?? 0);
        if (explicitAmt > 0) return sum + explicitAmt;
        const q = Number(it.quantity ?? it.qty ?? 1) || 0;
        const p = Number(it.unitPrice ?? it.unit_price ?? it.rate ?? it.sellingPrice ?? it.selling_price ?? 0) || 0;
        const discPct = Number(it.discountPercent ?? it.discount_percent ?? it.discount ?? 0) || 0;
        return sum + (discPct > 0 ? Math.round(q * p * (discPct / 100) * 100) / 100 : 0);
      }, 0) * 100
    ) / 100;
    const rawDbDiscount = Number(invAny.discount_total ?? snapFin.totalDiscount ?? 0);
    const totalDiscountNum = rawDbDiscount > 0
      ? rawDbDiscount
      : Math.round((itemsDiscountNum + extraDiscountNum) * 100) / 100;
    const itemDiscountOnlyNum = itemsDiscountNum > 0
      ? itemsDiscountNum
      : Math.max(0, Math.round((totalDiscountNum - extraDiscountNum) * 100) / 100);
    const grossTotalNum = itemsGrossNum > 0
      ? itemsGrossNum
      : Math.round((subtotalNum + itemDiscountOnlyNum) * 100) / 100;
    const hasTaxInclusiveItems = isGstRegistered && (
      Boolean(snapFin.hasTaxInclusiveItems) ||
      itemsList.some((it: any) => Boolean(it.is_tax_inclusive ?? it.isTaxInclusive ?? it.priceInclusive))
    );
    const itemsGrossInclGstNum = Math.round(
      itemsList.reduce((sum: number, it: any) => {
        const q = Number(it.quantity ?? it.qty ?? 1) || 0;
        const p = Number(it.unitPrice ?? it.unit_price ?? it.rate ?? it.sellingPrice ?? it.selling_price ?? 0) || 0;
        const lineGross = q * p;
        const isIncl = Boolean(it.is_tax_inclusive ?? it.isTaxInclusive ?? it.priceInclusive);
        const rate = isGstRegistered ? Number(it.taxRate ?? it.tax_rate ?? it.taxPercent ?? 0) || 0 : 0;
        return sum + (isIncl || rate <= 0 ? lineGross : Math.round((lineGross * (1 + rate / 100)) * 100) / 100);
      }, 0) * 100
    ) / 100;
    const grossTotalInclGstNum = Number(snapFin.grossTotalInclGst || 0) > 0
      ? Number(snapFin.grossTotalInclGst)
      : itemsGrossInclGstNum > 0
        ? itemsGrossInclGstNum
        : Math.round((subtotalNum + taxTotalNum + totalDiscountNum) * 100) / 100;
    const roundOffNum = Number(invAny.round_off ?? snapFin.roundOff ?? 0);
    const grandTotalNum = Number(invoice.grand_total ?? snapFin.grandTotal ?? 0);
    const amountPaidNum = Math.max(0, Number(invoice.amount_paid ?? snapFin.amountPaid ?? 0));
    const netAmountNum = Math.max(0, Math.round((grandTotalNum - amountPaidNum) * 100) / 100);
    const totalLedgerQty = itemsList.reduce((sum: number, it: any) => sum + (Number(it.quantity ?? it.qty ?? 1) || 0), 0);
    return {
      hasTaxInclusiveItems,
      grossTotalInclGstNum,
      grossTotalNum,
      subtotalNum,
      taxTotalNum,
      igstNum,
      cgstNum,
      sgstNum,
      extraDiscountNum,
      itemDiscountOnlyNum,
      totalDiscountNum,
      roundOffNum,
      grandTotalNum,
      amountPaidNum,
      netAmountNum,
      totalLedgerQty,
    };
  })();

  const formattedStatus = String(invoice.status || '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="-m-4 md:-m-6 h-[calc(100dvh-3.5rem)] flex flex-col overflow-hidden bg-background animate-in fade-in duration-150">
      {/* Fixed Top Action Header Bar (Tier 1) */}
      <header className="shrink-0 z-30 bg-card border-b border-border px-4 md:px-6 py-3 shadow-2xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <Button
            type="button"
            variant="cancel"
            size="sm"
            onClick={onBack}
            className="gap-1.5 text-xs h-8 px-2.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Invoices</span>
          </Button>

          {/* Action Controls: Edit, Preview, Download PDF, Share & Pay, Email Invoice */}
          <div className="flex flex-wrap items-center gap-2">
            {onEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onEdit(invoice)}
                className="h-8 px-2.5 text-xs gap-1.5 cursor-pointer font-medium text-foreground hover:bg-accent"
                title="Edit Invoice Information"
              >
                <Edit className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Edit</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsPreviewModalOpen(true);
              }}
              className="h-8 px-2.5 text-xs gap-1.5 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadInvoice}
              disabled={downloadingPdf}
              className="h-8 px-2.5 text-xs gap-1.5"
            >
              <Download className={`h-3.5 w-3.5 ${downloadingPdf ? 'animate-spin' : ''}`} />
              <span>Download PDF</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenShareModal}
              className="h-8 px-2.5 text-xs gap-1.5"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share &amp; Pay</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                openQuickReminder({
                  sourceType: 'INVOICE',
                  sourceId: invoice.id,
                  recordLabel: `${invoice.invoice_number} · ${invoice.customer_name || ''}`.replace(/ · $/, ''),
                })
              }
              className="h-8 px-2.5 text-xs gap-1.5"
            >
              <BellPlus className="h-3.5 w-3.5" />
              <span>Add Reminder</span>
            </Button>

            <Button
              type="button"
              variant="save"
              size="sm"
              onClick={() =>
                openEmailCompose({
                  entrySource: 'record',
                  moduleApiName: 'invoices',
                  sourceType: 'INVOICE',
                  sourceId: invoice.id,
                  customerId: invoice.customer_id || null,
                  recordLabel: `${invoice.invoice_number} · ${invoice.customer_name || ''}`.replace(/ · $/, ''),
                  defaultRecipientEmail: invoice.customer_email || '',
                  defaultRecipientName: invoice.customer_name || '',
                  defaultTemplateKey: 'INVOICE_FOLLOW_UP',
                  onSent: () => setEmailsRefreshSignal((n) => n + 1),
                })
              }
              className="h-8 px-3 text-xs gap-1.5"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email Invoice</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Scrollable Content Body (clips cleanly beneath fixed header) */}
      <div className="flex-1 min-h-0 overflow-y-auto pb-12 [scrollbar-gutter:stable]">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-5 space-y-5">
          {/* Tier 2: Invoice Identity Strip & Template Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/60">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-base font-bold text-primary tracking-tight">
                {invoice.invoice_number}
              </span>
              <QuickEditField
                label="Invoice Status"
                type="select"
                value={invoice.status}
                options={[
                  { value: 'DRAFT', label: 'Draft' },
                  { value: 'ISSUED', label: 'Issued' },
                  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
                  { value: 'PAID', label: 'Paid' },
                  { value: 'OVERDUE', label: 'Overdue' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]}
                onSave={(nextStatus) => handleQuickEditInvoice({ status: nextStatus })}
                displayValue={
                  <Badge
                    tone={
                      invoice.status === 'PAID'
                        ? 'success'
                        : invoice.status === 'OVERDUE'
                        ? 'destructive'
                        : invoice.status === 'CANCELLED'
                        ? 'outline'
                        : 'primary'
                    }
                    className="text-[11px] font-semibold"
                  >
                    {formattedStatus}
                  </Badge>
                }
              />
            </div>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
              <span>Billed to{' '}</span>
              {(invoice.customer_org_record_id || invoice.customer_public_id || invoice.customer_id) ? (
                <a
                  href={`#/customers/${encodeURIComponent(String(invoice.customer_org_record_id || invoice.customer_public_id || invoice.customer_id))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open customer details in new tab"
                  className="inline-flex items-center gap-1 font-bold text-foreground hover:text-primary hover:underline transition-colors"
                >
                  <span>{invoice.customer_name}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                </a>
              ) : (
                <strong className="text-foreground">{invoice.customer_name}</strong>
              )}{' '}
              <span>&bull; Place of Supply:</span>
              <QuickEditField
                label="Place of Supply"
                value={invoice.place_of_supply || ''}
                emptyText="33-Tamil Nadu"
                onSave={(nextPos) => handleQuickEditInvoice({ placeOfSupply: nextPos })}
                displayClassName="text-foreground/90 font-medium"
              />
            </p>
          </div>

          {/* Prepopulated Document Template Selector */}
          <div className="relative h-8 inline-flex items-center gap-1.5 bg-card border border-border rounded-lg pl-2.5 pr-2 text-xs shrink-0 self-start sm:self-auto max-w-full">
            <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="text-muted-foreground font-medium shrink-0">Template:</span>
            <select
              aria-label="Invoice Template"
              value={selectedTemplateId}
              onChange={(e) => {
                setSelectedTemplateId(e.target.value);
                if (activeTab === 'preview') {
                  generatePreview(e.target.value);
                }
              }}
              className="bg-transparent appearance-none pr-6 text-xs font-semibold text-foreground focus:outline-none cursor-pointer truncate max-w-[230px] sm:max-w-[260px]"
            >
              {templates.length > 0 ? (
                templates.map((tmpl) => (
                  <option key={tmpl.id} value={tmpl.id} className="bg-card text-foreground">
                    {tmpl.name} {tmpl.is_default ? '(Default)' : ''}
                  </option>
                ))
              ) : (
                <>
                  <option value="modern-tax">Modern Tax Invoice (Default)</option>
                  <option value="minimalist-clean">Minimalist Clean Invoice</option>
                  <option value="classic-gst">Classic GST Formal</option>
                  <option value="thermal-pos">Thermal POS Receipt</option>
                </>
              )}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          </div>
        </div>

      {statusMessage && (
        <div className={`p-3 rounded-xl text-xs flex items-center justify-between shadow-sm animate-in fade-in ${
          statusMessage.toLowerCase().includes('error') || statusMessage.toLowerCase().includes('fail')
            ? 'bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
            : 'bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
        }`}>
          <div className="flex items-center gap-2">
            {statusMessage.toLowerCase().includes('error') || statusMessage.toLowerCase().includes('fail') ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tabs Bar */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)}>
        <TabsList variant="segmented" className="w-full sm:w-auto">
          <TabsTrigger value="details" className="gap-1.5 text-xs">
            <FileText className="h-3.5 w-3.5" />
            <span>Full Invoice Details</span>
          </TabsTrigger>
          <TabsTrigger value="preview" className="gap-1.5 text-xs">
            <Eye className="h-3.5 w-3.5" />
            <span>Document Live Preview</span>
          </TabsTrigger>
          <TabsTrigger value="payments" className="gap-1.5 text-xs">
            <CreditCard className="h-3.5 w-3.5" />
            <span>Payments &amp; Collections</span>
          </TabsTrigger>
          <TabsTrigger value="emails" className="gap-1.5 text-xs">
            <Mail className="h-3.5 w-3.5" />
            <span>Emails</span>
          </TabsTrigger>
          <TabsTrigger value="timeline" className="gap-1.5 text-xs">
            <Clock className="h-3.5 w-3.5" />
            <span>Audit &amp; Timeline</span>
          </TabsTrigger>
        </TabsList>

        {/* ==================================================== */}
        {/* TAB 1: FULL INVOICE DETAILS */}
        {/* ==================================================== */}
        <TabsContent value="details" className="space-y-6 pt-4">
          {/* Financial Metrics Cards */}
          <div className={`grid grid-cols-2 ${isGstRegistered ? 'md:grid-cols-5' : 'md:grid-cols-4'} gap-3.5`}>
            <div className="bg-card border border-border p-4 rounded-xl shadow-2xs">
              <span className="text-[11px] font-medium text-muted-foreground">{isGstRegistered ? 'Taxable Value' : 'Subtotal'}</span>
              <div className="text-xl font-bold font-mono text-foreground mt-1">
                ₹{Number(invoice.subtotal).toFixed(2)}
              </div>
              <span className="text-[10px] text-muted-foreground">{isGstRegistered ? 'Pre-tax base value' : 'Items subtotal'}</span>
            </div>

            {isGstRegistered && (
              <div className="bg-card border border-border p-4 rounded-xl shadow-2xs">
                <span className="text-[11px] font-medium text-muted-foreground">Total Output GST</span>
                <div className="text-xl font-bold font-mono text-foreground mt-1">
                  ₹{Number(invoice.tax_total).toFixed(2)}
                </div>
                <span className="text-[10px] text-muted-foreground">CGST + SGST / IGST</span>
              </div>
            )}

            <div className="bg-card border border-border p-4 rounded-xl shadow-2xs">
              <span className="text-[11px] font-medium text-muted-foreground">Grand Total</span>
              <div className="text-xl font-bold font-mono text-primary mt-1">
                ₹{Number(invoice.grand_total).toFixed(2)}
              </div>
              <span className="text-[10px] text-primary/80 font-semibold">Total invoice liability</span>
            </div>

            <div className="bg-card border border-border p-4 rounded-xl shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">Amount Paid</span>
                {Number(invoice.amount_paid) > 0 && invoice.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => setReverseConfirm({ mode: 'all', amount: Number(invoice.amount_paid) })}
                    disabled={reversingPayment}
                    title="Delete already paid amount to reverse mistake"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Reverse</span>
                  </button>
                )}
              </div>
              <div className="text-xl font-bold font-mono text-emerald-600 mt-1">
                ₹{Number(invoice.amount_paid).toFixed(2)}
              </div>
              <span className="text-[10px] text-emerald-600">Settled receipts</span>
            </div>

            <div className="bg-card border border-border p-4 rounded-xl shadow-2xs">
              <span className="text-[11px] font-medium text-muted-foreground">Balance Due</span>
              <div className="text-xl font-bold font-mono text-amber-600 mt-1">
                ₹{Number(invoice.balance_due).toFixed(2)}
              </div>
              <span className="text-[10px] text-amber-600">Pending recovery</span>
            </div>
          </div>

          {/* Customer & Billing Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Customer Details */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-sm text-foreground">Customer &amp; GST Identification</h3>
                </div>
                <Badge tone="outline" className="text-[10px]">
                  {invoice.place_of_supply || '33-Tamil Nadu'}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Customer Legal Name</span>
                  {(invoice.customer_org_record_id || invoice.customer_public_id || invoice.customer_id) ? (
                    <div className="mt-0.5">
                      <a
                        href={`#/customers/${encodeURIComponent(String(invoice.customer_org_record_id || invoice.customer_public_id || invoice.customer_id))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open customer details in new tab"
                        className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary hover:underline text-sm transition-colors"
                      >
                        <span>{invoice.customer_name}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      </a>
                    </div>
                  ) : (
                    <div className="font-semibold text-foreground text-sm mt-0.5">{invoice.customer_name}</div>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground">Customer GSTIN</span>
                  <div className="font-mono font-semibold text-foreground mt-0.5">
                    {invoice.customer_gstin || 'Unregistered Consumer'}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Email Address</span>
                  <div className="text-foreground mt-0.5">{invoice.customer_email || 'accounts@client.com'}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Contact Phone</span>
                  <div className="text-foreground mt-0.5">{invoice.customer_phone || '+91 98400 12345'}</div>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Billing Address</span>
                  <div className="text-foreground mt-0.5">
                    {invoice.billing_address || '128 Anna Salai, Guindy Industrial Estate, Chennai, Tamil Nadu - 600032'}
                  </div>
                </div>
              </div>
            </div>

            {/* Document Lifecycle & Terms */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-sm text-foreground">Dates &amp; Commercial Terms</h3>
                </div>
                <span className="text-xs font-mono text-muted-foreground">ID: {invoice.id.slice(0, 8)}...</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="group/quick-row">
                  <span className="text-muted-foreground">Issue Date</span>
                  <div className="mt-0.5">
                    <QuickEditField
                      label="Issue Date"
                      type="date"
                      clearable={false}
                      value={invoice.issue_date || ''}
                      displayValue={formatAppDate(invoice.issue_date)}
                      displayClassName="font-semibold text-foreground"
                      onSave={(nextIssue) => handleQuickEditInvoice({ issueDate: nextIssue })}
                    />
                  </div>
                </div>
                <div className="group/quick-row">
                  <span className="text-muted-foreground">Due Date</span>
                  <div className="mt-0.5">
                    <QuickEditField
                      label="Due Date"
                      type="date"
                      value={invoice.due_date || ''}
                      displayValue={invoice.due_date ? formatAppDate(invoice.due_date) : 'Immediate Settlement'}
                      displayClassName="font-semibold text-foreground"
                      onSave={(nextDue) => handleQuickEditInvoice({ dueDate: nextDue || null })}
                    />
                  </div>
                </div>
                <div className="group/quick-row">
                  <span className="text-muted-foreground">Payment Mode</span>
                  <div className="mt-0.5">
                    <QuickEditField
                      label="Payment Mode"
                      value={invoice.payment_mode || invoice.payment_method || ''}
                      emptyText="Bank Transfer / NEFT"
                      displayClassName="font-semibold text-foreground"
                      onSave={(nextMode) => handleQuickEditInvoice({ paymentMode: nextMode })}
                    />
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Issuing Entity</span>
                  <div className="font-semibold text-foreground mt-0.5">
                    {activeCompany?.displayName || 'Business Name'}
                  </div>
                </div>
                <div className="group/quick-row col-span-2">
                  <span className="text-muted-foreground">Notes &amp; Payment Instructions</span>
                  <div className="mt-0.5 text-[11px] bg-muted/40 p-2 rounded">
                    <QuickEditField
                      label="Notes & Payment Instructions"
                      type="textarea"
                      value={invoice.notes || ''}
                      emptyText="Click to add payment instructions or internal notes"
                      displayClassName="text-foreground whitespace-pre-wrap"
                      onSave={(nextNotes) => handleQuickEditInvoice({ notes: nextNotes })}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-primary" />
                <h3 className="font-bold text-sm text-foreground">Line Items &amp; GST Output Ledger</h3>
              </div>
              <span className="text-xs text-muted-foreground">
                {itemsList.length} item(s) billed
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center">#</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3">HSN / SAC</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Price (₹)</th>
                    <th className="py-2.5 px-3 text-right">Discount (%)</th>
                    <th className="py-2.5 px-3 text-right">Taxable (₹)</th>
                    <th className="py-2.5 px-3 text-right">GST Rate</th>
                    <th className="py-2.5 px-3 text-right">GST Tax (₹)</th>
                    <th className="py-2.5 px-3 text-right font-bold text-foreground">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {itemsList.map((item: any, idx: number) => {
                    const row = normalizeLedgerItem(item);

                    return (
                      <tr key={idx} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-3 text-center text-muted-foreground font-mono">{idx + 1}</td>
                        <td className="py-3 px-3 font-medium text-foreground">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{row.name}</span>
                            {isGstRegistered && row.isTaxInclusive && row.taxRate > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                                Incl. GST
                              </span>
                            )}
                          </div>
                          {row.description && (
                            <div className="text-[11px] text-muted-foreground font-normal mt-0.5">{row.description}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-muted-foreground">{row.hsn}</td>
                        <td className="py-3 px-3 text-right font-mono">{row.qty}</td>
                        <td className="py-3 px-3 text-right font-mono">₹{row.unitPrice.toFixed(2)}</td>
                        <td className="py-3 px-3 text-right font-mono text-muted-foreground">{row.discount}%</td>
                        <td className="py-3 px-3 text-right font-mono font-medium">₹{row.taxable.toFixed(2)}</td>
                        <td className="py-3 px-3 text-right font-mono text-muted-foreground">{row.taxRate}%</td>
                        <td className="py-3 px-3 text-right font-mono text-muted-foreground">₹{row.tax.toFixed(2)}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-primary">₹{row.total.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PDF-style Total Section */}
            <div className="border-t border-border bg-muted/20 p-4 md:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-7 space-y-2 text-xs text-muted-foreground">
                <div>
                  <span className="font-semibold text-foreground">Total Items / Qty :</span>{' '}
                  <span className="font-mono text-foreground">{itemsList.length} / {ledgerTotals.totalLedgerQty}</span>
                </div>
                <div className="leading-relaxed">
                  <span className="font-semibold text-foreground">Total amount (in words):</span>{' '}
                  <span>{numberToWords(ledgerTotals.netAmountNum)}</span>
                </div>
              </div>

              <div className="md:col-span-5 space-y-1.5 text-xs">
                {isGstRegistered && (
                  <div className="flex items-center justify-end pb-1">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hideGstInTotals}
                        onChange={(e) => setHideGstInTotals(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
                      />
                      <span>Show total without GST section</span>
                    </label>
                  </div>
                )}

                {isGstRegistered && (ledgerTotals.hasTaxInclusiveItems || hideGstInTotals) ? (
                  <>
                    <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                      <span>Total Amount</span>
                      <span className="font-mono font-semibold text-foreground">
                        ₹{ledgerTotals.grossTotalInclGstNum.toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                      <span>Discount</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        {ledgerTotals.totalDiscountNum > 0
                          ? `-₹${ledgerTotals.totalDiscountNum.toFixed(2)}`
                          : '₹0.00'}
                      </span>
                    </div>

                    {!hideGstInTotals && (
                      <div className="my-1 px-2.5 py-2 rounded-md border border-border bg-muted/30 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          GST Breakup (Post-Discount)
                        </div>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Taxable Total</span>
                          <span className="font-mono font-semibold text-foreground">
                            ₹{ledgerTotals.subtotalNum.toFixed(2)}
                          </span>
                        </div>
                        {ledgerTotals.igstNum > 0 ? (
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>IGST</span>
                            <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.igstNum.toFixed(2)}</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between text-muted-foreground">
                              <span>CGST</span>
                              <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.cgstNum.toFixed(2)}</span>
                            </div>
                            <div className="flex items-center justify-between text-muted-foreground">
                              <span>SGST</span>
                              <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.sgstNum.toFixed(2)}</span>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                      <span>{isGstRegistered ? 'Grand Total' : 'Subtotal'}</span>
                      <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.grossTotalNum.toFixed(2)}</span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                      <span>Discount</span>
                      <span className="font-mono text-foreground">
                        {ledgerTotals.itemDiscountOnlyNum > 0
                          ? `-₹${ledgerTotals.itemDiscountOnlyNum.toFixed(2)}`
                          : '₹0.00'}
                      </span>
                    </div>

                    {isGstRegistered && (
                      <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                        <span>Taxable Total</span>
                        <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.subtotalNum.toFixed(2)}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                      <span>Extra Discount</span>
                      <span className="font-mono text-foreground">
                        {ledgerTotals.extraDiscountNum > 0
                          ? `-₹${ledgerTotals.extraDiscountNum.toFixed(2)}`
                          : '₹0.00'}
                      </span>
                    </div>

                    {isGstRegistered && (
                      <>
                        {ledgerTotals.igstNum > 0 ? (
                          <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                            <span>IGST</span>
                            <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.igstNum.toFixed(2)}</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                              <span>CGST</span>
                              <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.cgstNum.toFixed(2)}</span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                              <span>SGST</span>
                              <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.sgstNum.toFixed(2)}</span>
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}

                {ledgerTotals.roundOffNum !== 0 && (
                  <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                    <span>Round Off</span>
                    <span className="font-mono text-foreground">
                      {ledgerTotals.roundOffNum >= 0
                        ? `+₹${ledgerTotals.roundOffNum.toFixed(2)}`
                        : `-₹${Math.abs(ledgerTotals.roundOffNum).toFixed(2)}`}
                    </span>
                  </div>
                )}

                {ledgerTotals.amountPaidNum > 0 && isGstRegistered && (ledgerTotals.hasTaxInclusiveItems || hideGstInTotals) && (
                  <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                    <span>Invoice Total</span>
                    <span className="font-mono font-semibold text-foreground">₹{ledgerTotals.grandTotalNum.toFixed(2)}</span>
                  </div>
                )}

                {ledgerTotals.amountPaidNum > 0 && (
                  <div className="flex items-center justify-between py-1 border-b border-border/60 text-muted-foreground">
                    <span>Already Paid</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="font-mono text-foreground">-₹{ledgerTotals.amountPaidNum.toFixed(2)}</span>
                      {invoice.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => setReverseConfirm({ mode: 'all', amount: ledgerTotals.amountPaidNum })}
                          disabled={reversingPayment}
                          title="Delete already paid amount to reverse mistake"
                          aria-label="Delete already paid amount"
                          className="inline-flex items-center justify-center rounded p-1 text-destructive hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-foreground/20 font-bold text-sm">
                  <span className="text-foreground">
                    {isGstRegistered && (ledgerTotals.hasTaxInclusiveItems || hideGstInTotals)
                      ? (ledgerTotals.amountPaidNum > 0 ? 'Total / Balance Due' : 'Total')
                      : 'Net Amount'}
                  </span>
                  <span className="font-mono text-base text-primary">₹{ledgerTotals.netAmountNum.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {isGstRegistered && (
            <details className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <summary className="flex items-center justify-between cursor-pointer select-none text-xs font-semibold text-foreground">
                <span className="inline-flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-primary" />
                  <span>GST Compliance: E-Invoice (IRN) &amp; E-Way Bill</span>
                </span>
                <Badge tone="outline" className="text-[10px] font-mono">
                  {invoice.irn ? 'IRN GENERATED' : invoice.eway_bill_no ? 'EWB SAVED' : 'NOT GENERATED'}
                </Badge>
              </summary>

              <div className="mt-4 pt-3 border-t border-border space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground">
                    Generate NIC IRP v1.1 schema payload &amp; deterministic IRN, or record E-Way Bill dispatch details.
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleDownloadIrpJson}
                      className="h-8 text-xs gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" /> Download IRP JSON
                    </Button>
                    {!invoice.irn && invoice.status !== 'CANCELLED' && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={generatingIrn}
                        onClick={handleGenerateEInvoice}
                        className="btn-save h-8 text-xs font-semibold gap-1.5"
                      >
                        {generatingIrn ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                        <span>Generate E-Invoice IRN</span>
                      </Button>
                    )}
                  </div>
                </div>

                {invoice.irn && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <RecordFieldRow label="IRN">
                      <span className="text-xs font-mono text-foreground break-all text-right">{invoice.irn}</span>
                    </RecordFieldRow>
                    <RecordFieldRow label="Ack Number">
                      <span className="text-xs font-mono text-foreground">
                        {invoice.ack_no || '—'} {invoice.ack_date ? `(${formatAppDateTime(invoice.ack_date)})` : ''}
                      </span>
                    </RecordFieldRow>
                  </div>
                )}

                <form onSubmit={handleSaveEwayBill} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end pt-2 border-t border-border/60">
                  <div>
                    <label className="block text-[11px] font-medium text-muted-foreground mb-1">E-Way Bill No</label>
                    <Input
                      value={ewayNo}
                      onChange={(e) => setEwayNo(e.target.value)}
                      placeholder="12-digit EWB #"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted-foreground mb-1">Valid Until</label>
                    <Input
                      type="date"
                      value={ewayValidTill}
                      onChange={(e) => setEwayValidTill(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted-foreground mb-1">Transporter</label>
                    <Input
                      value={transporterName}
                      onChange={(e) => setTransporterName(e.target.value)}
                      placeholder="e.g. BlueDart Surface"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted-foreground mb-1">Vehicle No</label>
                    <Input
                      value={vehicleNo}
                      onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                      placeholder="TN01AB1234"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <Button type="submit" size="sm" variant="outline" disabled={savingEwayBill} className="h-8 w-full text-xs">
                      {savingEwayBill ? 'Saving...' : 'Save E-Way Bill'}
                    </Button>
                  </div>
                </form>
              </div>
            </details>
          )}

          {/* Quick Actions Footer */}
          <div className="bg-card border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2">
              {onRecordPayment && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onRecordPayment(invoice)}
                  className="gap-1.5 text-xs text-emerald-600 border-emerald-200"
                >
                  <DollarSign className="h-4 w-4" />
                  <span>Record Payment</span>
                </Button>
              )}
              {onIssueCreditNote && invoice.status !== 'CANCELLED' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onIssueCreditNote(invoice)}
                  className="gap-1.5 text-xs text-purple-600 border-purple-200"
                >
                  <FileText className="h-4 w-4" />
                  <span>Issue Credit Note</span>
                </Button>
              )}
              {onCancelInvoice && invoice.status !== 'CANCELLED' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onCancelInvoice(invoice)}
                  className="gap-1.5 text-xs text-rose-600 border-rose-200"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>Cancel Invoice</span>
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isGstRegistered && (
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideGstInTotals}
                    onChange={(e) => setHideGstInTotals(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
                  />
                  <span>Hide GST in Totals</span>
                </label>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadInvoice}
                disabled={downloadingPdf}
                className="gap-1.5 text-xs"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF</span>
              </Button>
              <Button
                type="button"
                variant="save"
                size="sm"
                onClick={() =>
                  openEmailCompose({
                    entrySource: 'record',
                    moduleApiName: 'invoices',
                    sourceType: 'INVOICE',
                    sourceId: invoice.id,
                    customerId: invoice.customer_id || null,
                    recordLabel: `${invoice.invoice_number} · ${invoice.customer_name || ''}`.replace(/ · $/, ''),
                    defaultRecipientEmail: invoice.customer_email || '',
                    defaultRecipientName: invoice.customer_name || '',
                    defaultTemplateKey: 'INVOICE_FOLLOW_UP',
                    onSent: () => setEmailsRefreshSignal((n) => n + 1),
                  })
                }
                className="gap-1.5 text-xs"
              >
                <Mail className="h-4 w-4" />
                <span>Email Customer</span>
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 2: LIVE TEMPLATE PREVIEW BEFORE DOWNLOAD */}
        {/* ==================================================== */}
        <TabsContent value="preview" className="space-y-4 pt-4">
          <div className="flex items-center justify-between bg-card border border-border p-3.5 rounded-xl">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold text-foreground">Template Document Preview</span>
              <span className="text-[11px] text-muted-foreground">
                Showing live layout with selected template
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isGstRegistered && (
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideGstInTotals}
                    onChange={(e) => setHideGstInTotals(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
                  />
                  <span>Hide GST in Totals</span>
                </label>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => generatePreview()}
                disabled={loadingPreview}
                className="h-8 text-xs gap-1"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
              <Button
                type="button"
                variant="save"
                size="sm"
                onClick={handleDownloadInvoice}
                disabled={downloadingPdf}
                className="h-8 text-xs gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download this PDF</span>
              </Button>
            </div>
          </div>

          {/* Rendered Preview Canvas */}
          <div className="border border-border rounded-xl bg-white text-slate-900 p-4 sm:p-8 shadow-sm min-h-[500px] overflow-x-auto">
            {loadingPreview ? (
              <div className="flex flex-col items-center justify-center p-12 text-slate-400 gap-2">
                <RefreshCw className="h-6 w-6 animate-spin text-primary" />
                <span className="text-xs">Rendering invoice document layout...</span>
              </div>
            ) : previewHtml ? (
              <div className="invoice-tab-preview-container" dangerouslySetInnerHTML={{ __html: previewHtml }} />
            ) : (
              /* Fallback Styled Document Preview */
              <div className="space-y-6 max-w-4xl mx-auto">
                {/* Header */}
                <div className="flex justify-between items-start border-b border-slate-200 pb-6">
                  <div className="flex items-start gap-4">
                    {companyLogo && (
                      <img
                        src={companyLogo}
                        alt="Company Logo"
                        className="h-14 max-w-[160px] object-contain rounded-lg border border-slate-200 p-1 bg-white shadow-2xs shrink-0"
                      />
                    )}
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900">{activeCompany?.displayName || 'AK Enterprises'}</h2>
                      {activeCompany?.gstin && (
                        <p className="text-xs text-slate-500 mt-1">GSTIN: {activeCompany.gstin}</p>
                      )}
                      <p className="text-xs text-slate-500">128 Industrial Estate, Guindy, Chennai - 600032</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-3 py-1 bg-slate-900 text-white text-xs font-bold rounded">
                      TAX INVOICE
                    </span>
                    <div className="font-mono text-base font-bold text-slate-900 mt-2">
                      {invoice.invoice_number}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Date: {formatAppDate(invoice.issue_date)}
                    </div>
                  </div>
                </div>

                {/* Billed To */}
                <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-lg">
                  <div>
                    <span className="text-slate-400 font-semibold uppercase">Billed Customer:</span>
                    {(invoice.customer_org_record_id || invoice.customer_public_id || invoice.customer_id) ? (
                      <div className="mt-0.5">
                        <a
                          href={`#/customers/${encodeURIComponent(String(invoice.customer_org_record_id || invoice.customer_public_id || invoice.customer_id))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open customer details in new tab"
                          className="inline-flex items-center gap-1 font-bold text-sm text-slate-900 hover:text-primary hover:underline transition-colors"
                        >
                          <span>{invoice.customer_name}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                        </a>
                      </div>
                    ) : (
                      <div className="font-bold text-sm text-slate-900 mt-0.5">{invoice.customer_name}</div>
                    )}
                    {invoice.customer_gstin && (
                      <div className="text-slate-600 mt-0.5">GSTIN: {invoice.customer_gstin}</div>
                    )}
                    <div className="text-slate-600">{invoice.customer_email || 'client@business.in'}</div>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 font-semibold uppercase">Dispatch Details:</span>
                    <div className="text-slate-700 font-medium mt-0.5">Place of Supply: {invoice.place_of_supply || '33-Tamil Nadu'}</div>
                    <div className="text-slate-700">Payment Due: {invoice.due_date ? formatAppDate(invoice.due_date) : 'Immediate'}</div>
                  </div>
                </div>

                {/* Items */}
                <table className="w-full text-left text-xs border border-slate-200 rounded">
                  <thead className="bg-slate-100 text-slate-700 font-semibold">
                    <tr>
                      <th className="p-2.5 border-b">#</th>
                      <th className="p-2.5 border-b">Item &amp; Description</th>
                      <th className="p-2.5 border-b text-center">HSN</th>
                      <th className="p-2.5 border-b text-right">Qty</th>
                      <th className="p-2.5 border-b text-right">Rate</th>
                      <th className="p-2.5 border-b text-right">GST %</th>
                      <th className="p-2.5 border-b text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {itemsList.map((it: any, idx: number) => {
                      const row = normalizeLedgerItem(it);
                      return (
                        <tr key={idx}>
                          <td className="p-2.5 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="p-2.5 font-medium">{row.name}</td>
                          <td className="p-2.5 text-center font-mono text-slate-500">{row.hsn}</td>
                          <td className="p-2.5 text-right font-mono">{row.qty}</td>
                          <td className="p-2.5 text-right font-mono">₹{row.unitPrice.toFixed(2)}</td>
                          <td className="p-2.5 text-right font-mono">{row.taxRate}%</td>
                          <td className="p-2.5 text-right font-mono font-bold">₹{row.total.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 font-semibold border-t border-slate-200">
                    {isGstRegistered && !hideGstInTotals ? (
                      <>
                        <tr>
                          <td colSpan={6} className="p-2 text-right text-slate-600">Taxable Value:</td>
                          <td className="p-2 text-right font-mono">₹{Number(invoice.subtotal).toFixed(2)}</td>
                        </tr>
                        <tr>
                          <td colSpan={6} className="p-2 text-right text-slate-600">Total Output Tax:</td>
                          <td className="p-2 text-right font-mono">₹{Number(invoice.tax_total).toFixed(2)}</td>
                        </tr>
                      </>
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-2 text-right text-slate-600">Total Amount:</td>
                        <td className="p-2 text-right font-mono">₹{(isGstRegistered ? ledgerTotals.grossTotalInclGstNum : Number(invoice.subtotal)).toFixed(2)}</td>
                      </tr>
                    )}
                    <tr className="text-sm font-bold text-slate-900 border-t-2 border-slate-300">
                      <td colSpan={6} className="p-2.5 text-right">Invoice Total:</td>
                      <td className="p-2.5 text-right font-mono text-blue-600">₹{Number(invoice.grand_total).toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>

                {/* Footer Notes & Signatures */}
                <div className="flex justify-between items-end pt-6 border-t border-slate-200">
                  <div className="text-[11px] text-slate-500 max-w-sm space-y-1.5">
                    <strong>Terms &amp; Bank Details:</strong>
                    <div>
                      {(() => {
                        const b = (invoice as any)?.issue_snapshot?.banking || {};
                        const bName = b.bankName || invoice.bank_name || 'HDFC Bank';
                        const aNo = b.accountNumber ? `A/C: ${b.accountNumber}` : 'A/C: 50200012345678';
                        const ifsc = b.ifsc ? `• IFSC: ${b.ifsc}` : '• IFSC: HDFC0001234';
                        const br = b.branch ? `(${b.branch})` : '';
                        const holder = b.accountHolder ? `• Payee: ${b.accountHolder}` : '';
                        return `${bName} ${br} ${aNo} ${ifsc} ${holder}`.trim();
                      })()}
                    </div>
                    {(() => {
                      const b = (invoice as any)?.issue_snapshot?.banking || {};
                      const qr = b.qr_code_url || b.qrCodeUrl;
                      if (!qr) return null;
                      return (
                        <div className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-50 border border-slate-200 w-fit my-1.5">
                          <img
                            src={qr}
                            alt="Scan to Pay"
                            className="h-14 w-14 object-contain bg-white p-0.5 rounded border border-slate-300 shadow-2xs"
                          />
                          <div>
                            <span className="font-bold text-[10px] text-slate-800 block uppercase tracking-wide">
                              Scan &amp; Pay via UPI
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono block">
                              {b.upi_id || b.upiId || 'GPay / PhonePe / Paytm'}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                    <div>Goods once sold cannot be returned without formal RMA.</div>
                  </div>
                  <div className="text-right">
                    <div className="h-10 w-32 border-b border-dashed border-slate-400 mb-1 ml-auto" />
                    <span className="text-[11px] font-semibold text-slate-700">Authorised Signatory</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 3: PAYMENTS & COLLECTIONS */}
        {/* ==================================================== */}
        <TabsContent value="payments" className="space-y-4 pt-4">
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-violet-600 dark:text-violet-400" /> Payment Settlements &amp; Receipts
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Reconciled bank collections and customer credit settlements applied to this invoice.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {Number(invoice.amount_paid) > 0 && invoice.status !== 'CANCELLED' && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={reversingPayment}
                    onClick={() => setReverseConfirm({ mode: 'all', amount: Number(invoice.amount_paid) })}
                    className="gap-1.5 text-xs h-8"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reverse Already Paid</span>
                  </Button>
                )}

                {onRecordPayment && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED' && (
                  <Button
                    type="button"
                    variant="save"
                    size="sm"
                    onClick={() => onRecordPayment(invoice)}
                    className="gap-1.5 text-xs h-8"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    <span>Record Collection</span>
                  </Button>
                )}
              </div>
            </div>

            {(invoice.payments && invoice.payments.length > 0) || Number(invoice.amount_paid) > 0 ? (
              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Receipt / Ref #</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Payment Method</th>
                      <th className="py-2.5 px-3 text-right">Settled Amount (₹)</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {invoice.payments && invoice.payments.length > 0 ? (
                      invoice.payments.map((pmt) => {
                        const settled = Number(pmt.allocated_amount ?? pmt.amount ?? 0);
                        return (
                          <tr key={pmt.id} className="hover:bg-muted/20">
                            <td className="py-2.5 px-3 font-mono font-semibold text-primary">
                              {pmt.payment_number || pmt.reference_number || 'RECEIPT'}
                            </td>
                            <td className="py-2.5 px-3">
                              {pmt.payment_date
                                ? formatAppDate(pmt.payment_date)
                                : formatAppDate(invoice.issue_date)}
                            </td>
                            <td className="py-2.5 px-3 font-medium">
                              {pmt.payment_mode || invoice.payment_mode || invoice.payment_method || 'Direct'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600">
                              ₹{settled.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <Badge tone="primary" className="text-[10px]">
                                CLEARED
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {invoice.status !== 'CANCELLED' && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={reversingPayment}
                                  onClick={() =>
                                    setReverseConfirm({
                                      mode: 'single',
                                      paymentId: pmt.id,
                                      paymentNumber: pmt.payment_number || 'Receipt',
                                      amount: settled,
                                    })
                                  }
                                  className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                                  title="Delete receipt and restore invoice balance"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr className="hover:bg-muted/20">
                        <td className="py-2.5 px-3 font-mono font-semibold text-primary">DIRECT-PAID</td>
                        <td className="py-2.5 px-3">{formatAppDate(invoice.issue_date)}</td>
                        <td className="py-2.5 px-3 font-medium">
                          {invoice.payment_mode || invoice.payment_method || 'Direct Invoice Entry'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600">
                          ₹{Number(invoice.amount_paid).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <Badge tone="primary" className="text-[10px]">
                            CLEARED
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {invoice.status !== 'CANCELLED' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={reversingPayment}
                              onClick={() =>
                                setReverseConfirm({
                                  mode: 'all',
                                  amount: Number(invoice.amount_paid),
                                })
                              }
                              className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                              title="Delete already paid amount to reverse mistake"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 border border-dashed border-border rounded-lg text-center text-xs text-muted-foreground">
                No collections recorded yet. Balance due is ₹{Number(invoice.balance_due).toFixed(2)}.
              </div>
            )}
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 3B: RELATED EMAILS (SENT & RECEIVED) */}
        {/* ==================================================== */}
        <TabsContent value="emails" className="space-y-4 pt-4">
          <RecordEmailsPanel
            token={token}
            companyId={companyId}
            sourceType="INVOICE"
            sourceId={invoice.id}
            recordLabel={invoice.invoice_number}
            customerId={invoice.customer_id}
            defaultRecipientEmail={invoice.customer_email || ''}
            defaultRecipientName={invoice.customer_name || ''}
            defaultSubject={`Tax Invoice ${invoice.invoice_number} from ${activeCompany?.displayName || 'Inaiya Kanakku'}`}
            defaultBody={`Dear ${invoice.customer_name},\n\nPlease find tax invoice ${invoice.invoice_number} for ₹${Number(invoice.grand_total).toFixed(2)}.\n\nThank you for your business!\n${activeCompany?.displayName || 'Billing Team'}`}
            refreshSignal={emailsRefreshSignal}
          />
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 4: AUDIT TIMELINE */}
        {/* ==================================================== */}
        <TabsContent value="timeline" className="space-y-4 pt-4">
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" /> Invoice Lifecycle &amp; Audit Trail
            </h3>

            <div className="space-y-4 text-xs pl-2 border-l-2 border-border ml-3">
              <div className="relative pl-6">
                <span className="absolute -left-[31px] top-0.5 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[9px]">
                  ✓
                </span>
                <span className="font-semibold text-foreground">Invoice Generated &amp; Numbered</span>
                <p className="text-muted-foreground text-[11px] mt-0.5">
                  Allocated document number {invoice.invoice_number} under tenant sequence.
                </p>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {formatAppDateTime(invoice.created_at || invoice.issue_date)}
                </span>
              </div>

              {invoice.status === 'PAID' && (
                <div className="relative pl-6">
                  <span className="absolute -left-[31px] top-0.5 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[9px]">
                    ✓
                  </span>
                  <span className="font-semibold text-emerald-600">Payment Fully Cleared</span>
                  <p className="text-muted-foreground text-[11px] mt-0.5">
                    Settled ₹{Number(invoice.amount_paid).toFixed(2)} with zero remaining liability.
                  </p>
                </div>
              )}

              {invoice.status === 'CANCELLED' && (
                <div className="relative pl-6">
                  <span className="absolute -left-[31px] top-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[9px]">
                    ✕
                  </span>
                  <span className="font-semibold text-rose-600">Invoice Cancelled</span>
                  <p className="text-muted-foreground text-[11px] mt-0.5">
                    Reason: {invoice.cancellation_reason || 'Administrative cancellation'}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {invoice.cancelled_at ? formatAppDateTime(invoice.cancelled_at) : 'Recent'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
        </div>
      </div>

      {/* ==================================================== */}
      {/* SHARE & COLLECT PORTAL MODAL */}
      {/* ==================================================== */}
      {shareModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Share2 className="h-5 w-5 text-primary" />
                <h3 className="font-bold text-base text-foreground">Share &amp; Collect Payment</h3>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingPortalLink ? (
              <p className="text-xs text-muted-foreground py-6 text-center">Generating secure customer portal link...</p>
            ) : portalLinkData ? (
              <div className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-foreground">Customer Invoice Portal Link</label>
                    <span className="text-[11px] text-muted-foreground">
                      Viewed {portalLinkData.viewCount} {portalLinkData.viewCount === 1 ? 'time' : 'times'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={portalLinkData.portalUrl}
                      className="text-xs font-mono"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={handleCopyPortalUrl} className="shrink-0 gap-1">
                      {copiedPortalLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedPortalLink ? 'Copied' : 'Copy'}</span>
                    </Button>
                    <a
                      href={portalLinkData.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-border hover:bg-muted text-foreground"
                      title="Open Customer Portal"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {portalLinkData.paymentClaimedAt && portalLinkData.claimedUtr && (
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      Customer reported payment: <strong>{portalLinkData.claimedUtr}</strong> (₹
                      {Number(portalLinkData.claimedAmount || 0).toLocaleString('en-IN')})
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-foreground block mb-1">WhatsApp Number</label>
                    <Input
                      value={sharePhone}
                      onChange={(e) => setSharePhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="text-xs"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-foreground block mb-1">Customer Email</label>
                    <Input
                      type="email"
                      value={shareEmail}
                      onChange={(e) => setShareEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">Collection Message</label>
                  <textarea
                    rows={4}
                    value={shareMessage}
                    onChange={(e) => setShareMessage(e.target.value)}
                    className="w-full border border-border rounded-lg p-2.5 text-xs bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleSendCollectionChannel('EMAIL')}
                    disabled={Boolean(sendingCollectionChannel) || !shareEmail.trim()}
                    className="text-xs gap-1.5"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{sendingCollectionChannel === 'EMAIL' ? 'Sending Email...' : 'Send Email Link'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="save"
                    size="sm"
                    onClick={() => handleSendCollectionChannel('WHATSAPP')}
                    disabled={Boolean(sendingCollectionChannel) || !sharePhone.trim()}
                    className="text-xs gap-1.5"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>{sendingCollectionChannel === 'WHATSAPP' ? 'Sending...' : 'Send WhatsApp'}</span>
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-rose-600 py-4 text-center">Unable to generate portal link.</p>
            )}
          </div>
        </div>
      )}

      {/* Invoice Preview Modal (identical to list view preview) */}
      {isPreviewModalOpen && (
        <InvoicePreviewModal
          isOpen={isPreviewModalOpen}
          onClose={() => setIsPreviewModalOpen(false)}
          invoice={invoice}
          templateId={selectedTemplateId || undefined}
          companyName={activeCompany?.displayName || 'AK ENTERPRISES'}
          companyId={companyId}
          token={token}
          isGstRegistered={isGstRegistered}
          moduleKey="INVOICES"
        />
      )}

      {/* Confirm Reversal of Paid Amount */}
      <ConfirmDialog
        open={reverseConfirm !== null}
        onOpenChange={(open) => {
          if (!open && !reversingPayment) setReverseConfirm(null);
        }}
        title={
          reverseConfirm?.mode === 'single'
            ? `Delete payment ${reverseConfirm.paymentNumber || ''}?`
            : `Reverse already paid amount on ${invoice.invoice_number}?`
        }
        description={
          reverseConfirm?.mode === 'single'
            ? `This will move payment receipt ${reverseConfirm.paymentNumber || ''} (₹${reverseConfirm.amount.toFixed(2)}) to the Recycle Bin and increase the invoice balance due accordingly.`
            : `This will clear the ₹${(reverseConfirm?.amount ?? 0).toFixed(2)} paid amount on ${invoice.invoice_number}, move any dedicated receipts to the Recycle Bin, detach split allocations, and restore Balance Due to ₹${Number(invoice.grand_total).toFixed(2)}.`
        }
        actionLabel={reverseConfirm?.mode === 'single' ? 'Delete Receipt' : 'Reverse Paid Amount'}
        cancelLabel="Keep Payment"
        destructive
        onConfirm={handleConfirmReversePayment}
      />
    </div>
  );
};
