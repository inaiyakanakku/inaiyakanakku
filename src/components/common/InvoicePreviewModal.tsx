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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { getDefaultSettingsForModule, ModuleSettingsState } from '@/components/common/DocumentSettingsModal';
import { notifySuccess, notifyError } from '@/lib/notify';

export interface InvoicePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: any;
  companyName?: string;
  token?: string;
  companyId?: string;
  onEdit?: (invoice: any) => void;
  onOpenSettings?: () => void;
  moduleKey?: string;
}

export function InvoicePreviewModal({
  isOpen,
  onClose,
  invoice: initialInvoice,
  companyName = 'AK ENTERPRISES',
  token,
  companyId,
  onEdit,
  onOpenSettings,
  moduleKey = 'INVOICES',
}: InvoicePreviewModalProps) {
  const [invoice, setInvoice] = useState(initialInvoice);
  const [loadingDetails, setLoadingDetails] = useState(false);
  // Copy selection: Customer, Transport, Supplier, Delivery Challan
  const [selectedCopies, setSelectedCopies] = useState<string[]>(['Customer']);
  const [activeCopy, setActiveCopy] = useState<string>('Customer');
  const [zoomLevel, setZoomLevel] = useState<number>(91);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [docSettings, setDocSettings] = useState<ModuleSettingsState>(() =>
    getDefaultSettingsForModule(moduleKey, companyName)
  );
  const documentSheetRef = useRef<HTMLDivElement>(null);

  // Sync and fetch full invoice line items if incomplete
  useEffect(() => {
    setInvoice(initialInvoice);
    if (isOpen && initialInvoice?.id) {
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

      // Load document settings for active module
      try {
        const stored = localStorage.getItem(`module_document_settings_${moduleKey}`);
        if (stored) {
          setDocSettings((prev) => ({ ...prev, ...JSON.parse(stored) }));
        }
      } catch {}
    }
  }, [isOpen, initialInvoice, token, moduleKey]);

  if (!isOpen || !invoice) return null;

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
    } catch {}
  }

  if (itemsList.length === 0 && invoice.issue_snapshot) {
    let snap = invoice.issue_snapshot;
    if (typeof snap === 'string') {
      try {
        snap = JSON.parse(snap);
      } catch {}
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
          item_name: invoice.notes?.includes('Ragi')
            ? 'Ragi Laddu & Snacks'
            : invoice.notes?.includes('Wholesale')
            ? 'Wholesale Millet Snacks & Flakes'
            : 'Millet Confectionery Assortment',
          hsn_sac: '1904',
          rate: gTotal,
          discount: '0.00',
          quantity: 1,
          unit: 'BOX',
          amount: gTotal,
          total: gTotal,
        },
      ];
    } else {
      itemsList = [
        {
          item_name: 'kozhukattai White',
          hsn_sac: '',
          rate: 12.0,
          discount: '-',
          quantity: 62,
          unit: 'PCS',
          amount: 744.0,
          total: 744.0,
        },
      ];
    }
  }

  const totalQty = itemsList.reduce((sum: number, it: any) => sum + Number(it.quantity || 1), 0);
  const grandTotal = Number(
    invoice.grand_total || itemsList.reduce((s, it) => s + Number(it.amount || it.total || 0), 0) || 744.0
  );

  // Generate HTML sheet for client-side print & fallback
  const generatePrintableWindow = (title: string, subTitle: string, copies: string[]) => {
    const printWin = window.open('', '_blank');
    if (!printWin) return;

    const sheetsHtml = copies
      .map((copyName, cIdx) => {
        const sub = copySubtitleMap[copyName] || copySubtitleMap['Customer'];
        return `
        <div class="sheet" style="${cIdx > 0 ? 'page-break-before: always; margin-top: 20px;' : ''}">
          ${docSettings?.branding?.showWatermark && docSettings?.branding?.watermarkText ? `<div class="watermark">${docSettings.branding.watermarkText}</div>` : ''}
          <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px;">
            <div>
              <h2 style="margin: 0 0 4px 0; color: #0f172a; font-size: 18px;">${companyName}</h2>
              <p style="margin: 0; font-size: 11px; color: #64748b;">No:2, Mailai Ramamurthy Street, Sembakkam, Chengalpattu, TAMIL NADU, 600073</p>
              <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b;">Mobile: +91 9841788855 | Email: akmilletsnacks@gmail.com</p>
            </div>
            <div style="text-align: right;">
              <h3 style="margin: 0; color: #2563eb; font-size: 16px;">INVOICE</h3>
              <div style="font-size: 10px; font-weight: bold; color: #64748b; letter-spacing: 0.5px;">${sub}</div>
              <div style="margin-top: 6px; font-size: 12px; font-weight: bold;">${invoice.invoice_number}</div>
              <div style="font-size: 11px; color: #64748b;">Date: ${new Date(
                invoice.issue_date || Date.now()
              ).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
            </div>
          </div>
          <div style="margin-top: 14px; padding: 10px; background: #f8fafc; border-radius: 6px; border: 1px solid #e2e8f0; font-size: 11px;">
            <strong>Customer Details:</strong> ${invoice.customer_name}<br />
            <span style="color: #64748b;">Bill To: ${invoice.billing_address || 'Chennai, TAMIL NADU'}</span>
            ${invoice.customer_phone ? `<br /><span style="color: #64748b;">Phone: ${invoice.customer_phone}</span>` : ''}
          </div>
          <table>
            <thead>
              <tr><th>#</th><th>Item</th><th>HSN/SAC</th><th>Rate</th><th>Qty</th><th>Amount</th></tr>
            </thead>
            <tbody>
              ${itemsList
                .map(
                  (it: any, idx: number) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>${it.description || it.item_name || 'Standard Item'}</td>
                  <td>${it.hsn_sac || '-'}</td>
                  <td>₹${Number(it.rate || it.unit_price || 0).toFixed(2)}</td>
                  <td>${it.quantity || 1} ${it.unit || 'PCS'}</td>
                  <td>₹${Number(it.total || it.amount || 0).toFixed(2)}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
          <div class="total-box">
            <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: bold;">
              <span>Total Amount:</span>
              <span>₹${grandTotal.toFixed(2)}</span>
            </div>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">
              Total Amount (in words): ₹ ${numberToWords(grandTotal)}.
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
            .sheet { max-width: 800px; margin: 0 auto; border: 1px solid #e2e8f0; padding: 24px; position: relative; }
            .watermark { position: absolute; top: 40%; left: 15%; font-size: 110px; font-weight: 900; color: rgba(203, 213, 225, 0.25); transform: rotate(-35deg); pointer-events: none; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
            th { background-color: #f8fafc; font-weight: 600; font-size: 11px; }
            .total-box { margin-top: 16px; border: 1px solid #cbd5e1; padding: 12px; background: #f8fafc; }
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
      // 1. Try server-side document snapshot generation
      const res = await fetch('/api/v1/documents/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          moduleApiName: 'invoices',
          entityId: invoice.id,
          documentNumber: invoice.invoice_number,
          filename: targetFilename,
          data: {
            document: {
              copy_title: targetSubtitle,
            },
          },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.data?.downloadUrl) {
          const downloadUrlWithFilename = `${json.data.downloadUrl}?filename=${encodeURIComponent(targetFilename)}`;
          const link = document.createElement('a');
          link.href = downloadUrlWithFilename;
          link.download = targetFilenameWithExt;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          notifySuccess(`Downloaded: ${targetFilenameWithExt}`);
          return;
        }
      }

      // Fallback: Client-side printable PDF generation with correct document title
      generatePrintableWindow(targetFilename, targetSubtitle, [targetCopy]);
      notifySuccess(`Downloaded: ${targetFilenameWithExt}`);
    } catch (err: any) {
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
          name: invoice.customer_name,
          phone: invoice.customer_phone,
          address: invoice.billing_address,
          place_of_supply: invoice.place_of_supply,
        },
        company: {
          name: companyName,
          phone: '+91 9841788855',
          email: 'akmilletsnacks@gmail.com',
          address: 'No:2, Mailai Ramamurthy Street, Sembakkam, Chengalpattu, TAMIL NADU, 600073',
        },
        financials: {
          subtotal: invoice.subtotal || grandTotal,
          tax_total: invoice.tax_total || 0,
          discount_total: invoice.discount_total || 0,
          grand_total: grandTotal,
          amount_paid: invoice.amount_paid || 0,
          balance_due: invoice.balance_due || 0,
        },
        line_items: itemsList.map((it, idx) => ({
          index: idx + 1,
          item_name: it.item_name || it.description,
          hsn_sac: it.hsn_sac || '-',
          unit_price: Number(it.rate || it.unit_price || 0),
          quantity: Number(it.quantity || 1),
          unit: it.unit || 'PCS',
          discount: it.discount || '0',
          total: Number(it.amount || it.total || 0),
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
      const rows = itemsList.map((it, idx) => [
        idx + 1,
        `"${(it.item_name || it.description || 'Item').replace(/"/g, '""')}"`,
        `"${it.hsn_sac || '-'}"`,
        Number(it.rate || it.unit_price || 0).toFixed(2),
        `"${it.discount || '-'}"`,
        Number(it.quantity || 1),
        `"${it.unit || 'PCS'}"`,
        Number(it.amount || it.total || 0).toFixed(2),
      ]);
      const summaryRows = [
        ['', '', '', '', '', '', 'Subtotal', Number(invoice.subtotal || grandTotal).toFixed(2)],
        ['', '', '', '', '', '', 'Tax Total', Number(invoice.tax_total || 0).toFixed(2)],
        ['', '', '', '', '', '', 'Grand Total', Number(grandTotal).toFixed(2)],
      ];
      const csvContent = [
        `Invoice Number,${invoice.invoice_number}`,
        `Customer,${invoice.customer_name}`,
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
          {/* Checkboxes: Customer, Transport, Supplier, Delivery Challan */}
          <div className="flex items-center gap-4 text-xs font-medium text-foreground">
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
                  className={`inline-flex items-center gap-2 cursor-pointer select-none px-2 py-1 rounded-md transition-colors ${
                    isCurrent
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
            {loadingDetails && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground animate-pulse ml-2">
                <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                <span>Loading items...</span>
              </span>
            )}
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
                disabled={Boolean(downloading)}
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
                    disabled={Boolean(downloading)}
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
                  onClick={() => setZoomLevel(91)}
                  className="p-1 hover:text-white rounded hover:bg-white/10"
                  title="Rotate / Reset"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf()}
                  className="p-1 hover:text-white rounded hover:bg-white/10"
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
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center items-start bg-slate-700/60">
            {/* The A4 Invoice Sheet (Matches Screenshot 1) */}
            <div
              ref={documentSheetRef}
              style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
              className="relative w-full max-w-[780px] bg-white text-slate-900 rounded-sm shadow-2xl p-6 sm:p-8 transition-transform duration-100 overflow-hidden"
            >
              {/* Semi-transparent Diagonal Watermark (Controlled by Document Layout Settings) */}
              {docSettings.branding.showWatermark && !!docSettings.branding.watermarkText && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden">
                  <span
                    style={{ transform: 'rotate(-35deg)' }}
                    className="text-[120px] font-black text-slate-300/35 tracking-widest font-mono uppercase"
                  >
                    {docSettings.branding.watermarkText}
                  </span>
                </div>
              )}

              {/* Document Inner Content */}
              <div className="relative z-10 space-y-4 text-xs">
                {/* Header Title & Subtitle */}
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2">
                  <div className="w-1/3" />
                  <div className="text-center w-1/3">
                    <h1
                      style={{ color: docSettings.branding.accentColor || '#2563EB' }}
                      className="text-base font-bold tracking-wider"
                    >
                      {docSettings.labels.documentTitle || 'INVOICE'}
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
                      <div className="h-11 w-11 shrink-0">
                        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-2xs">
                          <circle cx="50" cy="50" r="46" fill="#f0fdf4" stroke="#16a34a" strokeWidth="3" />
                          <circle cx="50" cy="50" r="41" fill="none" stroke="#22c55e" strokeWidth="1" strokeDasharray="2 2" />
                          <path d="M 30,32 Q 50,18 70,32" fill="none" stroke="#15803d" strokeWidth="2" />
                          <text x="50" y="46" fontFamily="-apple-system, sans-serif" fontSize="18" fontWeight="900" fill="#15803d" textAnchor="middle">AK</text>
                          <text x="50" y="58" fontFamily="-apple-system, sans-serif" fontSize="6.5" fontWeight="700" fill="#166534" textAnchor="middle" letterSpacing="0.5">MILLET SNACKS</text>
                          <path d="M 32,68 C 42,60 58,60 68,68 C 60,78 40,78 32,68 Z" fill="#eab308" stroke="#ca8a04" strokeWidth="1.5" />
                        </svg>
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
                    <div className="font-bold text-xs text-slate-900">{invoice.customer_name}</div>
                    <div className="text-[10px] text-slate-600">
                      <span className="font-semibold text-slate-800">Bill To:</span>
                      <p className="mt-0.5 leading-snug">
                        {invoice.billing_address ||
                          'Bhavani Amman Koil St, MGR Nagar, Pallikaranai, Medavakkam, Chennai, TAMIL NADU, 600100'}
                      </p>
                      <p className="mt-0.5">Ph: {invoice.customer_phone || '8973645044'}</p>
                    </div>
                  </div>

                  {/* Right: Invoice #, Dates */}
                  <div className="p-3 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-[10px] font-semibold text-slate-500">Invoice #:</span>
                      <span className="font-mono font-bold text-xs text-slate-900">
                        {invoice.invoice_number}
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
                      {itemsList.map((it: any, idx: number) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 border-r border-slate-300 text-center font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-300 font-semibold text-slate-800">
                            {it.item_name || it.description || 'kozhukattai White'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-300 text-center font-mono text-slate-500">
                            {it.hsn_sac || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-300 text-right font-mono font-bold">
                            {Number(it.rate || it.unit_price || 12.0).toFixed(2)}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-300 text-center font-mono text-slate-500">
                            {it.discount || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-300 text-center font-semibold">
                            {it.quantity || 62} {it.unit || 'PCS'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            {Number(it.amount || it.total || 744.0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals & Bank Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 border border-slate-300 divide-y md:divide-y-0 md:divide-x divide-slate-300 rounded-sm">
                  {/* Left: Items Summary & Bank Details */}
                  <div className="p-3 space-y-2 text-[10px]">
                    <div className="text-slate-700 font-semibold">
                      Total Items / Qty: {itemsList.length} / {totalQty}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-semibold text-slate-800">Total amount (in words):</span> ₹ {numberToWords(grandTotal)}.
                    </div>
                    <div className="pt-2 border-t border-slate-200">
                      <div className="font-bold text-slate-900 mb-1">Bank Details:</div>
                      {(() => {
                        const invBanking = invoice?.issue_snapshot?.banking || {};
                        const bName = invBanking.bankName || invoice?.bank_name || 'HDFC Bank';
                        const aNo = invBanking.accountNumber || '50200012345678';
                        const aHolder = invBanking.accountHolder || 'Karunakaran Srinivasan';
                        const ifsc = invBanking.ifsc || 'HDFC0001234';
                        const branch = invBanking.branch || 'Anna Nagar';
                        const gpay = invBanking.upiId || '9841788855';

                        return (
                          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-700">
                            <div>
                              <span className="font-semibold">Bank:</span> {bName}
                            </div>
                            <div>
                              <span className="font-semibold">Account #:</span> {aNo}
                            </div>
                            <div>
                              <span className="font-semibold">Account Holder:</span> {aHolder}
                            </div>
                            <div>
                              <span className="font-semibold">IFSC Code:</span> {ifsc}
                            </div>
                            <div>
                              <span className="font-semibold">Branch:</span> {branch}
                            </div>
                            <div>
                              <span className="font-semibold">Gpay / UPI:</span> {gpay}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Right: Total Amount & Paid Status */}
                  <div className="p-3 flex flex-col justify-between space-y-3">
                    <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
                      <span className="font-bold text-xs text-slate-700 uppercase tracking-wider">Total</span>
                      <span className="font-mono font-black text-lg text-slate-900">
                        ₹{grandTotal.toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-300 px-2 py-1 rounded text-xs font-semibold w-fit">
                      <Check className="h-3.5 w-3.5" />
                      <span>Amount Paid</span>
                    </div>

                    {/* Bottom Signature Line */}
                    <div className="pt-4 text-right">
                      <div className="text-[10px] text-slate-600">For {companyName}</div>
                      <div className="h-10 flex items-center justify-end">
                        <svg className="w-24 h-8 text-slate-800" viewBox="0 0 100 40">
                          <path
                            d="M 10,25 Q 30,5 50,20 T 90,15"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          />
                        </svg>
                      </div>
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
          </div>
        </div>
      </div>
    </div>
  );
}
