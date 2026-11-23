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
      watermarkPosition: 'center',
      watermarkFontSize: 110,
      watermarkFontFamily: 'monospace',
      watermarkFontWeight: '900',
      watermarkLetterSpacing: '10px',
      watermarkLayer: 'in-front',
      watermarkImageWidth: 280,
      watermarkImageHeight: 'auto',
      watermarkObjectFit: 'contain',
      watermarkWidth: 'auto',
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
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
        checked ? 'bg-blue-600' : 'bg-muted-foreground/30'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
          checked ? 'translate-x-4' : 'translate-x-0'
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

  const [activeTab, setActiveTab] = useState<'display' | 'print' | 'email'>('display');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Settings state for active module
  const [settings, setSettings] = useState<ModuleSettingsState>(() =>
    getDefaultSettingsForModule(activeModuleKey, companyName)
  );

  useEffect(() => {
    if (searchQuery.toLowerCase().includes('watermark')) {
      setActiveTab('display');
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
      const stored = localStorage.getItem(`module_document_settings_${modId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        setSettings({ ...defaults, ...parsed });
      } else {
        setSettings(defaults);
      }

      // If token and companyId are available, fetch persisted settings from backend
      if (token && companyId) {
        const res = await fetch(`/api/v1/layouts?entityType=${modId}&layoutType=DOCUMENT_SETTINGS`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json();
          if (json.data?.settings && Object.keys(json.data.settings).length > 0) {
            setSettings((prev) => ({ ...prev, ...json.data.settings }));
          }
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
      const sanitizedSettings = {
        ...settings,
        margins: {
          top: Number(settings.margins.top) || 0,
          bottom: Number(settings.margins.bottom) || 0,
          left: Number(settings.margins.left) || 0,
          right: Number(settings.margins.right) || 0,
        },
      };

      // 1. Cache in localStorage
      localStorage.setItem(`module_document_settings_${activeModuleKey}`, JSON.stringify(sanitizedSettings));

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
        onSave(settings);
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
            { id: 'display', label: 'File Naming & Watermark', icon: Tag },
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
                className={`py-3 px-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isActive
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
                      className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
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
                    className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer ${
                      settings.display.dateFormat === opt.key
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
              <div className="p-3.5 rounded-xl border border-border bg-muted/30 text-xs text-muted-foreground space-y-1.5">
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
                <p className="text-[11px] leading-relaxed">
                  Sequential counters, financial-year rollover rules, prefixes, and suffixes are centrally synchronized under <strong>Settings &rarr; Document Sequences</strong> to prevent accidental number duplicates across multiple registers.
                </p>
              </div>
            </div>

            {/* Document Watermark Section */}
            <div className="space-y-4 pt-4 border-t border-border" id="section-watermark">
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
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          settings.branding.watermarkType !== 'image'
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
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          settings.branding.watermarkType === 'image'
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
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold font-mono border bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-2xs ${
                                settings.branding.watermarkText?.toUpperCase() === preset.label
                                  ? 'ring-2 ring-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 border-indigo-400'
                                  : preset.color
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Font Family & Font Size */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-foreground">Font Style</label>
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              { id: 'monospace', label: 'Mono' },
                              { id: 'sans-serif', label: 'Sans' },
                              { id: 'serif', label: 'Serif' },
                              { id: 'Impact, sans-serif', label: 'Display' },
                            ].map((f) => {
                              const cur = settings.branding.watermarkFontFamily || 'monospace';
                              const isSel = cur === f.id;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() =>
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: { ...prev.branding, watermarkFontFamily: f.id },
                                    }))
                                  }
                                  className={`py-1 text-[10.5px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                    isSel
                                      ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                      : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                  }`}
                                >
                                  {f.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-foreground">Font Size</label>
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              { size: 54, label: 'Small' },
                              { size: 80, label: 'Medium' },
                              { size: 110, label: 'Large' },
                              { size: 140, label: 'Huge' },
                            ].map((sz) => {
                              const cur = settings.branding.watermarkFontSize ?? 110;
                              const isSel = cur === sz.size;
                              return (
                                <button
                                  key={sz.size}
                                  type="button"
                                  onClick={() =>
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: { ...prev.branding, watermarkFontSize: sz.size },
                                    }))
                                  }
                                  className={`py-1 text-[10.5px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                    isSel
                                      ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                      : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                  }`}
                                >
                                  {sz.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Text Container Box Dimensions (Width & Height) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-foreground">Watermark Width</label>
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {typeof settings.branding.watermarkWidth === 'number' ? `${settings.branding.watermarkWidth}px` : (settings.branding.watermarkWidth || 'Auto')}
                            </span>
                          </div>
                          <Input
                            value={settings.branding.watermarkWidth === 'auto' ? '' : (settings.branding.watermarkWidth ?? '')}
                            onChange={(e) => {
                              const val = e.target.value;
                              const num = parseFloat(val);
                              setSettings((prev) => ({
                                ...prev,
                                branding: {
                                  ...prev.branding,
                                  watermarkWidth: val === '' ? 'auto' : (isNaN(num) || val.endsWith('%') ? val : num),
                                },
                              }));
                            }}
                            placeholder="Auto (Single-line)"
                            className="h-7 text-xs font-mono bg-white dark:bg-slate-900"
                          />
                          <div className="grid grid-cols-5 gap-1">
                            {[
                              { width: 'auto', label: 'Auto' },
                              { width: 340, label: '340px' },
                              { width: 520, label: '520px' },
                              { width: 700, label: '700px' },
                              { width: '100%', label: '100%' },
                            ].map((w) => {
                              const cur = settings.branding.watermarkWidth ?? 'auto';
                              const isSel = String(cur) === String(w.width);
                              return (
                                <button
                                  key={String(w.width)}
                                  type="button"
                                  onClick={() =>
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: { ...prev.branding, watermarkWidth: w.width },
                                    }))
                                  }
                                  className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                    isSel
                                      ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                      : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                  }`}
                                >
                                  {w.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-foreground">Watermark Height</label>
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {typeof settings.branding.watermarkHeight === 'number' ? `${settings.branding.watermarkHeight}px` : (settings.branding.watermarkHeight || 'Auto')}
                            </span>
                          </div>
                          <Input
                            value={settings.branding.watermarkHeight === 'auto' ? '' : (settings.branding.watermarkHeight ?? '')}
                            onChange={(e) => {
                              const val = e.target.value;
                              const num = parseFloat(val);
                              setSettings((prev) => ({
                                ...prev,
                                branding: {
                                  ...prev.branding,
                                  watermarkHeight: val === '' ? 'auto' : (isNaN(num) || val.endsWith('%') ? val : num),
                                },
                              }));
                            }}
                            placeholder="Auto"
                            className="h-7 text-xs font-mono bg-white dark:bg-slate-900"
                          />
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              { height: 'auto', label: 'Auto' },
                              { height: 160, label: '160px' },
                              { height: 280, label: '280px' },
                              { height: 400, label: '400px' },
                            ].map((h) => {
                              const cur = settings.branding.watermarkHeight ?? 'auto';
                              const isSel = String(cur) === String(h.height);
                              return (
                                <button
                                  key={String(h.height)}
                                  type="button"
                                  onClick={() =>
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: { ...prev.branding, watermarkHeight: h.height },
                                    }))
                                  }
                                  className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                    isSel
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

                      {/* Color Tone */}
                      <div className="space-y-1.5 pt-1">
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
                                className={`h-7 px-2 rounded-md border text-[10.5px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                  isSel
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

                      {/* Image Width, Height & Fit Settings */}
                      <div className="space-y-3 pt-2 border-t border-indigo-100 dark:border-indigo-900/30">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Image Width */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-semibold text-foreground">Image Width</label>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {typeof settings.branding.watermarkImageWidth === 'number' ? `${settings.branding.watermarkImageWidth}px` : settings.branding.watermarkImageWidth}
                              </span>
                            </div>
                            <Input
                              value={settings.branding.watermarkImageWidth ?? 280}
                              onChange={(e) => {
                                const val = e.target.value;
                                const num = parseFloat(val);
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: {
                                    ...prev.branding,
                                    watermarkImageWidth: isNaN(num) || val.endsWith('%') ? val : num,
                                  },
                                }));
                              }}
                              placeholder="e.g. 280 or 100%"
                              className="h-7 text-xs font-mono bg-white dark:bg-slate-900"
                            />
                            <div className="grid grid-cols-5 gap-1">
                              {[
                                { width: 140, label: '140px' },
                                { width: 260, label: '260px' },
                                { width: 380, label: '380px' },
                                { width: 520, label: '520px' },
                                { width: '100%', label: 'Full' },
                              ].map((w) => {
                                const cur = settings.branding.watermarkImageWidth ?? 280;
                                const isSel = String(cur) === String(w.width);
                                return (
                                  <button
                                    key={String(w.width)}
                                    type="button"
                                    onClick={() =>
                                      setSettings((prev) => ({
                                        ...prev,
                                        branding: { ...prev.branding, watermarkImageWidth: w.width },
                                      }))
                                    }
                                    className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                      isSel
                                        ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                        : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                    }`}
                                  >
                                    {w.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Image Height */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-semibold text-foreground">Image Height</label>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {typeof settings.branding.watermarkImageHeight === 'number' ? `${settings.branding.watermarkImageHeight}px` : settings.branding.watermarkImageHeight}
                              </span>
                            </div>
                            <Input
                              value={settings.branding.watermarkImageHeight === 'auto' ? '' : (settings.branding.watermarkImageHeight ?? '')}
                              onChange={(e) => {
                                const val = e.target.value;
                                const num = parseFloat(val);
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: {
                                    ...prev.branding,
                                    watermarkImageHeight: val === '' ? 'auto' : (isNaN(num) || val.endsWith('%') ? val : num),
                                  },
                                }));
                              }}
                              placeholder="Auto (Aspect Ratio)"
                              className="h-7 text-xs font-mono bg-white dark:bg-slate-900"
                            />
                            <div className="grid grid-cols-5 gap-1">
                              {[
                                { height: 'auto', label: 'Auto' },
                                { height: 140, label: '140px' },
                                { height: 260, label: '260px' },
                                { height: 380, label: '380px' },
                                { height: '100%', label: 'Full' },
                              ].map((h) => {
                                const cur = settings.branding.watermarkImageHeight ?? 'auto';
                                const isSel = String(cur) === String(h.height);
                                return (
                                  <button
                                    key={String(h.height)}
                                    type="button"
                                    onClick={() =>
                                      setSettings((prev) => ({
                                        ...prev,
                                        branding: { ...prev.branding, watermarkImageHeight: h.height },
                                      }))
                                    }
                                    className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                      isSel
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

                        {/* Fit Mode & Grayscale Checkbox */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-semibold text-foreground">Image Fit Mode</label>
                            <div className="grid grid-cols-4 gap-1">
                              {[
                                { id: 'contain', label: 'Contain' },
                                { id: 'cover', label: 'Cover' },
                                { id: 'fill', label: 'Stretch' },
                                { id: 'scale-down', label: 'Scale' },
                              ].map((fit) => (
                                <button
                                  key={fit.id}
                                  type="button"
                                  onClick={() =>
                                    setSettings((prev) => ({
                                      ...prev,
                                      branding: { ...prev.branding, watermarkObjectFit: fit.id as any },
                                    }))
                                  }
                                  className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                    (settings.branding.watermarkObjectFit || 'contain') === fit.id
                                      ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                      : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                                  }`}
                                >
                                  {fit.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5 flex flex-col justify-end pb-1">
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
                      </div>
                    </div>
                  )}

                  {/* Common Styling: Density / Opacity (0-100) & Rotation */}
                  <div className="space-y-3 pt-3 border-t border-indigo-100 dark:border-indigo-900/30">
                    {/* Opacity Slider & Presets (0-100) */}
                    <div className="space-y-1.5 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/20 dark:bg-indigo-950/20">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="text-[11px] font-semibold text-foreground">Density / Opacity (0% - 100%)</label>
                          <p className="text-[10px] text-muted-foreground">Watermark transparency from completely invisible (0%) to fully opaque (100%).</p>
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
                      <div className="grid grid-cols-6 gap-1 pt-1">
                        {[
                          { val: 0, label: '0% None' },
                          { val: 15, label: '15% Faint' },
                          { val: 25, label: '25% Soft' },
                          { val: 50, label: '50% Medium' },
                          { val: 75, label: '75% Bold' },
                          { val: 100, label: '100% Solid' },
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
                              className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                isSel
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

                    {/* Rotation Selector */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-foreground">Rotation Angle</label>
                        <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                          {settings.branding.watermarkRotation ?? -35}°
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          { val: -45, label: '-45°' },
                          { val: -35, label: '-35°' },
                          { val: 0, label: '0°' },
                          { val: 45, label: '45°' },
                          { val: 90, label: '90°' },
                        ].map((rot) => {
                          const currentRot = settings.branding.watermarkRotation ?? -35;
                          const isSel = currentRot === rot.val;
                          return (
                            <button
                              key={rot.val}
                              type="button"
                              onClick={() =>
                                setSettings((prev) => ({
                                  ...prev,
                                  branding: { ...prev.branding, watermarkRotation: rot.val },
                                }))
                              }
                              className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                              }`}
                            >
                              {rot.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Placement & Layer Depth */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-indigo-100 dark:border-indigo-900/30">
                    {/* Placement Positions */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-foreground">Placement on Page</label>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { pos: 'top-left', label: 'Top Left' },
                          { pos: 'top-center', label: 'Top Center' },
                          { pos: 'top-right', label: 'Top Right' },
                          { pos: 'center-left', label: 'Mid Left' },
                          { pos: 'center', label: 'Center' },
                          { pos: 'center-right', label: 'Mid Right' },
                          { pos: 'bottom-left', label: 'Btm Left' },
                          { pos: 'bottom-center', label: 'Btm Center' },
                          { pos: 'bottom-right', label: 'Btm Right' },
                        ].map((p) => {
                          const curPos = settings.branding.watermarkPosition || 'center';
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
                              className={`py-1 text-[10px] font-medium rounded-md border text-center transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, watermarkPosition: 'tiled' },
                          }))
                        }
                        className={`w-full py-1 text-[10.5px] font-medium rounded-md border text-center transition-colors cursor-pointer mt-1 ${
                          settings.branding.watermarkPosition === 'tiled'
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-white dark:bg-slate-800 border-border text-foreground hover:bg-slate-100'
                        }`}
                      >
                        ✦ Tiled Repeating Pattern Across Entire Sheet
                      </button>
                    </div>

                    {/* Layer Depth */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-foreground">Layer Order</label>
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((prev) => ({
                              ...prev,
                              branding: { ...prev.branding, watermarkLayer: 'behind' },
                            }))
                          }
                          className={`w-full p-2 text-left rounded-lg border text-xs transition-all cursor-pointer ${
                            settings.branding.watermarkLayer === 'behind'
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-bold ring-1 ring-indigo-600'
                              : 'border-border bg-white dark:bg-slate-800 text-muted-foreground hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold text-[11px]">Behind Document Content</div>
                          <div className="text-[10px] text-muted-foreground">Watermark sits below tables and text</div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((prev) => ({
                              ...prev,
                              branding: { ...prev.branding, watermarkLayer: 'in-front' },
                            }))
                          }
                          className={`w-full p-2 text-left rounded-lg border text-xs transition-all cursor-pointer ${
                            settings.branding.watermarkLayer !== 'behind'
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-bold ring-1 ring-indigo-600'
                              : 'border-border bg-white dark:bg-slate-800 text-muted-foreground hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold text-[11px]">Overlay Stamp (In Front)</div>
                          <div className="text-[10px] text-muted-foreground">Watermark floats above with transparency</div>
                        </button>
                      </div>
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
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      settings.print.pageSize === fmt.id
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
