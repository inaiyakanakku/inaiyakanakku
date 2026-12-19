import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Receipt,
  FileText,
  Sparkles,
  Calendar,
  Save,
  RotateCcw,
  Check,
  Code,
  Tag,
  Building,
  User,
  Hash,
  Download,
  Sliders,
  Printer,
  Palette,
  Mail,
  MessageCircle,
  FileSpreadsheet,
  Layers,
  ChevronDown,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  Search,
  ExternalLink,
  ShieldCheck,
  Zap,
  Truck,
  CreditCard,
  ShoppingBag,
  AlertTriangle,
  Info,
  Stamp,
  Type,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  FORMULA_VARIABLES,
  DATE_FORMAT_OPTIONS,
  FORMULA_PRESETS,
  DEFAULT_FORMULA,
  DEFAULT_DATE_FORMAT,
  evaluateFilenameFormula,
  getSavedFilenameFormula,
  getSavedDateFormat,
  saveFilenameFormulaSettings,
  InvoiceContext,
} from '@/lib/filenameFormula';
import { notifySuccess, notifyError } from '@/lib/notify';
import {
  DocumentWatermarkConfig,
  WatermarkPosition,
  WatermarkType,
  WatermarkLayer,
  DocumentWatermarkDisplay,
  resolveWatermarkConfig,
  DEFAULT_WATERMARK_CONFIG,
  saveModuleDocumentSettings,
  loadModuleDocumentSettings,
} from '@/lib/watermarkHelper';

export interface DocumentSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
  companyId?: string;
  companyName?: string;
  moduleKey?: string; // Default: 'INVOICES'
  sampleInvoice?: {
    invoiceNumber?: string;
    customerName?: string;
    issueDate?: string;
    grandTotal?: number | string;
  };
  onSave?: (settings: any) => void;
}

export interface DocumentLayoutSettingsContentProps {
  moduleKey?: string;
  companyName?: string;
  token?: string;
  companyId?: string;
  sampleInvoice?: {
    invoiceNumber?: string;
    customerName?: string;
    issueDate?: string;
    grandTotal?: number | string;
  };
  onSave?: (settings: any) => void;
  onClose?: () => void;
  isEmbedded?: boolean;
  onOpenDrawer?: () => void;
  selectedModule?: string;
  onModuleChange?: (newModuleId: string) => void;
}

export const SUPPORTED_MODULES = [
  { id: 'INVOICES', label: 'Sales Invoices', icon: Receipt, docTitle: 'TAX INVOICE', prefix: 'INV-2026-' },
  { id: 'QUOTATIONS', label: 'Estimates & Quotes', icon: FileSpreadsheet, docTitle: 'ESTIMATE / QUOTATION', prefix: 'EST-2026-' },
  { id: 'ORDERS', label: 'Sales Orders', icon: ShoppingBag, docTitle: 'SALES ORDER', prefix: 'ORD-2026-' },
  { id: 'PAYMENTS', label: 'Payments Received', icon: CreditCard, docTitle: 'PAYMENT RECEIPT', prefix: 'PAY-2026-' },
  { id: 'DELIVERY_CHALLANS', label: 'Delivery Challans', icon: Truck, docTitle: 'DELIVERY CHALLAN', prefix: 'DC-2026-' },
  { id: 'CREDIT_NOTES', label: 'Credit Notes', icon: RotateCcw, docTitle: 'CREDIT NOTE', prefix: 'CN-2026-' },
  { id: 'PURCHASE_ORDERS', label: 'Purchase Orders', icon: Layers, docTitle: 'PURCHASE ORDER', prefix: 'PO-2026-' },
  { id: 'EXPENSES', label: 'Expenses', icon: Receipt, docTitle: 'EXPENSE VOUCHER', prefix: 'EXP-2026-' },
];

export interface ModuleSettingsState {
  pdfFontSize: 'small' | 'normal' | 'large';
  pdfOrientation: 'default' | 'portrait' | 'landscape';
  repeatHeader: boolean;
  enableItemHeaders: boolean;
  showStripedRows: boolean;
  showPercentagePerPage: boolean;
  margins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  export: {
    showConversionRate: boolean;
    showInPrint: boolean;
  };
  branding: {
    accentColor: string;
    watermarkText: string;
    showWatermark: boolean;
    watermarkOpacity?: number;
    watermarkColor?: string;
    watermarkType?: WatermarkType;
    watermarkImageUrl?: string;
    watermarkRotation?: number;
    watermarkPosition?: WatermarkPosition;
    watermarkFontSize?: number;
    watermarkFontFamily?: string;
    watermarkFontWeight?: string;
    watermarkLetterSpacing?: string;
    watermarkLayer?: WatermarkLayer;
    watermarkImageWidth?: number | string;
    watermarkImageHeight?: number | string;
    watermarkObjectFit?: 'contain' | 'cover' | 'fill' | 'scale-down';
    watermarkWidth?: number | string;
    watermarkHeight?: number | string;
    watermarkGrayscale?: boolean;
    watermarkUppercase?: boolean;
    pdfFooter: string;
    thermalFooter: string;
    headerImageUrl: string;
    footerImageUrl: string;
    bannerTopUrl: string;
    bannerBottomUrl: string;
  };
  display: {
    filenameFormula: string;
    dateFormat: string;
    documentPrefix: string;
    documentSuffix: string;
    nextNumber: string;
    resetCycle: string;
  };
  print: {
    pageSize: string;
    copiesCount: number;
    autoCut: boolean;
    openCashDrawer: boolean;
    printDuplicate: boolean;
  };
  labels: {
    documentTitle: string;
    itemHeader: string;
    hsnHeader: string;
    rateHeader: string;
    qtyHeader: string;
    amountHeader: string;
    dueDateLabel: string;
    termsConditions: string;
  };
  email: {
    subjectTemplate: string;
    bodyTemplate: string;
    whatsappTemplate: string;
    tallyVoucherType: string;
  };
}

