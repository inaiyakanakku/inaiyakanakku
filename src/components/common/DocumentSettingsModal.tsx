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
      watermarkText: 'swipe',
      showWatermark: true,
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
        checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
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

// Upload Placeholder Card (Header/Footer/Banner)
function ImageUploadCard({
  label,
  description,
  buttonLabel = '+ Upload',
  icon: Icon = Info,
}: {
  label: string;
  description: string;
  buttonLabel?: string;
  icon?: any;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <label className="font-semibold text-xs text-slate-800 dark:text-foreground">{label}</label>
        <Icon className="h-3 w-3 text-slate-400" />
      </div>
      <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-border bg-slate-50/50 dark:bg-muted/30">
        <p className="text-[10px] text-slate-500 max-w-[200px] leading-tight">{description}</p>
        <button
          type="button"
          onClick={() => notifySuccess(`${label} upload selected.`)}
          className="h-12 w-14 rounded-lg border-2 border-dashed border-slate-300 dark:border-border hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 flex flex-col items-center justify-center text-[10px] text-slate-500 hover:text-blue-600 cursor-pointer transition-colors"
        >
          <Upload className="h-3.5 w-3.5 mb-0.5" />
          <span className="font-semibold text-[9px]">Upload</span>
        </button>
      </div>
    </div>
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

  const [activeTab, setActiveTab] = useState<'display' | 'layout' | 'repeat' | 'branding' | 'labels' | 'email'>('layout');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Settings state for active module
  const [settings, setSettings] = useState<ModuleSettingsState>(() =>
    getDefaultSettingsForModule(activeModuleKey, companyName)
  );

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
      // 1. Cache in localStorage
      localStorage.setItem(`module_document_settings_${activeModuleKey}`, JSON.stringify(settings));

      // 2. Synchronize invoice formula globally if editing Invoices
      if (activeModuleKey === 'INVOICES') {
        saveFilenameFormulaSettings(settings.display.filenameFormula, settings.display.dateFormat);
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
            settings: settings,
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
    <div className={`flex flex-col h-full bg-white dark:bg-card ${isEmbedded ? 'rounded-xl border border-slate-200 dark:border-border overflow-hidden' : ''}`}>
      {/* Top Header Bar (Matching Screenshot) */}
      <div className="px-6 py-3 border-b border-slate-200 dark:border-border flex items-center justify-between bg-white dark:bg-card">
        <div className="flex items-center gap-3">
          {!isEmbedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-muted cursor-pointer transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-foreground">Document settings</h2>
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
              className="h-8 px-2.5 pr-8 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-muted border border-slate-200 dark:border-border text-slate-800 dark:text-foreground cursor-pointer focus:outline-hidden"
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

      {/* Sub-bar: Customisation (Matches Screenshot) */}
      <div className="px-6 py-2 bg-slate-50/80 dark:bg-muted/30 border-b border-slate-200/80 dark:border-border">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Customisation</span>
      </div>

      {/* Tab Navigation Bar (Display | Layout & Fonts | Repeat | Branding | Customise Labels | Email, TXT&WhatsApp templates) */}
      <div className="px-6 border-b border-slate-200 dark:border-border bg-white dark:bg-card flex items-center justify-between overflow-x-auto gap-4">
        <div className="flex items-center gap-1 sm:gap-2">
          {[
            { id: 'display', label: 'Display' },
            { id: 'layout', label: 'Layout & Fonts' },
            { id: 'repeat', label: 'Repeat' },
            { id: 'branding', label: 'Branding' },
            { id: 'labels', label: 'Customise Labels' },
            { id: 'email', label: 'Email, TXT&WhatsApp templates' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3 px-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400 font-bold'
                    : 'border-transparent text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative shrink-0 hidden sm:block">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-2 text-slate-400" />
          <input
            type="text"
            placeholder="Search settings..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-7 pl-8 pr-3 text-xs rounded-md border border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 w-36 focus:w-48 transition-all focus:outline-hidden"
          />
        </div>
      </div>

      {/* Drawer Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-8 text-xs text-slate-800 dark:text-foreground bg-white dark:bg-card">
        {/* TAB 1: LAYOUT & FONTS (Matches User Uploaded Screenshot Exactly) */}
        {activeTab === 'layout' && (
          <div className="space-y-7 animate-in fade-in duration-150">
            {/* 1. PDF font size */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <label className="font-bold text-xs text-slate-900 dark:text-foreground">PDF font size</label>
                <span className="text-[11px] text-slate-400">All PDFs.</span>
              </div>
              <div className="flex items-center gap-6 pt-1">
                {[
                  { id: 'small', label: 'Small' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'large', label: 'Large' },
                ].map((size) => (
                  <label key={size.id} className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="pdfFontSize"
                      value={size.id}
                      checked={settings.pdfFontSize === size.id}
                      onChange={() => setSettings((prev) => ({ ...prev, pdfFontSize: size.id as any }))}
                      className="text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                    />
                    <span className="font-medium text-xs">{size.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 2. Page Setup */}
            <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Page Setup</h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* PDF Orientation */}
                <div className="space-y-1">
                  <label className="font-semibold text-xs text-slate-800 dark:text-foreground">PDF Orientation</label>
                  <p className="text-[11px] text-slate-400">All PDF templates except Landscape (CH4)</p>
                  <div className="pt-1">
                    <select
                      value={settings.pdfOrientation}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, pdfOrientation: e.target.value as any }))
                      }
                      className="w-full h-8 px-3 rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card text-xs font-medium cursor-pointer"
                    >
                      <option value="default">PDF default</option>
                      <option value="portrait">PDF A4 (Portrait)</option>
                      <option value="landscape">Landscape A4</option>
                    </select>
                  </div>
                </div>

                {/* Repeat Header */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-xs text-slate-800 dark:text-foreground">Repeat Header</label>
                    <ToggleSwitch
                      checked={settings.repeatHeader}
                      onChange={(v) => setSettings((prev) => ({ ...prev, repeatHeader: v }))}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">Repeat the PDF Header on every page.</p>
                </div>
              </div>
            </div>

            {/* 3. Table Content */}
            <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Table Content</h4>

              <div className="space-y-3">
                {/* Enable Item Headers */}
                <div className="flex items-center justify-between py-1">
                  <div>
                    <div className="font-semibold text-xs flex items-center gap-1.5">
                      <span>Enable Item Headers</span>
                      <AlertTriangle className="h-3 w-3 text-amber-500" />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Item list titles showed like groups on PDFs. Turn on to put it on separate column.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={settings.enableItemHeaders}
                    onChange={(v) => setSettings((prev) => ({ ...prev, enableItemHeaders: v }))}
                  />
                </div>

                {/* Show %/Page */}
                <div className="flex items-center justify-between py-1 border-t border-slate-100 dark:border-border/60">
                  <div>
                    <div className="font-semibold text-xs">Show %/page</div>
                    <p className="text-[11px] text-slate-400">
                      Vintage, Evergreen, Compact, or Ragdoll PDFs only.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={settings.showPercentagePerPage}
                    onChange={(v) => setSettings((prev) => ({ ...prev, showPercentagePerPage: v }))}
                  />
                </div>

                {/* Show Striped Rows */}
                <div className="flex items-center justify-between py-1 border-t border-slate-100 dark:border-border/60">
                  <div>
                    <div className="font-semibold text-xs">Show Striped Rows</div>
                    <p className="text-[11px] text-slate-400">Stripe rows in the PDF table.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.showStripedRows}
                    onChange={(v) => setSettings((prev) => ({ ...prev, showStripedRows: v }))}
                  />
                </div>
              </div>
            </div>

            {/* 4. Margins */}
            <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Margins</h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Margin Top */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-xs">* PDF margin top</label>
                    <input
                      type="number"
                      value={settings.margins.top}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          margins: { ...prev.margins, top: Number(e.target.value) || 0 },
                        }))
                      }
                      className="w-20 h-7 text-right px-2 rounded border border-slate-200 dark:border-border font-mono text-xs"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">Top space on the PDF. T16 allow 20, max 250.</p>
                </div>

                {/* Margin Bottom */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-xs">* PDF margin bottom</label>
                    <input
                      type="number"
                      value={settings.margins.bottom}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          margins: { ...prev.margins, bottom: Number(e.target.value) || 0 },
                        }))
                      }
                      className="w-20 h-7 text-right px-2 rounded border border-slate-200 dark:border-border font-mono text-xs"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">Bottom space on the PDF. T16 allow 170 max 250.</p>
                </div>

                {/* Margin Left */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-xs">* PDF margin left</label>
                    <input
                      type="number"
                      value={settings.margins.left}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          margins: { ...prev.margins, left: Number(e.target.value) || 0 },
                        }))
                      }
                      className="w-20 h-7 text-right px-2 rounded border border-slate-200 dark:border-border font-mono text-xs"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">Left PDF margin. 15 to 40; default 24.</p>
                </div>

                {/* Margin Right */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-xs">* PDF margin right</label>
                    <input
                      type="number"
                      value={settings.margins.right}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          margins: { ...prev.margins, right: Number(e.target.value) || 0 },
                        }))
                      }
                      className="w-20 h-7 text-right px-2 rounded border border-slate-200 dark:border-border font-mono text-xs"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400">Right PDF margin. 15 to 40; default 24.</p>
                </div>
              </div>
            </div>

            {/* 5. Export */}
            <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Export</h4>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-xs">Show conversation on PDF</div>
                    <p className="text-[11px] text-slate-400">Show conversation text on export PDFs.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.export.showConversionRate}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, export: { ...prev.export, showConversionRate: v } }))
                    }
                  />
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 dark:border-border/60 pt-2">
                  <div>
                    <div className="font-semibold text-xs">Show in Print</div>
                    <p className="text-[11px] text-slate-400">Also show INR on export PDFs.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.export.showInPrint}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, export: { ...prev.export, showInPrint: v } }))
                    }
                  />
                </div>
              </div>
            </div>

            {/* 6. Branding & Watermark */}
            <div className="space-y-4 pt-2 border-t border-slate-200/80 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Branding</h4>

              {/* Color & Watermark */}
              <div className="space-y-3">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Color &amp; Watermark</div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* PDF Accent Color */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-xs">PDF accent color (default #2196F3)</label>
                    <p className="text-[10px] text-slate-400">Also used for PDF accent on templates that support tinting.</p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="color"
                        value={settings.branding.accentColor}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, accentColor: e.target.value },
                          }))
                        }
                        className="h-8 w-12 rounded cursor-pointer border border-slate-300 dark:border-border p-0"
                      />
                      <Input
                        value={settings.branding.accentColor}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, accentColor: e.target.value },
                          }))
                        }
                        className="h-8 font-mono text-xs w-28 uppercase"
                      />
                      <div className="flex gap-1">
                        {['#2196F3', '#4F46E5', '#16A34A', '#E11D48', '#0F172A'].map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, accentColor: col },
                              }))
                            }
                            style={{ backgroundColor: col }}
                            className="h-5 w-5 rounded-full border border-white shadow-xs cursor-pointer"
                            title={col}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Watermark */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-xs">Watermark</label>
                    <p className="text-[10px] text-slate-400">PNG or JPEG, 150*150 square. Transparency is handled for you.</p>
                    <div className="flex items-center gap-3 pt-1">
                      <div className="h-16 w-28 rounded-lg border border-slate-200 dark:border-border bg-slate-50 dark:bg-muted flex items-center justify-center relative overflow-hidden">
                        <span
                          style={{ transform: 'rotate(-25deg)' }}
                          className="text-xs font-black text-slate-300 dark:text-slate-600 tracking-widest font-mono select-none"
                        >
                          {settings.branding.watermarkText || 'SWIPE'}
                        </span>
                      </div>
                      <div className="space-y-1 flex-1">
                        <Input
                          placeholder="Watermark text..."
                          value={settings.branding.watermarkText}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              branding: { ...prev.branding, watermarkText: e.target.value },
                            }))
                          }
                          className="h-7 text-xs"
                        />
                        <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer text-slate-600 dark:text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={settings.branding.showWatermark}
                            onChange={(e) =>
                              setSettings((prev) => ({
                                ...prev,
                                branding: { ...prev.branding, showWatermark: e.target.checked },
                              }))
                            }
                            className="rounded text-blue-600 h-3.5 w-3.5"
                          />
                          <span>Enable Watermark</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer Text */}
              <div className="space-y-3 pt-2">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Footer Text</div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* PDF Footer */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <label className="font-semibold text-xs">PDF Footer</label>
                      <AlertTriangle className="h-3 w-3 text-amber-500" />
                    </div>
                    <Textarea
                      value={settings.branding.pdfFooter}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, pdfFooter: e.target.value },
                        }))
                      }
                      rows={2}
                      className="text-xs resize-none"
                      maxLength={150}
                    />
                    <p className="text-[10px] text-slate-400 text-right">
                      {settings.branding.pdfFooter.length}/150 characters on PDFs.
                    </p>
                  </div>

                  {/* Thermal Print Footer */}
                  <div className="space-y-1">
                    <label className="font-semibold text-xs">Thermal Print Footer</label>
                    <Textarea
                      value={settings.branding.thermalFooter}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, thermalFooter: e.target.value },
                        }))
                      }
                      rows={2}
                      className="text-xs resize-none"
                      maxLength={250}
                    />
                    <p className="text-[10px] text-slate-400 text-right">
                      {settings.branding.thermalFooter.length}/250 characters on PDFs.
                    </p>
                  </div>
                </div>
              </div>

              {/* Header & Footer Images */}
              <div className="space-y-3 pt-2">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Header &amp; Footer Images</div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ImageUploadCard
                    label="Header ID"
                    description="PNG or JPEG, 1000*125 auto only. First PDF page only."
                    icon={Info}
                  />
                  <ImageUploadCard
                    label="Footer ID"
                    description="PNG or JPEG, 1000*125 auto only."
                    icon={Info}
                  />
                </div>
              </div>

              {/* Banner Images */}
              <div className="space-y-3 pt-2">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Banner Images</div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ImageUploadCard
                    label="Banner Image - Top"
                    description="PNG or JPEG, 1000*125. Above first hero on PDFs."
                    icon={Info}
                  />
                  <ImageUploadCard
                    label="Banner Image - Bottom"
                    description="PNG or JPEG, 1000*125. Below first hero on PDFs."
                    icon={Info}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DISPLAY */}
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
              <p className="text-[10px] text-slate-400">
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
                          : 'border-slate-200 dark:border-border hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-card'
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
                className="font-mono text-xs h-9 bg-white dark:bg-card"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-muted hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-blue-600 font-bold">{v.token}</span>
                    <span className="text-muted-foreground">({v.label})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Separators */}
            <div className="flex items-center gap-2 pt-1 border-t border-slate-200 dark:border-border">
              <span className="text-[11px] font-semibold text-muted-foreground">Add Separator:</span>
              <button
                type="button"
                onClick={() => handleAddSeparator('_')}
                className="h-6 px-2 rounded bg-slate-100 dark:bg-muted font-mono font-bold hover:bg-slate-200"
              >
                _ Underscore
              </button>
              <button
                type="button"
                onClick={() => handleAddSeparator('-')}
                className="h-6 px-2 rounded bg-slate-100 dark:bg-muted font-mono font-bold hover:bg-slate-200"
              >
                - Hyphen
              </button>
            </div>

            {/* Date Format */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-border">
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
                        : 'border-slate-200 dark:border-border'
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

            {/* Document Numbering */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-border">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5 text-blue-600" />
                <span>Document Sequence &amp; Numbering</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[11px] text-muted-foreground">Prefix</span>
                  <Input
                    value={settings.display.documentPrefix}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        display: { ...prev.display, documentPrefix: e.target.value },
                      }))
                    }
                    className="h-8 font-mono text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">Suffix</span>
                  <Input
                    value={settings.display.documentSuffix}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        display: { ...prev.display, documentSuffix: e.target.value },
                      }))
                    }
                    placeholder="e.g. /26-27"
                    className="h-8 font-mono text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">Next Sequence #</span>
                  <Input
                    value={settings.display.nextNumber}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        display: { ...prev.display, nextNumber: e.target.value },
                      }))
                    }
                    className="h-8 font-mono text-xs mt-1"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: REPEAT & PRINT */}
        {(activeTab === 'repeat' || (activeTab as any) === 'print') && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Repeat Header */}
            <div className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-border bg-slate-50/50 dark:bg-muted/20">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Repeat PDF Header</h4>
                  <p className="text-[11px] text-slate-500">
                    Automatically duplicate company title, tax info, and customer billing address on every subsequent page.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.repeatHeader}
                  onChange={(v) => setSettings((prev) => ({ ...prev, repeatHeader: v }))}
                />
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Default Paper Format</h4>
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
                        : 'border-slate-200 dark:border-border hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-bold text-xs">{fmt.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{fmt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Thermal POS Peripherals</h4>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-xs">Auto-cut paper</div>
                    <p className="text-[11px] text-slate-400">Trigger printer guillotine cut command after receipt print.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.print.autoCut}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, print: { ...prev.print, autoCut: v } }))
                    }
                  />
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 dark:border-border/60 pt-2">
                  <div>
                    <div className="font-semibold text-xs">Open cash drawer on print</div>
                    <p className="text-[11px] text-slate-400">Send RJ11/RJ12 drawer kick pulse to cash register drawer.</p>
                  </div>
                  <ToggleSwitch
                    checked={settings.print.openCashDrawer}
                    onChange={(v) =>
                      setSettings((prev) => ({ ...prev, print: { ...prev.print, openCashDrawer: v } }))
                    }
                  />
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 dark:border-border/60 pt-2">
                  <div>
                    <div className="font-semibold text-xs">Print Duplicate Copy</div>
                    <p className="text-[11px] text-slate-400">Print an extra copy labeled 'Merchant Duplicate' automatically.</p>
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

        {/* TAB 4: BRANDING */}
        {activeTab === 'branding' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="space-y-3">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Authorized Signature &amp; Stamp</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-border space-y-2">
                  <span className="font-semibold text-xs">Digital Signature</span>
                  <p className="text-[11px] text-slate-400">Will be printed at the bottom right signature section.</p>
                  <div className="h-20 border-2 border-dashed border-slate-200 rounded-lg flex items-center justify-center text-slate-400 gap-1.5 cursor-pointer hover:bg-slate-50">
                    <Upload className="h-4 w-4" />
                    <span>Upload Signature Image</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-border space-y-2">
                  <span className="font-semibold text-xs">Rubber Stamp / Seal</span>
                  <p className="text-[11px] text-slate-400">Semi-transparent overlay placed over the signature line.</p>
                  <div className="h-20 border-2 border-dashed border-slate-200 rounded-lg flex items-center justify-center text-slate-400 gap-1.5 cursor-pointer hover:bg-slate-50">
                    <Upload className="h-4 w-4" />
                    <span>Upload Stamp PNG</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CUSTOMISE LABELS */}
        {activeTab === 'labels' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="space-y-3">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Customise Header &amp; Table Labels</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-[11px] text-muted-foreground font-semibold">Document Header Title</span>
                  <Input
                    value={settings.labels.documentTitle}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        labels: { ...prev.labels, documentTitle: e.target.value },
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-semibold">Item Column Name</span>
                  <Input
                    value={settings.labels.itemHeader}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        labels: { ...prev.labels, itemHeader: e.target.value },
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-semibold">HSN / SAC Code Header</span>
                  <Input
                    value={settings.labels.hsnHeader}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        labels: { ...prev.labels, hsnHeader: e.target.value },
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-semibold">Rate Column Name</span>
                  <Input
                    value={settings.labels.rateHeader}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        labels: { ...prev.labels, rateHeader: e.target.value },
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-semibold">Quantity Column Name</span>
                  <Input
                    value={settings.labels.qtyHeader}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        labels: { ...prev.labels, qtyHeader: e.target.value },
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-semibold">Amount Column Name</span>
                  <Input
                    value={settings.labels.amountHeader}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        labels: { ...prev.labels, amountHeader: e.target.value },
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-border">
              <span className="text-xs font-bold text-foreground">Terms &amp; Conditions Default Text</span>
              <Textarea
                value={settings.labels.termsConditions}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    labels: { ...prev.labels, termsConditions: e.target.value },
                  }))
                }
                rows={3}
                className="text-xs"
              />
            </div>
          </div>
        )}

        {/* TAB 6: EMAIL, TXT & WHATSAPP TEMPLATES */}
        {activeTab === 'email' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="space-y-3">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">Email Sharing Template</h4>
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

            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-border">
              <h4 className="font-bold text-xs text-slate-900 dark:text-foreground">WhatsApp Instant Message</h4>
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
          </div>
        )}
      </div>

      {/* Drawer Footer (Action First, Cancel / Reset Second) */}
      <div className="p-4 border-t border-slate-200 dark:border-border flex items-center justify-between bg-slate-50/80 dark:bg-muted/40">
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetDefaults}
            className="h-8 px-3 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-foreground gap-1"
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
              className="h-8 px-4 text-xs font-semibold bg-white dark:bg-card border-slate-200 dark:border-border text-slate-700 dark:text-foreground cursor-pointer"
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
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />

      {/* Slide-over Drawer (Matching User Screenshot) */}
      <div className="relative w-full max-w-4xl bg-white dark:bg-card border-l border-slate-200 dark:border-border shadow-2xl flex flex-col h-full z-10 animate-in slide-in-from-right duration-300 overflow-hidden">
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