export function getDefaultSettingsForModule(moduleId: string, companyName = 'AK ENTERPRISES'): ModuleSettingsState {
  const mod = SUPPORTED_MODULES.find((m) => m.id === moduleId) || SUPPORTED_MODULES[0];
  return {
    pdfFontSize: 'normal',
    pdfOrientation: 'default',
    repeatHeader: true,
    enableItemHeaders: false,
    showStripedRows: true,
    showPercentagePerPage: true,
    margins: {
      top: 0,
      bottom: 0,
      left: 24,
      right: 24,
    },
    export: {
      showConversionRate: false,
      showInPrint: false,
    },
    branding: {
      accentColor: '#2196F3',
      watermarkText: 'ORIGINAL',
      showWatermark: false,
      watermarkOpacity: 18,
      watermarkColor: '#64748b',
      watermarkType: 'text',
      watermarkImageUrl: '',
      watermarkRotation: -35,
      watermarkPosition: 'mid',
      watermarkFontSize: 110,
      watermarkFontFamily: 'monospace',
      watermarkFontWeight: '900',
      watermarkLetterSpacing: '10px',
      watermarkLayer: 'behind',
      watermarkImageWidth: '60%',
      watermarkImageHeight: 'auto',
      watermarkObjectFit: 'contain',
      watermarkWidth: '60%',
      watermarkHeight: 'auto',
      watermarkGrayscale: false,
      watermarkUppercase: true,
      pdfFooter: 'Debit: Karunakaran Srinivasan, GPay: 9841788855',
      thermalFooter: 'Powered by Swipe POS, https://getswipe.in',
      headerImageUrl: '',
      footerImageUrl: '',
      bannerTopUrl: '',
      bannerBottomUrl: '',
    },
    display: {
      filenameFormula: moduleId === 'INVOICES' ? getSavedFilenameFormula() : '{invoice_number}_{company_name}',
      dateFormat: moduleId === 'INVOICES' ? getSavedDateFormat() : 'DD-MM-YYYY',
      documentPrefix: mod.prefix,
      documentSuffix: '',
      nextNumber: '0001',
      resetCycle: 'fiscal_year',
    },
    print: {
      pageSize: 'A4',
      copiesCount: 1,
      autoCut: true,
      openCashDrawer: false,
      printDuplicate: false,
    },
    labels: {
      documentTitle: mod.docTitle,
      itemHeader: 'Item',
      hsnHeader: 'HSN/SAC',
      rateHeader: 'Rate',
      qtyHeader: 'Qty',
      amountHeader: 'Amount',
      dueDateLabel: 'Due Date',
      termsConditions: '1. Goods once sold will not be taken back.\n2. Interest @ 18% p.a. will be charged for overdue payments.',
    },
    email: {
      subjectTemplate: `${mod.docTitle} {invoice_number} from ${companyName}`,
      bodyTemplate: `Dear {customer_name},\n\nPlease find attached ${mod.docTitle} {invoice_number} for {total}.\n\nThank you for your business!\n${companyName}`,
      whatsappTemplate: `Hello {customer_name}, here is your ${mod.docTitle} *{invoice_number}* for *{total}* from ${companyName}.`,
      tallyVoucherType: moduleId === 'PAYMENTS' ? 'Receipt' : moduleId === 'ORDERS' ? 'Sales Order' : 'Sales',
    },
  };
}

// Layro Pro Styled Toggle Switch
function ToggleSwitch({
  checked,
  onChange,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${checked ? 'bg-blue-600' : 'bg-muted-foreground/30'
        }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${checked ? 'translate-x-4' : 'translate-x-0'
          }`}
      />
    </button>
  );
}

export function DocumentLayoutSettingsContent({
  moduleKey = 'INVOICES',
  companyName = 'AK ENTERPRISES',
  token,
  companyId,
  sampleInvoice,
  onSave,
  onClose,
  isEmbedded = false,
  onOpenDrawer,
  selectedModule: controlledModule,
  onModuleChange: controlledOnModuleChange,
}: DocumentLayoutSettingsContentProps) {
  const [internalModule, setInternalModule] = useState<string>(moduleKey);
  const activeModuleKey = controlledModule || internalModule;

  const [activeTab, setActiveTab] = useState<'display' | 'watermark' | 'print' | 'email'>('display');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const SEQ_TYPE_BY_MODULE: Record<string, { seqType: string; defaultPrefix: string }> = {
    INVOICES: { seqType: 'INVOICE', defaultPrefix: 'INV-' },
    QUOTATIONS: { seqType: 'QUOTATION', defaultPrefix: 'QUO-' },
    ORDERS: { seqType: 'ORDER', defaultPrefix: 'ORD-' },
    PAYMENTS: { seqType: 'RECEIPT', defaultPrefix: 'PAY-' },
    CREDIT_NOTES: { seqType: 'CREDIT_NOTE', defaultPrefix: 'CN-' },
  };

  const [sequenceForm, setSequenceForm] = useState<{
    seqType: string | null;
    prefix: string;
    paddingWidth: number;
    lastNumber: string;
    initialPrefix: string;
    initialPaddingWidth: number;
    initialLastNumber: string;
  }>(() => {
    const initialMeta = SEQ_TYPE_BY_MODULE[activeModuleKey];
    const initPrefix = initialMeta?.defaultPrefix || 'INV-';
    return {
      seqType: initialMeta?.seqType || null,
      prefix: initPrefix,
      paddingWidth: 4,
      lastNumber: '0',
      initialPrefix: initPrefix,
      initialPaddingWidth: 4,
      initialLastNumber: '0',
    };
  });

  // Settings state for active module
  const [settings, setSettings] = useState<ModuleSettingsState>(() =>
    getDefaultSettingsForModule(activeModuleKey, companyName)
  );

  useEffect(() => {
    if (searchQuery.toLowerCase().includes('watermark')) {
      setActiveTab('watermark');
    }
  }, [searchQuery]);

  // Load settings when activeModuleKey changes
  useEffect(() => {
    loadSettingsForModule(activeModuleKey);
  }, [activeModuleKey]);

  // Load settings for a specific module from local storage & API
  const loadSettingsForModule = async (modId: string) => {
    const defaults = getDefaultSettingsForModule(modId, companyName);
    try {
      const parsed = loadModuleDocumentSettings(modId);
      if (parsed) {
        setSettings({ ...defaults, ...parsed, branding: { ...defaults.branding, ...(parsed.branding || {}) } });
      } else {
        setSettings(defaults);
      }

      // If token and companyId are available, fetch persisted settings and active sequence from backend
      if (token && companyId) {
        const res = await fetch(`/api/v1/layouts?entityType=${modId}&layoutType=DOCUMENT_SETTINGS`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        let loadedSettings: any = null;
        if (res.ok) {
          const json = await res.json();
          if (json.data?.settings && Object.keys(json.data.settings).length > 0) {
            loadedSettings = json.data.settings;
          }
        }

        const seqMeta = SEQ_TYPE_BY_MODULE[modId] || null;
        let liveSeqDisplay: { documentPrefix?: string; nextNumber?: string } | null = null;
        if (seqMeta) {
          let resolvedPrefix = seqMeta.defaultPrefix;
          let resolvedWidth = 4;
          let resolvedNext = 1;
          let resolvedLast = 0;

          try {
            const seqRes = await fetch(`/api/v1/companies/${companyId}/sequences`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (seqRes.ok) {
              const seqJson = await seqRes.json();
              const matchedSeq = (seqJson.data || []).find((s: any) => s.document_type === seqMeta.seqType && s.active !== false);
              if (matchedSeq) {
                resolvedWidth = Math.max(1, Math.min(18, Number(matchedSeq.padding_width) || 4));
                resolvedPrefix = matchedSeq.prefix ?? seqMeta.defaultPrefix;
                resolvedNext = Math.max(1, Number(matchedSeq.next_number) || 1);
                resolvedLast = matchedSeq.last_number !== undefined
                  ? Math.max(0, Number(matchedSeq.last_number) || 0)
                  : Math.max(0, resolvedNext - 1);
                liveSeqDisplay = {
                  documentPrefix: resolvedPrefix,
                  nextNumber: String(resolvedNext).padStart(resolvedWidth, '0'),
                };
              }
            }
          } catch (_) {
            // Keep default display sequence values if sequence fetch fails
          }

          setSequenceForm({
            seqType: seqMeta.seqType,
            prefix: resolvedPrefix,
            paddingWidth: resolvedWidth,
            lastNumber: String(resolvedLast),
            initialPrefix: resolvedPrefix,
            initialPaddingWidth: resolvedWidth,
            initialLastNumber: String(resolvedLast),
          });
        } else {
          setSequenceForm({
            seqType: null,
            prefix: defaults.display.documentPrefix,
            paddingWidth: 4,
            lastNumber: '0',
            initialPrefix: defaults.display.documentPrefix,
            initialPaddingWidth: 4,
            initialLastNumber: '0',
          });
        }

        if (loadedSettings || liveSeqDisplay) {
          setSettings((prev) => ({
            ...prev,
            ...(loadedSettings || {}),
            display: {
              ...prev.display,
              ...(loadedSettings?.display || {}),
              ...(liveSeqDisplay || {}),
            },
          }));
        }
      }
    } catch (err) {
      console.warn('Error loading module document settings:', err);
      setSettings(defaults);
    }
  };

  const handleModuleChange = (newModuleId: string) => {
    if (controlledOnModuleChange) {
      controlledOnModuleChange(newModuleId);
    } else {
      setInternalModule(newModuleId);
    }
    loadSettingsForModule(newModuleId);
  };

  const currentModObj = SUPPORTED_MODULES.find((m) => m.id === activeModuleKey) || SUPPORTED_MODULES[0];

  const sampleContext: InvoiceContext = {
    invoiceNumber: sampleInvoice?.invoiceNumber || `${currentModObj.prefix}0042`,
    customerName: sampleInvoice?.customerName || 'Swayam Organic',
    companyName: companyName || 'AK ENTERPRISES',
    issueDate: sampleInvoice?.issueDate || '2026-10-26',
    dueDate: '2026-11-25',
    grandTotal: sampleInvoice?.grandTotal || '744',
    docType: 'Customer',
  };

  const previewFilename =
    evaluateFilenameFormula(settings.display.filenameFormula, sampleContext, settings.display.dateFormat) + '.pdf';

  const handleInsertToken = (tokenStr: string) => {
    setSettings((prev) => {
      const curr = prev.display.filenameFormula;
      const updated =
        curr.length > 0 && !curr.endsWith('_') && !curr.endsWith('-') && !curr.endsWith(' ')
          ? `${curr}_${tokenStr}`
          : `${curr}${tokenStr}`;
      return {
        ...prev,
        display: {
          ...prev.display,
          filenameFormula: updated,
        },
      };
    });
  };

  const handleAddSeparator = (sep: string) => {
    setSettings((prev) => ({
      ...prev,
      display: {
        ...prev.display,
        filenameFormula: `${prev.display.filenameFormula}${sep}`,
      },
    }));
  };

  const handleApplyPreset = (presetFormula: string, presetDateFormat: string) => {
    setSettings((prev) => ({
      ...prev,
      display: {
        ...prev.display,
        filenameFormula: presetFormula,
        dateFormat: presetDateFormat,
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      let updatedDisplaySequence: { documentPrefix?: string; nextNumber?: string } = {};

      // 0. Persist updated Last Bill / Document Number sequence config if modified
      const hasSequenceChanges =
        Boolean(sequenceForm.seqType) &&
        (sequenceForm.lastNumber !== sequenceForm.initialLastNumber ||
          sequenceForm.prefix !== sequenceForm.initialPrefix ||
          sequenceForm.paddingWidth !== sequenceForm.initialPaddingWidth);

      if (hasSequenceChanges && sequenceForm.seqType && token && companyId) {
        const cleanPrefix = String(sequenceForm.prefix || '').replace(/^\s+/, '');
        if (!cleanPrefix.trim()) {
          throw new Error('Sequence prefix cannot be empty.');
        }

        const rawLastStr = String(sequenceForm.lastNumber ?? '').trim();
        const parsedLast = rawLastStr === '' ? 0 : Number.parseInt(rawLastStr, 10);
        if (!Number.isFinite(parsedLast) || parsedLast < 0 || (rawLastStr !== '' && !/^\d+$/.test(rawLastStr))) {
          throw new Error('Last bill number must be 0 or a positive whole number.');
        }

        const safeWidth = Math.max(1, Math.min(18, Number(sequenceForm.paddingWidth) || 4));

        const seqRes = await fetch(`/api/v1/companies/${companyId}/sequences`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            documentType: sequenceForm.seqType,
            prefix: cleanPrefix,
            paddingWidth: safeWidth,
            lastNumber: parsedLast,
          }),
        });

        const seqJson = await seqRes.json().catch(() => ({}));
        if (!seqRes.ok) {
          throw new Error(seqJson.error?.message || 'Failed to save last bill number sequence.');
        }

        const savedSeq = seqJson.data || {};
        const savedNext = Math.max(1, Number(savedSeq.next_number ?? parsedLast + 1));
        const savedLast = Math.max(0, Number(savedSeq.last_number ?? savedNext - 1));
        const savedWidth = Math.max(1, Math.min(18, Number(savedSeq.padding_width ?? safeWidth)));
        const savedPrefix = savedSeq.prefix ?? cleanPrefix;

        updatedDisplaySequence = {
          documentPrefix: savedPrefix,
          nextNumber: String(savedNext).padStart(savedWidth, '0'),
        };

        setSequenceForm({
          seqType: sequenceForm.seqType,
          prefix: savedPrefix,
          paddingWidth: savedWidth,
          lastNumber: String(savedLast),
          initialPrefix: savedPrefix,
          initialPaddingWidth: savedWidth,
          initialLastNumber: String(savedLast),
        });

        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('document-sequence-updated', {
              detail: { documentType: sequenceForm.seqType, sequence: savedSeq },
            })
          );
        }
      }

      const sanitizedSettings = {
        ...settings,
        margins: {
          top: Number(settings.margins.top) || 0,
          bottom: Number(settings.margins.bottom) || 0,
          left: Number(settings.margins.left) || 0,
          right: Number(settings.margins.right) || 0,
        },
        display: {
          ...settings.display,
          ...updatedDisplaySequence,
        },
      };

      if (Object.keys(updatedDisplaySequence).length > 0) {
        setSettings(sanitizedSettings);
      }

      // 1. Cache in localStorage (both uppercase and lowercase)
      saveModuleDocumentSettings(activeModuleKey, sanitizedSettings);

      // 2. Synchronize invoice formula globally if editing Invoices
      if (activeModuleKey === 'INVOICES') {
        saveFilenameFormulaSettings(sanitizedSettings.display.filenameFormula, sanitizedSettings.display.dateFormat);
      }

      // 3. Persist to Postgres page_layouts table with layout_type = 'DOCUMENT_SETTINGS'
      if (token && companyId) {
        await fetch(`/api/v1/layouts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            entityType: activeModuleKey,
            layoutType: 'DOCUMENT_SETTINGS',
            name: `${currentModObj.label} Document Settings`,
            settings: sanitizedSettings,
          }),
        }).catch((err) => console.warn('Backend layout save error:', err));
      }

      if (onSave) {
        onSave(sanitizedSettings);
      }

      setJustSaved(true);
      notifySuccess(`${currentModObj.label} document layout settings saved successfully.`);
      setTimeout(() => {
        setJustSaved(false);
        if (onClose && !isEmbedded) {
          onClose();
        }
      }, 700);
    } catch (err: any) {
      notifyError(`Failed to save settings: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    const defaults = getDefaultSettingsForModule(activeModuleKey, companyName);
    setSettings(defaults);
    localStorage.removeItem(`module_document_settings_${activeModuleKey}`);
    notifySuccess(`Reset ${currentModObj.label} layout settings to defaults.`);
  };

  return (
    <div className={`flex flex-col h-full bg-card ${isEmbedded ? 'rounded-xl border border-border overflow-hidden' : ''}`}>
      {/* Top Header Bar (Matching Screenshot) */}
      <div className="px-6 py-3 border-b border-border flex items-center justify-between bg-card">
        <div className="flex items-center gap-3">
          {!isEmbedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}
          <div>
            <h2 className="text-base font-bold text-foreground">Document settings</h2>
            {isEmbedded && (
              <p className="text-[11px] text-muted-foreground">
                Configure PDF layout, margins, branding, and templates for {currentModObj.label}.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Module Switcher Dropdown */}
          <div className="relative">
            <select
              value={activeModuleKey}
              onChange={(e) => handleModuleChange(e.target.value)}
              className="h-8 px-2.5 pr-8 rounded-lg text-xs font-semibold bg-muted dark:bg-muted border border-border text-foreground dark:text-foreground cursor-pointer focus:outline-hidden"
            >
              {SUPPORTED_MODULES.map((m) => (
                <option key={m.id} value={m.id}>
                  Module: {m.label}
                </option>
              ))}
            </select>
          </div>

          {isEmbedded && onOpenDrawer && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenDrawer}
              className="h-8 px-3 text-xs font-medium gap-1.5 hidden sm:inline-flex"
              title="Open full drawer view"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open in Drawer</span>
            </Button>
          )}

          {/* Top Primary Action (Action First) */}
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="btn-save h-8 px-4 text-xs font-semibold cursor-pointer shadow-xs gap-1.5"
          >
            {justSaved ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Saved!</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save changes'}</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Sub-bar: Customisation & Operations */}
      <div className="px-6 py-2 bg-muted/40/80 dark:bg-muted/30 border-b border-border flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Module Operations &amp; Settings</span>
        <span className="text-[11px] text-muted-foreground font-medium">Configuring: {currentModObj.label}</span>
      </div>

      {/* Tab Navigation Bar (File Naming & Formula | POS & Hardware Printing | Email & WhatsApp Sharing) */}
      <div className="px-6 border-b border-border bg-card flex items-center justify-between overflow-x-auto gap-4">
        <div className="flex items-center gap-1 sm:gap-2">
          {[
            { id: 'display', label: 'File Naming & Formula', icon: Tag },
            { id: 'watermark', label: 'Watermark', icon: Stamp },
            { id: 'print', label: 'POS & Hardware Printing', icon: Printer },
            { id: 'email', label: 'Email & WhatsApp Sharing', icon: Mail },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3 px-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${isActive
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-muted-foreground dark:text-muted-foreground hover:text-foreground dark:hover:text-foreground'
                  }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative shrink-0 hidden sm:block">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search settings..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-7 pl-8 pr-3 text-xs rounded-md border border-border bg-muted/40 w-36 focus:w-48 transition-all focus:outline-hidden"
          />
        </div>
      </div>

      {/* Visual Design Callout Banner */}
      <div className="mx-6 mt-4 p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-1.5 rounded-lg bg-blue-600 text-white mt-0.5 shrink-0">
            <Palette className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-foreground">Visual Layout &amp; Template Design</div>
            <p className="text-[11px] text-muted-foreground leading-normal mt-0.5">
              Table borders, column headers, page margins, fonts, colors, and signatures are styled visually in <strong>Templates &amp; PDF Studio</strong>.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            if (onClose && !isEmbedded) onClose();
            window.location.hash = '#/settings/templates';
          }}
          className="h-7 px-3 text-xs font-semibold border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-100/60 dark:hover:bg-blue-900/40 shrink-0 gap-1.5"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open Templates Studio</span>
        </Button>
      </div>

      {/* Drawer Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-8 text-xs text-foreground dark:text-foreground bg-card">
        {/* TAB 1: FILE NAMING & FORMULA */}
        {activeTab === 'display' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Live Interactive Preview */}
            <div className="bg-linear-to-br from-slate-900 via-slate-800 to-blue-950 text-white rounded-xl p-4 shadow-inner border border-slate-700/60 space-y-2">
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-[11px] font-semibold tracking-wide uppercase flex items-center gap-1.5 text-blue-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Live Download File Name Preview
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-mono border border-emerald-500/30">
                  Active Formula
                </span>
              </div>
              <div className="font-mono text-base font-bold tracking-tight text-white break-all">
                {previewFilename}
              </div>
              <p className="text-[10px] text-muted-foreground">
                Target Document: <span className="font-semibold text-slate-200">{currentModObj.label}</span>
              </p>
            </div>

            {/* Presets */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-blue-600" />
                <span>Formula Presets</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FORMULA_PRESETS.map((p) => {
                  const isSelected = settings.display.filenameFormula === p.formula;
                  return (
                    <button
                      key={p.id || p.name}
                      type="button"
                      onClick={() => handleApplyPreset(p.formula, p.dateFormat)}
                      className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 shadow-xs ring-1 ring-blue-600'
                        : 'border-border hover:border-primary/50 bg-card'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-foreground">{p.name}</span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-blue-600" />}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground mt-0.5 truncate">
                        {p.formula}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Formula Input */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Code className="h-3.5 w-3.5 text-purple-600" />
                <span>Configure File Name Pattern</span>
              </label>
              <Input
                value={settings.display.filenameFormula}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    display: { ...prev.display, filenameFormula: e.target.value },
                  }))
                }
                className="font-mono text-xs h-9 bg-card"
                placeholder="{invoice_number}_{company_name}"
              />
            </div>

            {/* Clickable Variable Tokens */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-muted-foreground">Click to insert variables:</div>
              <div className="flex flex-wrap gap-1.5">
                {FORMULA_VARIABLES.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => handleInsertToken(v.token)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted dark:bg-muted hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-blue-600 font-bold">{v.token}</span>
                    <span className="text-muted-foreground">({v.label})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Separators */}
            <div className="flex items-center gap-2 pt-1 border-t border-border">
              <span className="text-[11px] font-semibold text-muted-foreground">Add Separator:</span>
              <button
                type="button"
                onClick={() => handleAddSeparator('_')}
                className="h-6 px-2 rounded bg-muted dark:bg-muted font-mono font-bold hover:bg-accent"
              >
                _ Underscore
              </button>
              <button
                type="button"
                onClick={() => handleAddSeparator('-')}
                className="h-6 px-2 rounded bg-muted dark:bg-muted font-mono font-bold hover:bg-accent"
              >
                - Hyphen
              </button>
            </div>

            {/* Date Format */}
            <div className="space-y-2 pt-2 border-t border-border">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>Date Format for {`{date}`}</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {DATE_FORMAT_OPTIONS.map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer ${settings.display.dateFormat === opt.key
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : 'border-border'
                      }`}
                  >
                    <input
                      type="radio"
                      name="dateFormat"
                      value={opt.key}
                      checked={settings.display.dateFormat === opt.key}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          display: { ...prev.display, dateFormat: e.target.value },
                        }))
                      }
                      className="h-3.5 w-3.5 text-emerald-600 cursor-pointer"
                    />
                    <div>
                      <div className="font-semibold text-xs">{opt.label}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{opt.sample}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Document Numbering Sequence Integration */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 text-blue-600" />
                  <span>Document Sequence &amp; Auto-Numbering</span>
                </label>
                <a
                  href="#/settings/sequences"
                  onClick={() => {
                    if (onClose && !isEmbedded) onClose();
                  }}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium"
                >
                  <span>Configure in Document Sequences</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="p-3.5 rounded-xl border border-border bg-muted/30 text-xs text-muted-foreground space-y-3">
                {sequenceForm.seqType ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="doc-settings-last-bill-number"
                          className="text-[11px] font-semibold text-foreground block"
                        >
                          {activeModuleKey === 'INVOICES' ? 'Last Bill Number' : 'Last Document Number'}
                        </label>
                        <Input
                          id="doc-settings-last-bill-number"
                          type="number"
                          min={0}
                          step={1}
                          value={sequenceForm.lastNumber}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^\d+$/.test(val)) {
                              setSequenceForm((prev) => ({ ...prev, lastNumber: val }));
                            }
                          }}
                          placeholder="0"
                          className="h-8 text-xs font-mono bg-card"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          Next {activeModuleKey === 'INVOICES' ? 'invoice' : 'document'} starts at last + 1
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="doc-settings-sequence-prefix"
                          className="text-[11px] font-semibold text-foreground block"
                        >
                          Prefix
                        </label>
                        <Input
                          id="doc-settings-sequence-prefix"
                          type="text"
                          value={sequenceForm.prefix}
                          onChange={(e) =>
                            setSequenceForm((prev) => ({ ...prev, prefix: e.target.value }))
                          }
                          placeholder="e.g. AKMS - "
                          className="h-8 text-xs font-mono bg-card"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          Prepended to number
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="doc-settings-padding-width"
                          className="text-[11px] font-semibold text-foreground block"
                        >
                          Digits (Padding)
                        </label>
                        <Input
                          id="doc-settings-padding-width"
                          type="number"
                          min={1}
                          max={18}
                          value={sequenceForm.paddingWidth}
                          onChange={(e) => {
                            const val = Number.parseInt(e.target.value, 10);
                            setSequenceForm((prev) => ({
                              ...prev,
                              paddingWidth: Number.isFinite(val) ? Math.max(1, Math.min(18, val)) : 4,
                            }));
                          }}
                          className="h-8 text-xs font-mono bg-card"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          Zero-pad width (1–18)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {activeModuleKey === 'INVOICES' ? 'Last Bill:' : 'Last Document:'}
                        </span>
                        <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-[11px] font-bold text-foreground">
                          {Number(sequenceForm.lastNumber || 0) > 0
                            ? `${sequenceForm.prefix}${String(sequenceForm.lastNumber).padStart(sequenceForm.paddingWidth, '0')}`
                            : 'None (starts fresh)'}
                        </code>
                        <span className="text-muted-foreground">&rarr;</span>
                        <span className="font-semibold text-foreground">
                          {activeModuleKey === 'INVOICES' ? 'Next Invoice #:' : 'Next Sequence #:'}
                        </span>
                        <code className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                          {`${sequenceForm.prefix}${String(Math.max(0, Number.parseInt(sequenceForm.lastNumber || '0', 10) || 0) + 1).padStart(sequenceForm.paddingWidth, '0')}`}
                        </code>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">Active Prefix:</span>
                    <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-[11px] font-bold text-foreground">
                      {settings.display.documentPrefix || currentModObj.prefix}
                    </code>
                    <span className="text-muted-foreground">|</span>
                    <span className="font-semibold text-foreground">Next Sequence #:</span>
                    <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-[11px] font-bold text-foreground">
                      {settings.display.nextNumber || '0001'}
                    </code>
                  </div>
                )}
                <p className="text-[11px] leading-relaxed">
                  Sequential counters stay synchronized with <strong>Settings &rarr; Document Sequences</strong> to prevent duplicate numbers across registers.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DOCUMENT WATERMARK */}
        {activeTab === 'watermark' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Document Watermark Section */}
            <div className="space-y-4" id="section-watermark">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60 mt-0.5 shrink-0">
                    <Stamp className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-foreground">Document Watermark</label>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        PDF &amp; Print Overlay
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                      Render a semi-transparent diagonal watermark across all previews, direct printouts, and downloaded PDFs for {currentModObj.label}.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  id="toggle-watermark"
                  checked={settings.branding.showWatermark}
                  onChange={(checked) =>
                    setSettings((prev) => ({
                      ...prev,
                      branding: { ...prev.branding, showWatermark: checked },
                    }))
                  }
                />
              </div>

              {settings.branding.showWatermark && (
                <div className="p-4 rounded-xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/30 dark:bg-indigo-950/10 space-y-4 animate-in fade-in-50 duration-150">
                  {/* Mode Selector: Text vs Image */}
                  <div className="flex items-center justify-between pb-2 border-b border-indigo-100 dark:border-indigo-900/30">
                    <span className="text-xs font-bold text-foreground">Watermark Type</span>
                    <div className="inline-flex rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, watermarkType: 'text' },
                          }))
                        }
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${settings.branding.watermarkType !== 'image'
                          ? 'bg-indigo-600 text-white shadow-2xs font-bold'
                          : 'text-muted-foreground hover:text-foreground'
                          }`}
                      >
                        <Type className="h-3.5 w-3.5" />
                        <span>Text Watermark</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            branding: {
                              ...prev.branding,
                              watermarkType: 'image',
                              watermarkImageUrl: prev.branding.watermarkImageUrl || '/ak-millet-snacks-logo.png',
                            },
                          }))
                        }
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${settings.branding.watermarkType === 'image'
                          ? 'bg-indigo-600 text-white shadow-2xs font-bold'
                          : 'text-muted-foreground hover:text-foreground'
                          }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Image Watermark</span>
                      </button>
                    </div>
                  </div>

                  {/* Mode 1: Text Options */}
                  {settings.branding.watermarkType !== 'image' && (
                    <div className="space-y-3">
                      {/* Watermark Text Input & Uppercase Toggle */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-foreground">Watermark Text</label>
                          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={settings.branding.watermarkUppercase !== false}
                              onChange={(e) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: { ...prev.branding, watermarkUppercase: e.target.checked },
                                }))
                              }
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Uppercase</span>
                          </label>
                        </div>
                        <Input
                          value={settings.branding.watermarkText}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              branding: { ...prev.branding, watermarkText: e.target.value },
                            }))
                          }
                          placeholder="e.g. ORIGINAL, DUPLICATE, PAID, TAX INVOICE"
                          className="h-9 text-xs font-mono font-bold uppercase tracking-wider bg-white dark:bg-slate-900"
                        />
                      </div>

                      {/* Quick Preset Pills */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-muted-foreground">Quick Presets:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: 'ORIGINAL', color: 'border-slate-300 dark:border-slate-700' },
                            { label: 'DUPLICATE', color: 'border-slate-300 dark:border-slate-700' },
                            { label: 'PAID', color: 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300' },
                            { label: 'TAX INVOICE', color: 'border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300' },
                            { label: 'COPY', color: 'border-slate-300 dark:border-slate-700' },
                            { label: 'CANCELLED', color: 'border-red-300 dark:border-red-700 text-red-700 dark:text-red-300' },
                            { label: 'SAMPLE', color: 'border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300' },
                            { label: 'CONFIDENTIAL', color: 'border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300' },
                            { label: 'DRAFT', color: 'border-slate-300 dark:border-slate-700' },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: { ...prev.branding, watermarkText: preset.label },
                                }))
                              }
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold font-mono border bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-2xs ${settings.branding.watermarkText?.toUpperCase() === preset.label
                                ? 'ring-2 ring-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 border-indigo-400'
                                : preset.color
                                }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Color Tone */}
                      <div className="space-y-1.5 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                        <label className="text-[11px] font-semibold text-foreground">Color Tone</label>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {[
                            { color: '#64748b', name: 'Slate' },
                            { color: '#2563eb', name: 'Blue' },
                            { color: '#059669', name: 'Emerald' },
                            { color: '#e11d48', name: 'Rose' },
                            { color: '#d97706', name: 'Amber' },
                            { color: '#7c3aed', name: 'Purple' },
                            { color: '#dc2626', name: 'Crimson' },
                          ].map((c) => {
                            const currentC = settings.branding.watermarkColor || '#64748b';
                            const isSel = currentC === c.color;
                            return (
                              <button
                                key={c.color}
                                type="button"
                                title={c.name}
                                onClick={() =>
                                  setSettings((prev) => ({
                                    ...prev,
                                    branding: { ...prev.branding, watermarkColor: c.color },
                                  }))
                                }
                                className={`h-7 px-2 rounded-md border text-[10.5px] font-medium flex items-center gap-1 transition-all cursor-pointer ${isSel
                                  ? 'ring-2 ring-indigo-500 border-indigo-500 bg-white dark:bg-slate-800 font-bold'
                                  : 'border-border bg-white dark:bg-slate-800 opacity-80 hover:opacity-100'
                                  }`}
                              >
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                                <span>{c.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Mode 2: Image Options */}
                  {settings.branding.watermarkType === 'image' && (
                    <div className="space-y-3">
                      {/* Image Source Input & Upload */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-foreground">Watermark Image</label>
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: {
                                  ...prev.branding,
                                  watermarkImageUrl: '/ak-millet-snacks-logo.png',
                                },
                              }))
                            }
                            className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                          >
                            Use Company Logo
                          </button>
                        </div>
                        <div className="flex gap-2">
                          <Input
                            value={settings.branding.watermarkImageUrl || ''}
                            onChange={(e) =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, watermarkImageUrl: e.target.value },
                              }))
                            }
                            placeholder="Image URL or upload a file"
                            className="h-9 text-xs bg-white dark:bg-slate-900"
                          />
                          <label className="h-9 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => {
                                  if (typeof reader.result === 'string') {
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: { ...prev.branding, watermarkImageUrl: reader.result as string },
                                    }));
                                  }
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Grayscale filter */}
                      <div className="pt-1">
                        <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(settings.branding.watermarkGrayscale)}
                            onChange={(e) =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, watermarkGrayscale: e.target.checked },
                              }))
                            }
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Grayscale / Monochrome Filter</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Placement: Mid vs Top 10%, 20%, 30% */}
                  <div className="space-y-1.5 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                    <label className="text-[11px] font-semibold text-foreground">Placement on Page (Vertical Position)</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { pos: 'mid', label: 'Mid (50%)' },
                        { pos: '10%', label: 'Top: 10%' },
                        { pos: '20%', label: 'Top: 20%' },
                        { pos: '30%', label: 'Top: 30%' },
                      ].map((p) => {
                        const rawPos = String(settings.branding.watermarkPosition || 'mid').toLowerCase().trim();
                        let curPos = 'mid';
                        if (rawPos === '10%' || rawPos === '10' || rawPos === 'top-10') curPos = '10%';
                        else if (rawPos === '20%' || rawPos === '20' || rawPos === 'top-20' || rawPos === 'top-center' || rawPos === 'top') curPos = '20%';
                        else if (rawPos === '30%' || rawPos === '30' || rawPos === 'top-30') curPos = '30%';
                        else curPos = 'mid';

                        const isSel = curPos === p.pos;
                        return (
                          <button
                            key={p.pos}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, watermarkPosition: p.pos as WatermarkPosition },
                              }))
                            }
                            className={`py-1.5 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                              isSel
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-bold'
                                : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Size: % of Width and Height */}
                  {(() => {
                    const widthPercentNum = typeof settings.branding.watermarkWidth === 'number'
                      ? settings.branding.watermarkWidth
                      : parseFloat(String(settings.branding.watermarkWidth || settings.branding.watermarkImageWidth || 60)) || 60;

                    const rawHeight = settings.branding.watermarkHeight || settings.branding.watermarkImageHeight || 'auto';
                    const heightDisplay = String(rawHeight).toLowerCase() === 'auto'
                      ? 'Auto'
                      : String(rawHeight).replace(/%/g, '');

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                        {/* Width (%) */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-foreground">Width (% of Page)</label>
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                              {widthPercentNum}%
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              min={10}
                              max={100}
                              value={widthPercentNum}
                              onChange={(e) => {
                                const val = Math.max(10, Math.min(100, Number(e.target.value) || 60));
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: {
                                    ...prev.branding,
                                    watermarkWidth: `${val}%`,
                                    watermarkImageWidth: `${val}%`,
                                  },
                                }));
                              }}
                              className="h-7 text-xs font-mono bg-white dark:bg-slate-900"
                            />
                            <span className="text-xs font-mono text-muted-foreground">%</span>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {[40, 60, 80, 100].map((w) => (
                              <button
                                key={w}
                                type="button"
                                onClick={() =>
                                  setSettings((prev) => ({
                                    ...prev,
                                    branding: {
                                      ...prev.branding,
                                      watermarkWidth: `${w}%`,
                                      watermarkImageWidth: `${w}%`,
                                    },
                                  }))
                                }
                                className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${widthPercentNum === w
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                  }`}
                              >
                                {w}%
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Height (%) */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-foreground">Height (% of Page)</label>
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                              {heightDisplay === 'Auto' ? 'Auto' : `${heightDisplay}%`}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              value={heightDisplay === 'Auto' ? '' : heightDisplay}
                              onChange={(e) => {
                                const val = e.target.value.trim();
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: {
                                    ...prev.branding,
                                    watermarkHeight: val === '' ? 'auto' : `${Math.max(10, Math.min(100, Number(val) || 50))}%`,
                                    watermarkImageHeight: val === '' ? 'auto' : `${Math.max(10, Math.min(100, Number(val) || 50))}%`,
                                  },
                                }));
                              }}
                              placeholder="Auto"
                              className="h-7 text-xs font-mono bg-white dark:bg-slate-900"
                            />
                            <span className="text-xs font-mono text-muted-foreground">%</span>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              { val: 'auto', label: 'Auto' },
                              { val: '30%', label: '30%' },
                              { val: '50%', label: '50%' },
                              { val: '80%', label: '80%' },
                            ].map((h) => {
                              const isSel = (heightDisplay === 'Auto' && h.val === 'auto') || `${heightDisplay}%` === h.val;
                              return (
                                <button
                                  key={h.val}
                                  type="button"
                                  onClick={() =>
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: {
                                        ...prev.branding,
                                        watermarkHeight: h.val,
                                        watermarkImageHeight: h.val,
                                      },
                                    }))
                                  }
                                  className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${isSel
                                    ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                    : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                    }`}
                                >
                                  {h.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Minimal Rotation */}
                  <div className="space-y-1.5 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                    <label className="text-[11px] font-semibold text-foreground">Rotation</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { val: -35, label: 'Diagonal (-35°)' },
                        { val: 0, label: 'Horizontal (0°)' },
                        { val: -45, label: 'Slanted (-45°)' },
                      ].map((r) => {
                        const isSel = (settings.branding.watermarkRotation ?? -35) === r.val;
                        return (
                          <button
                            key={r.val}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, watermarkRotation: r.val },
                              }))
                            }
                            className={`py-1 text-[10.5px] font-medium rounded-lg border text-center transition-all cursor-pointer ${isSel
                              ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                              : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                              }`}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Transparency / Opacity (0% - 100%) */}
                  <div className="space-y-1.5 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="text-[11px] font-semibold text-foreground">Transparency / Opacity</label>
                        <p className="text-[10px] text-muted-foreground">Always rendered transparent behind document content.</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={settings.branding.watermarkOpacity ?? 18}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Number(e.target.value);
                            setSettings((prev) => ({
                              ...prev,
                              branding: { ...prev.branding, watermarkOpacity: Math.max(0, Math.min(100, val)) },
                            }));
                          }}
                          className="h-6 w-14 text-center font-mono text-xs font-bold px-1 bg-white dark:bg-slate-900"
                        />
                        <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">%</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 pt-1">
                      <span className="text-[10px] font-mono text-muted-foreground">0%</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={settings.branding.watermarkOpacity ?? 18}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, watermarkOpacity: Number(e.target.value) },
                          }))
                        }
                        className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                      />
                      <span className="text-[10px] font-mono text-muted-foreground">100%</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 pt-1">
                      {[
                        { val: 10, label: '10% Faint' },
                        { val: 18, label: '18% Default' },
                        { val: 30, label: '30% Clear' },
                        { val: 50, label: '50% Prominent' },
                      ].map((op) => {
                        const currentVal = settings.branding.watermarkOpacity ?? 18;
                        const isSel = currentVal === op.val;
                        return (
                          <button
                            key={op.val}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, watermarkOpacity: op.val },
                              }))
                            }
                            className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${isSel
                              ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                              : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                              }`}
                          >
                            {op.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Mini Preview Box */}
                  <div className="pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Live Document Sheet Preview
                    </div>
                    <div className="relative h-32 w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg shadow-inner overflow-hidden select-none">
                      {/* Document Skeleton Lines */}
                      <div className="absolute inset-0 p-3 space-y-2 opacity-25 pointer-events-none">
                        <div className="flex justify-between items-center border-b pb-1">
                          <div className="h-3 w-20 bg-slate-400 rounded-xs" />
                          <div className="h-3 w-12 bg-slate-400 rounded-xs" />
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                          <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                          <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                        </div>
                        <div className="space-y-1 pt-1">
                          <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-xs" />
                          <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-xs" />
                          <div className="h-2 w-3/4 bg-slate-200 dark:bg-slate-700 rounded-xs" />
                        </div>
                      </div>

                      {/* Interactive Live Watermark Display */}
                      <DocumentWatermarkDisplay config={settings.branding} scale={0.28} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: POS & HARDWARE PRINTING */}
        {activeTab === 'print' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Default Paper Format */}
            <div className="space-y-3">
              <h4 className="font-bold text-xs text-foreground">Default Paper Format</h4>
              <p className="text-[11px] text-muted-foreground">Select the default physical paper size for printer dialogs.</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: 'A4', label: 'Standard A4', desc: 'Full page sheet' },
                  { id: 'A5', label: 'A5 Half Sheet', desc: 'Compact landscape' },
                  { id: 'THERMAL_3INCH', label: 'Thermal POS 3"', desc: '80mm receipt roll' },
                  { id: 'THERMAL_2INCH', label: 'Thermal POS 2"', desc: '58mm receipt roll' },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({ ...prev, print: { ...prev.print, pageSize: fmt.id } }))
                    }
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${settings.print.pageSize === fmt.id
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-600'
                      : 'border-border hover:bg-accent'
                      }`}
                  >
                    <div className="font-bold text-xs">{fmt.label}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{fmt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Copies Count */}
            <div className="space-y-2 pt-3 border-t border-border">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-xs text-foreground">Default Number of Copies</h4>
                  <p className="text-[11px] text-muted-foreground">Number of copies sent to the printer per print job.</p>
                </div>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={settings.print.copiesCount ?? 1}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(5, Number(e.target.value) || 1));
                    setSettings((prev) => ({ ...prev, print: { ...prev.print, copiesCount: val } }));
                  }}
                  className="w-20 h-8 text-center text-xs font-semibold"
                />
              </div>
            </div>

            {/* Thermal POS Peripherals */}
            <div className="space-y-3 pt-3 border-t border-border">
              <h4 className="font-bold text-xs text-foreground">Thermal POS Peripherals &amp; Hardware Automation</h4>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-xs">Auto-cut paper</div>
                    <p className="text-[11px] text-muted-foreground">Trigger printer guillotine cut command after receipt print.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.print.autoCut}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, print: { ...prev.print, autoCut: v } }))
                    }
                  />
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-2">
                  <div>
                    <div className="font-semibold text-xs">Open cash drawer on print</div>
                    <p className="text-[11px] text-muted-foreground">Send RJ11/RJ12 drawer kick pulse to cash register drawer.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.print.openCashDrawer}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, print: { ...prev.print, openCashDrawer: v } }))
                    }
                  />
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-2">
                  <div>
                    <div className="font-semibold text-xs">Print Duplicate Copy</div>
                    <p className="text-[11px] text-muted-foreground">Print an extra copy labeled 'Merchant Duplicate' automatically.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.print.printDuplicate}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, print: { ...prev.print, printDuplicate: v } }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: EMAIL & WHATSAPP SHARING */}
        {activeTab === 'email' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="space-y-3">
              <h4 className="font-bold text-xs text-foreground">Email Sharing Template</h4>
              <div>
                <span className="text-[11px] text-muted-foreground font-semibold">Subject Line</span>
                <Input
                  value={settings.email.subjectTemplate}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      email: { ...prev.email, subjectTemplate: e.target.value },
                    }))
                  }
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground font-semibold">Email Body</span>
                <Textarea
                  value={settings.email.bodyTemplate}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      email: { ...prev.email, bodyTemplate: e.target.value },
                    }))
                  }
                  rows={4}
                  className="text-xs mt-1 font-mono"
                />
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-border">
              <h4 className="font-bold text-xs text-foreground">WhatsApp Instant Message</h4>
              <p className="text-[11px] text-muted-foreground">Template used when clicking Share on WhatsApp. Supports *bold* markdown.</p>
              <Textarea
                value={settings.email.whatsappTemplate}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    email: { ...prev.email, whatsappTemplate: e.target.value },
                  }))
                }
                rows={2}
                className="text-xs font-mono"
              />
            </div>

            <div className="space-y-3 pt-3 border-t border-border">
              <h4 className="font-bold text-xs text-foreground">Tally Voucher Type Mapping</h4>
              <p className="text-[11px] text-muted-foreground">Default voucher type when syncing documents to Tally Prime.</p>
              <Input
                value={settings.email.tallyVoucherType}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    email: { ...prev.email, tallyVoucherType: e.target.value },
                  }))
                }
                className="h-8 text-xs max-w-xs"
                placeholder="e.g. Sales, Receipt"
              />
            </div>
          </div>
        )}
      </div>

      {/* Drawer Footer (Action First, Cancel / Reset Second) */}
      <div className="p-4 border-t border-border flex items-center justify-between bg-muted/40">
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetDefaults}
            className="h-8 px-3 text-xs text-muted-foreground hover:text-foreground gap-1"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Defaults</span>
          </Button>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="btn-save h-8 px-4 text-xs font-semibold cursor-pointer shadow-xs gap-1.5"
          >
            {justSaved ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Saved!</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save changes'}</span>
              </>
            )}
          </Button>

          {onClose && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="h-8 px-4 text-xs font-semibold bg-card border-border text-foreground cursor-pointer"
            >
              Cancel
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DocumentSettingsModal({
  isOpen,
  onClose,
  token,
  companyId,
  companyName = 'AK ENTERPRISES',
  moduleKey = 'INVOICES',
  sampleInvoice,
  onSave,
}: DocumentSettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-200">
      {/* Backdrop */}
      <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs" onClick={onClose} />

      {/* Slide-over Drawer (Matching User Screenshot) */}
      <div className="relative w-full max-w-4xl bg-card border-l border-border shadow-2xl flex flex-col h-full z-10 animate-in slide-in-from-right duration-300 overflow-hidden">
        <DocumentLayoutSettingsContent
          moduleKey={moduleKey}
          companyName={companyName}
          token={token}
          companyId={companyId}
          sampleInvoice={sampleInvoice}
          onSave={onSave}
          onClose={onClose}
          isEmbedded={false}
        />
      </div>
    </div>
  );
}
