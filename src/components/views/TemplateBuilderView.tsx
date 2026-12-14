import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  Plus,
  RefreshCw,
  Eye,
  Download,
  Copy,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Code,
  Printer,
  X,
  Search,
  Star,
  ArrowLeft,
  Pencil,
  FileSpreadsheet,
  Mail,
  Boxes,
  Lock,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { RichDocumentEditorHandle } from './RichDocumentEditor';
import { ChunkLoadFallback } from '@/components/common/ChunkLoadFallback';

const RichDocumentEditor = React.lazy(() =>
  import('./RichDocumentEditor').then((m) => ({ default: m.RichDocumentEditor }))
);
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { sanitizeDocumentHtml } from '@/lib/clientPdfDownload';
import {
  TEMPLATE_GALLERY_PRESETS,
  type GalleryTemplatePreset,
} from '@/lib/templateGalleryPresets';
import {
  SWIPE_GRID_TEMPLATE_HTML,
  SWIPE_GRID_TEMPLATE_CSS,
  SWIPE_GRID_SAMPLE_DATA,
} from '@/lib/defaultInvoiceTemplate';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

export interface DocumentTemplate {
  id: string;
  org_record_id?: string;
  public_id?: string;
  name: string;
  description?: string;
  module_api_name: string;
  document_purpose: string;
  output_format: string;
  page_size: string;
  orientation: string;
  is_active: boolean;
  is_default: boolean;
  version: number;
  content_html?: string;
  content_css?: string;
  header_html?: string;
  footer_html?: string;
  sample_data?: any;
  created_at: string;
  updated_at: string;
  creator_name?: string;
  last_modified_by?: string;
  versions?: Array<{
    id: string;
    version_number: number;
    change_summary: string;
    created_at: string;
  }>;
}

export interface MergeFieldToken {
  token: string;
  label: string;
  example: string;
}

export interface MergeFieldGroup {
  name: string;
  category?: 'GIVEN_MODULE' | 'RELATED_MODULE' | 'GLOBAL';
  category_label?: string;
  description?: string;
  tokens: MergeFieldToken[];
}

const GALLERY_SAMPLE_DATA: Record<string, string> = {
  '${Invoices.Invoice Number}': 'INV-2026-001',
  '${Invoices.Invoice Date}': '27 Oct 2026',
  '${Invoices.Due Date}': '10 Nov 2026',
  '${Invoices.Contact Name}': 'Backiya Green Lakes',
  '${Invoices.Customer Name}': 'Backiya Green Lakes',
  '${Invoices.Billing Street}': 'No. 42 Main Avenue, Green Lakes',
  '${Invoices.Billing City}': 'Chengalpattu',
  '${Invoices.Billing State}': 'Tamil Nadu',
  '${Invoices.Billing Code}': '603202',
  '${Invoices.GSTIN}': '33AAAAA1234A1Z5',
  '${Invoices.Purchase Order}': 'PO-88921',
  '${Invoices.Place of Supply}': '33 - Tamil Nadu',
  '${Invoices.Status}': 'CONFIRMED',
  '${Invoices.Payment Terms}': 'Net 15 Days',
  '${Invoices.Sub Total}': '12,450.00',
  '${Invoices.Tax}': '622.50',
  '${Invoices.Grand Total}': '13,072.50',
  '${Invoices.Total}': '13,072.50',
  '${Invoices.Taxable Total}': '12,450.00',
  '${Invoices.Discount}': '0.00',
  '${Invoices.Extra Discount}': '0.00',
  '${document.gross_total}': '12,450.00',
  '${document.discount_total}': '0.00',
  '${document.item_discount_total}': '0.00',
  '${document.subtotal}': '12,450.00',
  '${document.taxable_total}': '12,450.00',
  '${document.extra_discount}': '0.00',
  '${document.cgst_total}': '311.25',
  '${document.sgst_total}': '311.25',
  '${document.already_paid}': '0.00',
  '${document.net_amount}': '13,072.50',
  '${Invoiced Items.Product Name}': 'Assorted sweets 250g',
  '${Invoiced Items.List Price}': '225.00',
  '${Invoiced Items.Quantity}': '2',
  '${Invoiced Items.Tax Rate}': '5',
  '${Invoiced Items.Amount}': '450.00',
  '${Organization.Organization Name}': 'AK MILLET SNACKS',
  '${Organization.Tax ID}': '33AAACK8842R1Z8',
  '${Organization.Street}': 'No:2, Mailai Ramamurthy Street',
  '${Organization.City}': 'Sembakkam, Chengalpattu',
  '${Organization.State}': 'TAMIL NADU',
  '${Organization.Phone}': '+91 9841788855',
  '${Organization.Email}': 'akmilletsnacks@gmail.com',
  '${Organization.Contact Person}': 'Karunakaran Srinivasan',
  '${company.payment_qr_url}': '/sample-payment-qr.png',
  '${company.payment_qr_code}': '<img src="/sample-payment-qr.png" alt="Scan to Pay" class="payment-qr-code" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: inline-block; vertical-align: middle;" />',
  '${company.payment_qr}': '<img src="/sample-payment-qr.png" alt="Scan to Pay" class="payment-qr-code" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: inline-block; vertical-align: middle;" />',
  '${document.payment_qr_code}': '<img src="/sample-payment-qr.png" alt="Scan to Pay" class="payment-qr-code" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: inline-block; vertical-align: middle;" />',
  '${document.payment_qr_url}': '/sample-payment-qr.png',
};

function generatePresetPreviewHtml(preset: GalleryTemplatePreset): string {
  if (preset.id === 'blank') {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      overflow: hidden;
      pointer-events: none;
      user-select: none;
    }
  </style>
</head>
<body style="background: #ffffff; min-height: 100vh;"></body>
</html>`;
  }

  let html = preset.html || '';
  html = html.replace(
    /src=["']\$\{(?:company|document)\.(?:payment_qr_url|payment_qr_code|payment_qr|qr_code_url)\}["']/gi,
    'src="/sample-payment-qr.png"'
  );
  html = html.replace(/<img\b[^>]*>/gi, (imgTag) => {
    if (!/(?:payment-qr|payment_qr|Scan to Pay)/i.test(imgTag)) return imgTag;
    if (/\bsrc=["'][^"']*["']/i.test(imgTag)) {
      return imgTag.replace(/\bsrc=(["'])[^"']*\1/i, 'src="/sample-payment-qr.png"');
    }
    return imgTag.replace(/^<img\b/i, '<img src="/sample-payment-qr.png"');
  });
  for (const [token, val] of Object.entries(GALLERY_SAMPLE_DATA)) {
    html = html.replaceAll(token, val);
  }
  // Generic cleanup for any unhandled ${Module.Field} tokens:
  html = html.replace(/\$\{([^}]+)\}/g, (_match, p1) => {
    const parts = p1.split('.');
    return parts[parts.length - 1] || 'Sample';
  });

  const css = preset.css || '';
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    ${css}
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      overflow: hidden;
      pointer-events: none;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }
    * {
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  ${html}
</body>
</html>`;
}

function PresetThumbnail({ preset }: { preset: GalleryTemplatePreset }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.28);

  useEffect(() => {
    if (!containerRef.current) return;
    const updateScale = () => {
      if (containerRef.current) {
        const width = containerRef.current.clientWidth;
        if (width > 0) {
          // Standard A4 width is ~800px; scale accordingly so it fits the thumbnail width
          setScale(Math.min(0.4, Math.max(0.18, width / 800)));
        }
      }
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const previewDoc = useMemo(() => generatePresetPreviewHtml(preset), [preset]);

  return (
    <div
      ref={containerRef}
      className="w-full flex-1 bg-white rounded-lg border border-border/70 overflow-hidden relative shadow-2xs group-hover:border-primary/50 transition-colors min-h-[190px]"
    >
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden bg-white">
        <iframe
          srcDoc={previewDoc}
          className="border-none pointer-events-none select-none origin-top-left absolute top-0 left-0 bg-white"
          style={{
            width: '800px',
            height: '1130px',
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
          }}
          tabIndex={-1}
          title={preset.name}
          loading="lazy"
        />
      </div>
    </div>
  );
}

interface TemplateBuilderViewProps {
  token: string;
  companyId: string;
  permissions: string[];
  mode?: 'manager' | 'gallery' | 'designer';
  onModeChange?: (mode: 'manager' | 'gallery' | 'designer') => void;
  onDirtyChange?: (isDirty: boolean) => void;
  hideInnerBackButton?: boolean;
  initialTemplateId?: string;
  initialCreate?: boolean;
  initialEdit?: boolean;
}

async function parseJsonSafely(res: Response, fallbackErrMsg = 'Request failed'): Promise<any> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    if (
      res.status === 413 ||
      text.toLowerCase().includes('entity too large') ||
      text.toLowerCase().includes('payload too large')
    ) {
      throw new Error('Template payload too large (HTTP 413). Embedded images were automatically optimized; please try saving again.');
    }
    const isHtml = text.trim().startsWith('<') || text.toLowerCase().includes('<!doctype');
    throw new Error(!isHtml && text && text.length < 150 ? text.trim() : `${fallbackErrMsg} (HTTP ${res.status})`);
  }
}

export function TemplateBuilderView({
  token,
  companyId,
  permissions,
  mode,
  onModeChange,
  onDirtyChange,
  hideInnerBackButton,
  initialTemplateId,
  initialCreate,
  initialEdit,
}: TemplateBuilderViewProps) {
  useUserDateTimePreferences();
  const shouldHideBack = hideInnerBackButton ?? (onModeChange !== undefined);

  // Main tabs: Document Templates, Email Templates, Inventory Templates
  const [activeTab, setActiveTab] = useState<'templates' | 'email_templates' | 'inventory_templates'>('templates');

  // Studio Flow Modes: Manager (hub table) -> Gallery (presets for selected module) -> Designer (canvas)
  const [templateViewMode, setTemplateViewMode] = useState<'manager' | 'gallery' | 'designer'>(mode || 'manager');

  const handleExitDesigner = async (force?: boolean | React.MouseEvent) => {
    const isForced = force === true;
    if (!isForced && isEditorDirty) {
      const confirmLeave = await appConfirm({ title: 'Unsaved Changes', message: 'You have unsaved changes. Are you sure you want to leave without saving?', confirmLabel: 'Leave', cancelLabel: 'Stay' });
      if (!confirmLeave) return;
    }
    setTemplateViewMode('manager');
    setSelectedTemplate(null);
    setInitialEditorSnapshot('');
    onDirtyChange?.(false);
    hasHandledCreateModalRef.current = false;
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
      const listHash = isSettings ? '#/settings/templates' : '#/templates';
      window.history.replaceState({ tab: 'templates' }, '', listHash);
    }
  };

  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;
  const prevModeRef = useRef(mode);

  useEffect(() => {
    if (mode !== prevModeRef.current) {
      prevModeRef.current = mode;
      if (mode) {
        setTemplateViewMode(mode);
      }
    }
  }, [mode]);

  useEffect(() => {
    onModeChangeRef.current?.(templateViewMode);
  }, [templateViewMode]);

  // Templates list state
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [highlightedTemplateId, setHighlightedTemplateId] = useState<string | null>(null);
  const hasSyncedInitialUrlRef = useRef(false);
  const hasHandledCreateModalRef = useRef(false);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  // Auto-scroll and auto-fade effect for highlighted template row in manager view
  useEffect(() => {
    if (!highlightedTemplateId || templateViewMode !== 'manager') return;
    const scrollTimer = setTimeout(() => {
      const el = document.querySelector(`[data-template-id="${highlightedTemplateId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 120);

    const fadeTimer = setTimeout(() => {
      setHighlightedTemplateId(null);
    }, 4500);

    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(fadeTimer);
    };
  }, [highlightedTemplateId, templateViewMode]);

  // Favorites
  const [favoriteTemplateIds, setFavoriteTemplateIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('akm_fav_templates');
      return saved ? new Set(JSON.parse(saved)) : new Set(['tmpl_1', 'tmpl_default']);
    } catch {
      return new Set();
    }
  });

  // Create Template Modal State (Step 1: Name + Module)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createModalName, setCreateModalName] = useState('');
  const [createModalModule, setCreateModalModule] = useState('invoices');

  // Active Gallery Module & Name
  const [galleryModule, setGalleryModule] = useState('invoices');
  const [activeNewTemplateName, setActiveNewTemplateName] = useState('Custom Template');

  // Modals
  const [insertHtmlModalOpen, setInsertHtmlModalOpen] = useState(false);
  const [rawHtmlInput, setRawHtmlInput] = useState('');
  const [pdfPreviewModalOpen, setPdfPreviewModalOpen] = useState(false);
  const [previewViewMode, setPreviewViewMode] = useState<'actual' | 'sample'>('actual');

  // Custom Modules
  const [customModules, setCustomModules] = useState<Array<{ id: string; api_name: string; label_singular: string; label_plural: string }>>([]);

  // Direct imperative handle to visual canvas editor
  const editorRef = useRef<RichDocumentEditorHandle | null>(null);

  // Editor State
  const [editorData, setEditorData] = useState<{
    id?: string;
    name: string;
    description: string;
    module_api_name: string;
    document_purpose: string;
    output_format: string;
    page_size: string;
    orientation: string;
    is_default: boolean;
    content_html: string;
    content_css: string;
    change_summary: string;
  }>({
    name: '',
    description: '',
    module_api_name: 'invoices',
    document_purpose: 'INVOICE',
    output_format: 'PDF',
    page_size: 'A4',
    orientation: 'PORTRAIT',
    is_default: false,
    content_html: '',
    content_css: '',
    change_summary: '',
  });

  const [initialEditorSnapshot, setInitialEditorSnapshot] = useState<string>('');
  const isEditorDirty =
    templateViewMode === 'designer' &&
    initialEditorSnapshot !== '' &&
    JSON.stringify(editorData) !== initialEditorSnapshot;
  const canSaveTemplate = (!editorData.id || isEditorDirty) && editorData.name.trim() !== '';

  useEffect(() => {
    onDirtyChangeRef.current?.(isEditorDirty);
  }, [isEditorDirty]);

  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Merge fields palette
  const [mergeGroups, setMergeGroups] = useState<MergeFieldGroup[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Helper: Friendly Module Label
  const getModuleLabel = (modKey: string) => {
    if (!modKey) return 'Invoices';
    if (modKey === 'invoices') return 'Invoices';
    if (modKey === 'quotations') return 'Quotations';
    if (modKey === 'orders') return 'Orders';
    if (modKey === 'payments') return 'Payments';
    if (modKey === 'delivery_challans') return 'Delivery Challans';
    if (modKey === 'email_templates') return 'Email Notifications';
    if (modKey === 'customers') return 'Customers';
    if (modKey === 'products') return 'Products';
    if (modKey === 'accounts') return 'Accounts';
    const cm = customModules.find((c) => c.api_name === modKey);
    if (cm) return cm.label_plural || cm.label_singular || modKey;
    return modKey.charAt(0).toUpperCase() + modKey.slice(1);
  };

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavoriteTemplateIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem('akm_fav_templates', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  // Open Step 1 Create Modal
  const openCreateModal = () => {
    hasHandledCreateModalRef.current = true;
    let defMod = 'invoices';
    let defName = 'Standard Tax Invoice';
    if (activeTab === 'email_templates') {
      defMod = 'email_templates';
      defName = 'Email Dispatch Notice';
    } else if (activeTab === 'inventory_templates') {
      defMod = 'delivery_challans';
      defName = 'GST Delivery Challan';
    }
    setCreateModalName(defName);
    setCreateModalModule(defMod);
    setIsCreateModalOpen(true);
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
      const targetHash = isSettings ? '#/settings/templates/create' : '#/template/create';
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'templates', isCreate: true }, '', targetHash);
      }
    }
  };

  // Close / Cancel Step 1 Create Modal
  const handleCloseCreateModal = () => {
    setIsCreateModalOpen(false);
    hasHandledCreateModalRef.current = false;
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
      const baseHash = isSettings ? '#/settings/templates' : '#/templates';
      if (window.location.hash.includes('/create') || window.location.hash.includes('/new')) {
        window.history.replaceState({ tab: 'templates' }, '', baseHash);
      }
    }
  };

  // Step 1 -> Step 2: Continue to Gallery with selected module
  const handleContinueToGallery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!createModalName.trim()) return;

    setActiveNewTemplateName(createModalName.trim());
    setGalleryModule(createModalModule);
    setIsCreateModalOpen(false);
    hasHandledCreateModalRef.current = true;
    setTemplateViewMode('gallery');
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
      const galleryHash = isSettings ? '#/settings/templates/gallery' : '#/templates/gallery';
      window.history.replaceState({ tab: 'templates', mode: 'gallery' }, '', galleryHash);
    }
  };

  // Step 2 -> Step 3: Select Gallery Preset -> Launch Builder with locked module
  const handleSelectGalleryPreset = (preset: GalleryTemplatePreset) => {
    const initial = {
      name: activeNewTemplateName || `${preset.name} Template`,
      description: preset.description,
      module_api_name: galleryModule,
      document_purpose: activeTab === 'email_templates' ? 'EMAIL' : activeTab === 'inventory_templates' ? 'DELIVERY_CHALLAN' : 'INVOICE',
      output_format: 'PDF',
      page_size: 'A4',
      orientation: 'PORTRAIT',
      is_default: false,
      content_html: preset.html,
      content_css: preset.css,
      change_summary: `Created from ${preset.name} preset`,
    };
    setEditorData(initial);
    setInitialEditorSnapshot(JSON.stringify(initial));
    setSelectedTemplate(null);
    hasHandledCreateModalRef.current = true;
    setTemplateViewMode('designer');
    loadMergeFields(galleryModule);
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
      const designerHash = isSettings ? '#/settings/templates/designer' : '#/templates/designer';
      window.history.replaceState({ tab: 'templates', mode: 'designer' }, '', designerHash);
    }
  };

  // Edit existing template from manager hub
  const handleEditTemplateFromManager = async (tmpl: DocumentTemplate) => {
    setSelectedTemplate(tmpl);
    let html = tmpl.content_html || '';
    let css = tmpl.content_css || '';

    // If html is missing from the list item, fetch full detail from GET /api/v1/templates/:id
    if (!html && tmpl.id && token) {
      try {
        const res = await fetch(`/api/v1/templates/${tmpl.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await parseJsonSafely(res, 'Failed to load template');
        if (json.data) {
          html = json.data.content_html || '';
          css = json.data.content_css || '';
          setSelectedTemplate(json.data);
        }
      } catch (e) {
        console.error('Failed to fetch full template details', e);
      }
    }

    // If still empty (e.g. template content was cleared or default), fallback to default template
    if (!html && (tmpl.name?.includes('Clean Grid') || tmpl.name?.includes('Grid') || tmpl.name?.includes('Default') || tmpl.is_default)) {
      html = SWIPE_GRID_TEMPLATE_HTML;
      css = SWIPE_GRID_TEMPLATE_CSS;
    }

    const initial = {
      id: tmpl.id,
      name: tmpl.name,
      description: tmpl.description || '',
      module_api_name: tmpl.module_api_name,
      document_purpose: tmpl.document_purpose,
      output_format: tmpl.output_format,
      page_size: tmpl.page_size,
      orientation: tmpl.orientation,
      is_default: tmpl.is_default,
      content_html: html,
      content_css: css,
      change_summary: '',
    };
    setEditorData(initial);
    setInitialEditorSnapshot(JSON.stringify(initial));
    loadPreview(tmpl.id, html, css);
    loadMergeFields(tmpl.module_api_name);
    setTemplateViewMode('designer');
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings');
      const targetId = tmpl.org_record_id || tmpl.id;
      const targetHash = isSettings ? `#/settings/templates/${targetId}/edit` : `#/template/${targetId}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'templates', templateId: targetId }, '', targetHash);
      }
    }
  };

  // Delete template
  const handleDeleteTemplate = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!(await appConfirm({ title: 'Delete Template', message: 'Are you sure you want to delete this template?', confirmLabel: 'Delete' }))) return;
    try {
      const res = await fetch(`/api/v1/templates/${id}/delete`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafely(res, 'Failed to delete template');
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete template');
      notifySuccess('Template deleted successfully.');
      loadTemplates();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete template');
    }
  };

  // Load templates
  const loadTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (moduleFilter) params.append('moduleApiName', moduleFilter);

      const res = await fetch(`/api/v1/templates?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafely(res, 'Failed to load templates');
      if (!res.ok) throw new Error(data.error?.message || 'Failed to load templates');
      setTemplates(data.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoadingTemplates(false);
    }
  };

  // Load template details
  const loadTemplateDetail = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/templates/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafely(res, 'Failed to load template');
      if (res.ok && data.data) {
        setSelectedTemplate(data.data);
        const initial = {
          id: data.data.id,
          name: data.data.name,
          description: data.data.description || '',
          module_api_name: data.data.module_api_name,
          document_purpose: data.data.document_purpose,
          output_format: data.data.output_format,
          page_size: data.data.page_size,
          orientation: data.data.orientation,
          is_default: data.data.is_default,
          content_html: data.data.content_html || '',
          content_css: data.data.content_css || '',
          change_summary: '',
        };
        setEditorData(initial);
        setInitialEditorSnapshot(JSON.stringify(initial));
        loadPreview(data.data.id, data.data.content_html, data.data.content_css);
        loadMergeFields(data.data.module_api_name);
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  // Sync template from URL hash upon reload or history navigation
  useEffect(() => {
    if (typeof window === 'undefined' || !token) return;

    const syncTemplateFromUrl = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      const isSettings = first === 'settings' && parts[1]?.toLowerCase() === 'templates';
      const isDirect = first === 'template' || first === 'templates' || first === 'template-builder';

      if (!isSettings && !isDirect) return;

      const idSegment = isSettings ? parts[2] : parts[1];
      const isGalleryRoute = idSegment === 'gallery';
      const isDesignerRoute = idSegment === 'designer';
      const isCreate = (!hasSyncedInitialUrlRef.current && initialCreate) || parts.includes('create') || parts.includes('new');

      let targetId: string | undefined = undefined;
      if (
        idSegment &&
        idSegment !== 'create' &&
        idSegment !== 'new' &&
        idSegment !== 'edit' &&
        idSegment !== 'gallery' &&
        idSegment !== 'designer'
      ) {
        targetId = idSegment;
      } else if (
        !hasSyncedInitialUrlRef.current &&
        initialTemplateId &&
        initialTemplateId !== 'create' &&
        initialTemplateId !== 'new' &&
        initialTemplateId !== 'edit' &&
        initialTemplateId !== 'gallery' &&
        initialTemplateId !== 'designer'
      ) {
        targetId = initialTemplateId;
      }

      const isInitialSync = !hasSyncedInitialUrlRef.current;
      hasSyncedInitialUrlRef.current = true;

      if (!isCreate) {
        hasHandledCreateModalRef.current = false;
      }

      if (targetId) {
        setTemplateViewMode('designer');
        loadTemplateDetail(targetId);
      } else if (isCreate && !hasHandledCreateModalRef.current) {
        openCreateModal();
      } else if (isGalleryRoute) {
        setTemplateViewMode('gallery');
      } else if (isDesignerRoute) {
        setTemplateViewMode('designer');
      } else if (!isCreate && isInitialSync && mode === undefined) {
        setTemplateViewMode('manager');
        setSelectedTemplate(null);
      }
    };

    syncTemplateFromUrl();
    window.addEventListener('popstate', syncTemplateFromUrl);
    window.addEventListener('hashchange', syncTemplateFromUrl);
    return () => {
      window.removeEventListener('popstate', syncTemplateFromUrl);
      window.removeEventListener('hashchange', syncTemplateFromUrl);
    };
  }, [token, initialTemplateId, initialCreate, initialEdit]);

  // Load merge fields
  const loadMergeFields = async (modName: string) => {
    setLoadingFields(true);
    try {
      const res = await fetch(`/api/v1/templates/merge-fields/${modName}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafely(res, 'Failed to load merge fields');
      if (res.ok && data.data?.groups) {
        setMergeGroups(data.data.groups);
      }
    } catch (err: any) {
      console.error('Failed to load merge fields', err);
    } finally {
      setLoadingFields(false);
    }
  };

  // Load Preview
  const loadPreview = async (templateId?: string, rawHtml?: string, rawCss?: string) => {
    try {
      const targetId = templateId || selectedTemplate?.id || editorData.id || 'default';
      const bodyPayload = rawHtml
        ? { content_html: rawHtml, content_css: rawCss }
        : {};
      const res = await fetch(`/api/v1/templates/${targetId}/preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await parseJsonSafely(res, 'Failed to generate preview');
      if (res.ok && data.data?.rendered_html) {
        setPreviewHtml(data.data.rendered_html);
      } else if (rawHtml) {
        setPreviewHtml(rawHtml);
      }
    } catch (err) {
      console.error(err);
      if (rawHtml) setPreviewHtml(rawHtml);
    }
  };

  // Save template
  const handleSaveTemplate = async (
    e?: React.FormEvent,
    directHtml?: string,
    directCss?: string
  ) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (savingTemplate) return;
    setSavingTemplate(true);
    setErrorMessage(null);
    try {
      const isExistingId = Boolean(
        editorData.id &&
        editorData.id !== 'default' &&
        editorData.id !== 'tmpl_default' &&
        editorData.id !== 'new' &&
        editorData.id !== 'create'
      );
      const url = isExistingId ? `/api/v1/templates/${editorData.id}` : '/api/v1/templates';
      const method = isExistingId ? 'PATCH' : 'POST';

      const resolvedModule = (editorData.module_api_name || galleryModule || selectedTemplate?.module_api_name || 'invoices').trim();
      const resolvedName = (editorData.name || activeNewTemplateName || 'Untitled Template').trim();

      // Ensure fresh content HTML and CSS directly flushed from visual canvas DOM
      const flushed = editorRef.current?.flushSync();
      const rawHtml = directHtml !== undefined ? directHtml : (flushed?.html ?? editorData.content_html ?? '<p></p>');
      const currentCss = directCss !== undefined ? directCss : (flushed?.css ?? editorData.content_css ?? '');

      // Optimize embedded images before persistence with safety timeout (max 6s total, non-blocking fallback)
      let sanitizedHtml = rawHtml;
      try {
        const { optimizeHtmlImages } = await import('./RichDocumentEditor');
        const optimizePromise = optimizeHtmlImages(rawHtml, 600, 0.78, token);
        const timeoutPromise = new Promise<string>((resolve) =>
          setTimeout(() => resolve(rawHtml), 6000)
        );
        sanitizedHtml = await Promise.race([optimizePromise, timeoutPromise]);
      } catch (optErr) {
        console.warn('[TemplateBuilderView] Non-fatal image optimization fallback:', optErr);
        sanitizedHtml = rawHtml;
      }

      const payload = {
        name: resolvedName,
        description: editorData.description || '',
        moduleApiName: resolvedModule,
        module_api_name: resolvedModule,
        documentPurpose: editorData.document_purpose || 'INVOICE',
        document_purpose: editorData.document_purpose || 'INVOICE',
        outputFormat: editorData.output_format || 'PDF',
        output_format: editorData.output_format || 'PDF',
        pageSize: editorData.page_size || 'A4',
        page_size: editorData.page_size || 'A4',
        orientation: editorData.orientation || 'PORTRAIT',
        isDefault: Boolean(editorData.is_default),
        is_default: Boolean(editorData.is_default),
        contentHtml: sanitizedHtml,
        content_html: sanitizedHtml,
        contentCss: currentCss,
        content_css: currentCss,
        changeSummary: editorData.change_summary || (isExistingId ? 'Template version updated' : 'Initial template version creation'),
        change_summary: editorData.change_summary || (isExistingId ? 'Template version updated' : 'Initial template version creation'),
      };

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const fetchTimeout = controller ? setTimeout(() => controller.abort(), 15000) : null;

      let res: Response;
      try {
        res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
          signal: controller?.signal,
        });
      } finally {
        if (fetchTimeout) clearTimeout(fetchTimeout);
      }

      const data = await parseJsonSafely(res, 'Failed to save template');
      if (!res.ok) throw new Error(data.error?.message || data.message || `Failed to save template (${res.status})`);

      const savedId = data.data?.id || editorData.id;
      const savedOrgRecordId = data.data?.org_record_id;

      // Set target highlighted template ID for the list view
      const targetHighlight = savedId || savedOrgRecordId;
      if (targetHighlight) {
        setHighlightedTemplateId(targetHighlight);
      }

      const msg = isExistingId
        ? `Template "${resolvedName}" updated successfully.`
        : `New template "${resolvedName}" created successfully.`;
      notifySuccess(msg);

      // Redirect to template list view and clear dirty snapshot
      setInitialEditorSnapshot('');
      onDirtyChange?.(false);
      setSelectedTemplate(null);
      hasHandledCreateModalRef.current = false;
      setTemplateViewMode('manager');

      // Update URL to the list view without triggering router bounce or back loop
      if (typeof window !== 'undefined') {
        const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
        const listHash = isSettings ? '#/settings/templates' : '#/templates';
        window.history.replaceState({ tab: 'templates' }, '', listHash);
      }

      // Reload templates so the new/updated template immediately appears in the list
      await loadTemplates();
    } catch (err: any) {
      const errMsg = err.name === 'AbortError'
        ? 'Save request timed out. Please verify server connection and try again.'
        : err.message || 'Failed to save template';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    } finally {
      setSavingTemplate(false);
    }
  };

  // Duplicate template
  const handleDuplicate = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/templates/${id}/duplicate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseJsonSafely(res, 'Failed to duplicate template');
      if (!res.ok) throw new Error(data.error?.message || 'Failed to duplicate template');
      notifySuccess('Template duplicated successfully.');
      loadTemplates();
    } catch (err: any) {
      notifyError(err.message || 'Failed to duplicate template');
    }
  };

  useEffect(() => {
    loadTemplates();
  }, [companyId, moduleFilter]);

  useEffect(() => {
    fetch('/api/v1/custom-modules', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.data) setCustomModules(data.data);
      })
      .catch(() => {});
  }, [companyId]);

  // Filter templates matching current activeTab
  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const mod = (t.module_api_name || '').toLowerCase();
      const purp = (t.document_purpose || '').toUpperCase();

      if (activeTab === 'email_templates') {
        const isEmail = mod === 'email_templates' || purp === 'EMAIL';
        if (!isEmail) return false;
      } else if (activeTab === 'inventory_templates') {
        const isInv = mod === 'delivery_challans' || mod === 'inventory' || purp === 'DELIVERY_CHALLAN' || purp === 'INVENTORY';
        if (!isInv) return false;
      } else {
        // Document templates
        const isOther = mod === 'email_templates' || purp === 'EMAIL' || mod === 'delivery_challans';
        if (isOther) return false;
      }

      if (moduleFilter) {
        if (['orders', 'invoices'].includes(moduleFilter)) {
          if (!['orders', 'invoices'].includes(t.module_api_name)) return false;
        } else if (t.module_api_name !== moduleFilter) {
          return false;
        }
      }

      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          t.name.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q)) ||
          t.module_api_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [templates, activeTab, moduleFilter, search]);

  // Gallery presets filtered strictly by selected module for creation
  const moduleGalleryPresets = useMemo(() => {
    const directMatches = TEMPLATE_GALLERY_PRESETS.filter((p) => {
      if (p.id === 'blank') return true;
      if (p.module === galleryModule) return true;
      if (['orders', 'invoices'].includes(galleryModule) && ['orders', 'invoices'].includes(p.module)) return true;
      return false;
    });
    if (directMatches.length > 0) return directMatches;

    // If no direct module presets exist (e.g. custom modules), provide versatile base presets
    return TEMPLATE_GALLERY_PRESETS.filter((p) => ['blank', 'swipe-clean-grid', 'black-and-white', 'simple'].includes(p.id));
  }, [galleryModule]);

  return (
    <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col bg-background overflow-hidden">
      {/* 
        TOP HEADER: Matches Company Details canonical design.
        Rendered ONLY in Manager or Gallery mode.
        When in 'designer' mode, this entire stacked header is hidden to maximize vertical visible space!
      */}
      {templateViewMode !== 'designer' && (
        <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                  <FileText className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  Templates Studio
                </h1>
                <Badge tone="outline" className="font-mono text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40">
                  Layouts &amp; PDF
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure dynamic document layouts, email dispatch formats, and print designs
              </p>
            </div>

            {/* Sub-tab navigation: Document Templates | Email Templates | Inventory Templates */}
            <div className="flex items-center gap-1.5 bg-muted p-1 rounded-lg border border-border self-start sm:self-auto">
              <button
                type="button"
                onClick={() => { setActiveTab('templates'); setTemplateViewMode('manager'); hasHandledCreateModalRef.current = false; }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'templates'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-background'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Document Templates</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('email_templates'); setTemplateViewMode('manager'); hasHandledCreateModalRef.current = false; }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'email_templates'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-primary hover:bg-primary/10'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email Templates</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('inventory_templates'); setTemplateViewMode('manager'); hasHandledCreateModalRef.current = false; }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'inventory_templates'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-primary hover:bg-primary/10'
                }`}
              >
                <Boxes className="h-3.5 w-3.5" />
                <span>Inventory Templates</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INDEPENDENT SCROLLABLE BODY / DESIGNER CANVAS */}
      <div className={`flex-1 min-w-0 min-h-0 ${templateViewMode === 'designer' ? 'overflow-hidden flex flex-col p-0.5 sm:p-1' : 'overflow-y-auto bg-background'}`}>
        <div className={templateViewMode === 'designer' ? 'flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden' : 'p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 pb-20 animate-in fade-in duration-200'}>

      {/* Alert Banners */}
      {successMessage && (
        <div className="shrink-0 bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 px-4 py-2.5 rounded-lg text-xs flex items-center gap-2 animate-in fade-in shadow-2xs">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="shrink-0 bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 px-4 py-2.5 rounded-lg text-xs flex items-center justify-between gap-2 animate-in fade-in shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="font-medium">{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-600 hover:text-rose-800 dark:text-rose-400 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* =========================================================================
          MODE 1: TEMPLATES MANAGER HUB (Full-Width Table, No Left Panel)
      ========================================================================= */}
      {templateViewMode === 'manager' && (
        <div className="space-y-4 animate-in fade-in">
          {/* Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-foreground">
                {activeTab === 'templates' && 'Document Templates'}
                {activeTab === 'email_templates' && 'Email Notification Templates'}
                {activeTab === 'inventory_templates' && 'Inventory & Challan Templates'}
              </h2>
              <span className="text-xs text-muted-foreground font-mono">
                ({filteredTemplates.length})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeTab === 'templates' && (
                <div className="relative inline-flex items-center">
                  <select
                    value={moduleFilter}
                    onChange={(e) => setModuleFilter(e.target.value)}
                    className="h-8 pl-3 pr-8 appearance-none rounded-lg border border-border bg-card text-xs font-medium text-foreground focus:ring-1 focus:ring-primary cursor-pointer shadow-2xs"
                  >
                    <option value="">All Document Modules</option>
                    <option value="invoices">Invoices</option>
                    <option value="quotations">Quotations</option>
                    <option value="orders">Orders</option>
                    <option value="payments">Payments</option>
                    <option value="customers">Customers</option>
                    <option value="products">Products</option>
                    {customModules.map((cm) => (
                      <option key={cm.api_name} value={cm.api_name}>
                        {cm.label_plural || cm.api_name}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search templates..."
                  className="pl-8 h-8 text-xs font-medium w-48 sm:w-56 rounded-lg bg-card"
                />
              </div>

              <Button
                type="button"
                size="sm"
                onClick={openCreateModal}
                className="btn-save h-8 gap-1.5 text-xs font-semibold shadow-2xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Template</span>
              </Button>
            </div>
          </div>

          {/* Full-Width Templates Table */}
          <div className="w-full bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold select-none">
                    <th className="py-2.5 px-3 w-10 text-center">★</th>
                    <th className="py-2.5 px-4 font-bold text-foreground">Template Name</th>
                    <th className="py-2.5 px-4 font-bold text-foreground">Target Module</th>
                    <th className="py-2.5 px-4 font-bold text-foreground">Last Modified By</th>
                    <th className="py-2.5 px-4 font-bold text-foreground">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {loadingTemplates ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                        Loading templates...
                      </td>
                    </tr>
                  ) : filteredTemplates.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-muted-foreground space-y-2">
                        <p>No templates found matching your criteria.</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={openCreateModal}
                          className="h-8 text-xs cursor-pointer"
                        >
                          + Create Your First Template
                        </Button>
                      </td>
                    </tr>
                  ) : (
                    filteredTemplates.map((tmpl) => {
                      const isFav = favoriteTemplateIds.has(tmpl.id);
                      const modLabel = getModuleLabel(tmpl.module_api_name);
                      const isHighlighted = Boolean(
                        highlightedTemplateId &&
                        (highlightedTemplateId === tmpl.id ||
                         highlightedTemplateId === tmpl.org_record_id ||
                         (tmpl.public_id && highlightedTemplateId === tmpl.public_id))
                      );
                      const modifiedDate = tmpl.updated_at
                        ? formatAppDate(tmpl.updated_at)
                        : 'Recent';

                      return (
                        <tr
                          key={tmpl.id}
                          data-template-id={tmpl.id}
                          className={`group transition-all duration-500 cursor-pointer ${
                            isHighlighted
                              ? 'bg-primary/15 dark:bg-primary/25 border-l-4 border-l-primary ring-2 ring-primary/40 shadow-xs animate-in fade-in'
                              : 'hover:bg-muted/30 border-l-4 border-l-transparent'
                          }`}
                          onClick={() => handleEditTemplateFromManager(tmpl)}
                        >
                          {/* Star Column */}
                          <td className="py-3 px-3 text-center" onClick={(e) => toggleFavorite(tmpl.id, e)}>
                            <button
                              type="button"
                              className="p-1 rounded hover:bg-muted transition-colors cursor-pointer"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  isFav
                                    ? 'text-amber-500 fill-amber-500'
                                    : 'text-muted-foreground/40 hover:text-amber-400'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Template Name + Default badge */}
                          <td className="py-3 px-4">
                            <div className="space-y-0.5">
                              <div className="font-bold text-foreground text-xs sm:text-sm flex items-center gap-1.5">
                                <span>{tmpl.name}</span>
                                {tmpl.is_default && (
                                  <Badge tone="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20">
                                    Default
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground truncate max-w-md font-mono">
                                {tmpl.description || `Mapped to ${modLabel} records`}
                              </p>
                            </div>
                          </td>

                          {/* Module Badge */}
                          <td className="py-3 px-4">
                            <Badge tone="outline" className="text-[11px] font-medium bg-muted/60 text-foreground border-border/80">
                              {modLabel}
                            </Badge>
                          </td>

                          {/* Last Modified By */}
                          <td className="py-3 px-4 text-xs text-muted-foreground">
                            <div className="font-medium text-foreground">{tmpl.last_modified_by || tmpl.creator_name || 'Admin'}</div>
                            <div className="text-[11px] text-muted-foreground/70">{modifiedDate}</div>
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Active
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditTemplateFromManager(tmpl);
                                }}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary cursor-pointer"
                                title="Edit in Visual Designer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDuplicate(tmpl.id);
                                }}
                                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                title="Duplicate Template"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadTemplateDetail(tmpl.id);
                                  loadPreview(tmpl.id);
                                  setPdfPreviewModalOpen(true);
                                }}
                                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                title="Preview PDF"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteTemplate(tmpl.id, e)}
                                className="p-1.5 rounded-md hover:bg-destructive/10 text-destructive cursor-pointer"
                                title="Delete Template"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODE 2: TEMPLATE GALLERY (Filtered strictly by selected module)
      ========================================================================= */}
      {templateViewMode === 'gallery' && (
        <div className="space-y-4 animate-in fade-in">
          {/* Gallery Header Bar */}
          <div className="bg-card border border-border rounded-xl p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {!shouldHideBack && (
                <>
                  <button
                    type="button"
                    onClick={handleExitDesigner}
                    className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back to Templates</span>
                  </button>

                  <div className="h-4 w-[1px] bg-border" />
                </>
              )}

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-foreground">
                  Select a Design for {getModuleLabel(galleryModule)}
                </span>
                <Badge tone="outline" className="gap-1 font-mono text-[11px] bg-muted/60 text-foreground border-border/80">
                  <Lock className="h-3 w-3 text-muted-foreground" />
                  Module: {getModuleLabel(galleryModule)}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInsertHtmlModalOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-primary bg-background border border-primary/40 hover:bg-primary/10 rounded-lg shadow-2xs transition-all cursor-pointer"
              >
                Insert Custom HTML / CSS
              </button>
            </div>
          </div>

          {/* Grid of Module-Specific Presets */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {moduleGalleryPresets.map((preset) => (
              <div
                key={preset.id}
                onClick={() => handleSelectGalleryPreset(preset)}
                className="group relative border border-border rounded-xl bg-card p-3 shadow-2xs hover:shadow-xl hover:border-primary transition-all cursor-pointer flex flex-col justify-between h-[310px]"
              >
                {/* Real Document Thumbnail Preview showing what is inside */}
                <PresetThumbnail preset={preset} />

                {/* Card Title & Description */}
                <div className="mt-2.5 text-center">
                  <div className="text-xs font-semibold text-foreground truncate">
                    {preset.name}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground truncate">
                    {preset.description}
                  </div>
                </div>

                {/* Hover Select Button */}
                <div className="absolute inset-x-0 bottom-10 flex justify-center opacity-0 group-hover:opacity-100 transition-all z-20 pointer-events-auto">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectGalleryPreset(preset);
                    }}
                    className="btn-save text-xs py-1.5 px-6 rounded-lg shadow-lg cursor-pointer transform group-hover:scale-105 transition-all font-semibold"
                  >
                    Select Design
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          MODE 3: VISUAL CANVAS DESIGNER (Module Locked, Spacing Drastically Reduced)
      ========================================================================= */}
      {templateViewMode === 'designer' && (
        <div className="flex-1 min-h-0 min-w-0 flex flex-col gap-1 overflow-hidden animate-in fade-in">
          {/* Streamlined Compact Designer Top Bar: Single Sleek 38px Row */}
          <div className="shrink-0 bg-card border border-border rounded-lg px-2.5 py-1 flex items-center justify-between gap-2 shadow-2xs">
            {/* Left: Back Arrow (hidden when parent header has back bar), Inline Editable Name, and LOCKED Module Badge */}
            <div className="flex items-center gap-2 min-w-0">
              {!shouldHideBack && (
                <>
                  <button
                    type="button"
                    onClick={handleExitDesigner}
                    className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Back to Templates Hub"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">Templates</span>
                  </button>

                  <div className="h-4 w-[1px] bg-border mx-0.5" />
                </>
              )}

              <input
                type="text"
                value={editorData.name}
                onChange={(e) => setEditorData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Template Name"
                className="h-7.5 px-2.5 rounded-lg border border-input bg-background font-bold text-xs text-foreground w-44 sm:w-56 focus:ring-1 focus:ring-primary focus:outline-none"
              />

              {/* Locked Module Badge: Cannot be changed by user! */}
              <Badge
                tone="outline"
                className="gap-1 text-[11px] font-semibold bg-muted/60 text-foreground border-border/80 shrink-0 h-6"
                title="Target module is locked to preserve template binding integrity"
              >
                <Lock className="h-2.5 w-2.5 text-muted-foreground" />
                <span>Module: {getModuleLabel(editorData.module_api_name)}</span>
              </Badge>
            </div>

            {/* Right: Page Size, Orientation, Default Checkbox, Cancel, PDF Preview, Save */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative inline-flex items-center">
                <select
                  value={editorData.page_size}
                  onChange={(e) => setEditorData((prev) => ({ ...prev, page_size: e.target.value }))}
                  className="h-7.5 pl-2.5 pr-7 appearance-none rounded-lg border border-input bg-background font-mono text-xs text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                >
                  <option value="A4">A4 (210 x 297 mm)</option>
                  <option value="A5">A5 (148 x 210 mm)</option>
                  <option value="LETTER">Letter (8.5 x 11 in)</option>
                  <option value="THERMAL_80MM">Thermal 80mm</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </div>
              </div>

              <div className="relative inline-flex items-center">
                <select
                  value={editorData.orientation}
                  onChange={(e) => setEditorData((prev) => ({ ...prev, orientation: e.target.value }))}
                  className="h-7.5 pl-2.5 pr-7 appearance-none rounded-lg border border-input bg-background text-xs font-medium text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                >
                  <option value="PORTRAIT">Portrait</option>
                  <option value="LANDSCAPE">Landscape</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </div>
              </div>

              <label className="flex items-center gap-1 text-xs font-medium text-foreground cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={editorData.is_default}
                  onChange={(e) => setEditorData((prev) => ({ ...prev, is_default: e.target.checked }))}
                  className="rounded text-primary cursor-pointer h-3.5 w-3.5"
                />
                <span className="hidden md:inline text-xs">Default</span>
              </label>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const flushed = editorRef.current?.flushSync();
                  const htmlToPreview = flushed?.html ?? editorData.content_html;
                  const cssToPreview = flushed?.css ?? editorData.content_css;
                  loadPreview(selectedTemplate?.id || editorData.id || 'default', htmlToPreview, cssToPreview);
                  setPdfPreviewModalOpen(true);
                }}
                className="h-9 px-3.5 text-xs cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 mr-1" />
                <span>Preview</span>
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => handleSaveTemplate()}
                disabled={!canSaveTemplate || savingTemplate}
                className="btn-save h-9 px-4 text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-65"
              >
                <span>{savingTemplate ? 'Saving...' : 'Save Template'}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExitDesigner(false)}
                className="h-9 px-3.5 text-xs cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </div>

          {/* Full WYSIWYG Visual Canvas Studio with Components Sidebar & Canvas */}
          <React.Suspense fallback={<ChunkLoadFallback label="Loading visual template studio..." />}>
            <RichDocumentEditor
              key={selectedTemplate?.id || 'new-template'}
              editorRef={editorRef}
              hideTopBar={true}
              showAllComponentsSidebar={true}
              templateName={editorData.name}
              currentModule={editorData.module_api_name || 'invoices'}
              onNameChange={(name) => setEditorData((prev) => ({ ...prev, name }))}
              onCancel={handleExitDesigner}
              onPdfPreview={() => {
                loadPreview(selectedTemplate?.id || editorData.id || 'default', editorData.content_html, editorData.content_css);
                setPdfPreviewModalOpen(true);
              }}
              onSave={(html, css) => handleSaveTemplate(undefined, html, css)}
              initialHtml={editorData.content_html}
              initialCss={editorData.content_css}
              pageSize={editorData.page_size}
              orientation={editorData.orientation}
              mergeGroups={mergeGroups}
              onChange={(html, css) => {
                setEditorData((prev) => ({ ...prev, content_html: html, content_css: css }));
              }}
              token={token}
              isSaving={savingTemplate}
            />
          </React.Suspense>
        </div>
      )}
        </div>
      </div>

      {/* =========================================================================
          STEP 1 MODAL: CREATE NEW TEMPLATE (Name + Target Module Selection)
      ========================================================================= */}
      {isCreateModalOpen && (
        <div 
          className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseCreateModal();
          }}
        >
          <form
            onSubmit={handleContinueToGallery}
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Plus className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-foreground">Create New Template</h3>
                  <p className="text-xs text-muted-foreground">Select module to view matching design gallery</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseCreateModal}
                className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Template Name <span className="text-destructive">*</span>
                </label>
                <Input
                  required
                  autoFocus
                  placeholder="e.g. Standard GST Tax Invoice"
                  value={createModalName}
                  onChange={(e) => setCreateModalName(e.target.value)}
                  className="text-xs font-medium"
                />
              </div>

              {/* Module Selection Dropdown */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Target Module <span className="text-destructive">*</span>
                </label>
                <div className="relative flex items-center">
                  <select
                    required
                    value={createModalModule}
                    onChange={(e) => setCreateModalModule(e.target.value)}
                    className="w-full h-10 pl-3 pr-9 appearance-none rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    <optgroup label="Commercial & Billing">
                      <option value="invoices">Invoices (Tax invoices &amp; bills)</option>
                      <option value="quotations">Quotations &amp; Estimates</option>
                      <option value="orders">Sales Orders</option>
                      <option value="payments">Payments &amp; Receipts</option>
                    </optgroup>
                    <optgroup label="Inventory & Logistics">
                      <option value="delivery_challans">Delivery Challans &amp; Dispatch Slips</option>
                      <option value="products">Products &amp; Items</option>
                    </optgroup>
                    <optgroup label="Messaging & Notifications">
                      <option value="email_templates">Email Notification Templates</option>
                    </optgroup>
                    <optgroup label="Parties">
                      <option value="customers">Customers</option>
                    </optgroup>
                    {customModules.length > 0 && (
                      <optgroup label="Custom Studio Modules">
                        {customModules.map((cm) => (
                          <option key={cm.api_name} value={cm.api_name}>
                            {cm.label_plural} ({cm.api_name})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Pre-designs matching this module will be presented in the next gallery step.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCloseCreateModal}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!createModalName.trim()}
                className="btn-save font-semibold cursor-pointer"
              >
                Continue to Gallery →
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: INSERT HTML */}
      {insertHtmlModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Code className="h-4 w-4 text-primary" />
                Insert HTML / Plain Text Template
              </h3>
              <button
                onClick={() => setInsertHtmlModalOpen(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                Paste raw HTML, CSS, or template layout:
              </label>
              <textarea
                rows={10}
                value={rawHtmlInput}
                onChange={(e) => setRawHtmlInput(e.target.value)}
                placeholder="<div><h1>Custom Document</h1><p>${invoices.invoice_number}</p></div>"
                className="w-full font-mono text-xs p-3 rounded-lg border border-input bg-background text-foreground"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setInsertHtmlModalOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const initial = {
                    name: activeNewTemplateName || 'Custom HTML Template',
                    description: 'Custom imported HTML template',
                    module_api_name: galleryModule,
                    document_purpose: activeTab === 'email_templates' ? 'EMAIL' : 'INVOICE',
                    output_format: 'PDF',
                    page_size: 'A4',
                    orientation: 'PORTRAIT',
                    is_default: false,
                    content_html: rawHtmlInput || '<p>Start typing...</p>',
                    content_css: '',
                    change_summary: 'Imported from raw HTML',
                  };
                  setEditorData(initial);
                  setInitialEditorSnapshot(JSON.stringify(initial));
                  setInsertHtmlModalOpen(false);
                  hasHandledCreateModalRef.current = true;
                  setTemplateViewMode('designer');
                  loadMergeFields(galleryModule);
                  if (typeof window !== 'undefined') {
                    const isSettings = window.location.hash.startsWith('#/settings') || window.location.pathname.includes('/settings');
                    const designerHash = isSettings ? '#/settings/templates/designer' : '#/templates/designer';
                    window.history.replaceState({ tab: 'templates', mode: 'designer' }, '', designerHash);
                  }
                }}
                className="btn-save cursor-pointer font-semibold"
              >
                Open in Visual Designer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PDF PREVIEW */}
      {pdfPreviewModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border bg-muted/40">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <span className="font-bold text-sm text-foreground">
                    {editorData.name || selectedTemplate?.name || 'Document'} - Preview
                  </span>
                </div>
                <div className="inline-flex items-center bg-background/80 dark:bg-slate-800/80 p-0.5 rounded-lg border border-border text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewViewMode('actual')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                      previewViewMode === 'actual'
                        ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Actual Template Content
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewMode('sample')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                      previewViewMode === 'sample'
                        ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Sample Data Preview
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => window.print()}
                  className="h-8 text-xs bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Print / Save as PDF
                </Button>
                <button
                  onClick={() => setPdfPreviewModalOpen(false)}
                  className="text-muted-foreground hover:text-foreground cursor-pointer p-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex justify-center bg-muted/20">
              {(() => {
                const actualContent = editorData.content_html || selectedTemplate?.content_html || '';
                const rawHtml = previewViewMode === 'actual'
                  ? (actualContent || previewHtml || '<p>No content</p>')
                  : (previewHtml || actualContent || '<p>No content</p>');
                const rawCss = editorData.content_css || selectedTemplate?.content_css || '';

                let processedHtml = rawHtml;
                // Clean up any accidentally leaked data-qr-token text/attributes and replace uncompiled QR tokens with clean sample QR
                processedHtml = processedHtml.replace(/(<img\b[^>]*>)(?:\s|&nbsp;)*(?:data-qr-token\s*=\s*(?:"[^"]*"|'[^']*'))+/gi, '$1');
                processedHtml = processedHtml.replace(/\sdata-qr-token\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
                processedHtml = processedHtml.replace(
                  /src=["']\$\{(?:company|document)\.(?:payment_qr_url|payment_qr_code|payment_qr|qr_code_url)\}["']/gi,
                  'src="/sample-payment-qr.png"'
                );
                processedHtml = processedHtml.replace(
                  /src=["']\$\{(?:payment_qr_code|payment_qr)\}["']/gi,
                  'src="/sample-payment-qr.png"'
                );
                processedHtml = processedHtml.replace(/<img\b[^>]*>/gi, (imgTag) => {
                  if (!/(?:payment-qr|payment_qr|Scan to Pay)/i.test(imgTag)) return imgTag;
                  if (/\bsrc=["'][^"']*["']/i.test(imgTag)) {
                    return imgTag.replace(/\bsrc=(["'])[^"']*\1/i, 'src="/sample-payment-qr.png"');
                  }
                  return imgTag.replace(/^<img\b/i, '<img src="/sample-payment-qr.png"');
                });
                processedHtml = processedHtml.replace(
                  /(<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?)(?:\s*\/?>)/gi,
                  '$1 onerror="this.onerror=null;this.src=\'/sample-payment-qr.png\';" />'
                );

                const marginMatch = rawCss.match(/--document-margin:\s*([^;}]+)/i) || rawCss.match(/@page\s*\{[^}]*?margin:\s*([^;}]+)/i);
                const paddingStyle = marginMatch ? (marginMatch[1].includes('px') || marginMatch[1].includes('mm') ? marginMatch[1].trim() : `${marginMatch[1].trim()}px`) : '24px';

                const sanitizedBody = sanitizeDocumentHtml(processedHtml);

                const scopedCustomCss = rawCss
                  ? rawCss
                      .replace(/<!DOCTYPE html>/gi, '')
                      .replace(/\bbody\b/g, '.template-builder-preview-sheet')
                      .replace(/@page\s*\{[^}]*\}/gi, '')
                  : '';

                const extraScopedStyles = `
                  <link rel="stylesheet" href="/fonts/template-fonts.css" />
                  <style>
                    ${scopedCustomCss}
                    .template-builder-preview-sheet {
                      width: 794px !important;
                      min-width: 794px !important;
                      max-width: 794px !important;
                      min-height: 1123px !important;
                      box-sizing: border-box !important;
                      padding: ${paddingStyle} !important;
                      background-color: #ffffff !important;
                      overflow: hidden !important;
                      display: flex !important;
                      flex-direction: column !important;
                      justify-content: flex-start !important;
                      position: relative !important;
                    }
                    .template-builder-preview-sheet *,
                    .template-builder-preview-sheet *::before,
                    .template-builder-preview-sheet *::after {
                      box-sizing: border-box !important;
                    }
                    .template-builder-preview-sheet [data-component-padding] {
                      box-sizing: border-box !important;
                    }
                    .template-builder-preview-sheet table,
                    .template-builder-preview-sheet [data-block],
                    .template-builder-preview-sheet [data-block="table"],
                    .template-builder-preview-sheet [data-block="line-items"],
                    .template-builder-preview-sheet [data-block="totals"],
                    .template-builder-preview-sheet [data-block="columns"],
                    .template-builder-preview-sheet [data-block="image-text"],
                    .template-builder-preview-sheet [data-block="text"],
                    .template-builder-preview-sheet .header-grid,
                    .template-builder-preview-sheet .items-grid-table,
                    .template-builder-preview-sheet .totals-bank-grid,
                    .template-builder-preview-sheet .footer-sign-row {
                      width: 100% !important;
                      max-width: 100% !important;
                      min-width: 0 !important;
                      box-sizing: border-box !important;
                      table-layout: fixed !important;
                      margin-left: 0 !important;
                      margin-right: 0 !important;
                    }
                    .template-builder-preview-sheet table td,
                    .template-builder-preview-sheet table th {
                      box-sizing: border-box !important;
                      word-break: break-word !important;
                      overflow-wrap: break-word !important;
                      overflow: visible !important;
                    }
                    .template-builder-preview-sheet table:not([data-block="table"]:not([data-line-items="true"])) {
                      border-collapse: collapse;
                    }
                    .template-builder-preview-sheet table[data-block="table"]:not([data-line-items="true"]) {
                      border-collapse: collapse;
                    }
                    .template-builder-preview-sheet table[data-border-radius]:not([data-border-radius="0"]):not([data-border-radius=""]),
                    .template-builder-preview-sheet table[style*="border-radius"]:not([style*="border-radius: 0"]):not([style*="border-radius:0"]):not([style*="border-radius: 0px"]):not([style*="border-radius:0px"]) {
                      border-collapse: separate !important;
                      border-spacing: 0 !important;
                      overflow: hidden !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"] {
                      border-collapse: collapse !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"] {
                      border-collapse: collapse !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) {
                      border-top: 1.5px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) {
                      border-right: 1.5px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-bottom="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-bottom="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-bottom="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-bottom="false"]) {
                      border-bottom: 1.5px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]),
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) {
                      border-left: 1.5px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > tbody > tr > td:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > tbody > tr > td:first-child {
                      border-left: 1px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > tbody > tr > td:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > tbody > tr > td:last-child {
                      border-right: 1px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th {
                      border-top: 1px solid #94a3b8 !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="false"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="horizontal"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="borderless"] {
                      border: none !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:first-child {
                      border-left: none !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:last-child {
                      border-right: none !important;
                    }
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-border="false"] > thead > tr:first-child > th,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="horizontal"] > thead > tr:first-child > th,
                    .template-builder-preview-sheet table[data-line-items="true"][data-border-style="borderless"] > thead > tr:first-child > th {
                      border-top: none !important;
                    }
                    .template-builder-preview-sheet table[data-outer-top="false"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-top="false"],
                    .template-builder-preview-sheet table[data-outer-top="false"] > thead,
                    .template-builder-preview-sheet table[data-outer-top="false"] > thead > tr:first-child,
                    .template-builder-preview-sheet table[data-outer-top="false"] thead th,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-top="false"] > thead > tr:first-child > th,
                    .template-builder-preview-sheet table[data-outer-top="false"] > tbody:first-child > tr:first-child > td,
                    .template-builder-preview-sheet table[data-outer-top="false"] > tbody:first-child > tr:first-child > th,
                    .template-builder-preview-sheet table[data-line-items="true"][style*="border-top: none"],
                    .template-builder-preview-sheet table[data-line-items="true"][style*="border-top:none"],
                    .template-builder-preview-sheet table[data-line-items="true"][style*="border-top: 0"],
                    .template-builder-preview-sheet table[data-line-items="true"][style*="border-top: none"] thead th,
                    .template-builder-preview-sheet table[data-line-items="true"][style*="border-top:none"] thead th,
                    .template-builder-preview-sheet table[data-line-items="true"][style*="border-top: 0"] thead th {
                      border-top: none !important;
                    }
                    .template-builder-preview-sheet table[data-outer-right="false"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-right="false"],
                    .template-builder-preview-sheet table[data-outer-right="false"] > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-outer-right="false"] > tbody > tr > td:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-right="false"] > thead > tr > th:last-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-right="false"] > tbody > tr > td:last-child {
                      border-right: none !important;
                    }
                    .template-builder-preview-sheet table[data-outer-bottom="false"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-bottom="false"] {
                      border-bottom: none !important;
                    }
                    .template-builder-preview-sheet table[data-outer-bottom="false"][data-outer-border="true"] > tbody > tr:last-child > td {
                      border-bottom: none !important;
                    }
                    .template-builder-preview-sheet table[data-outer-left="false"],
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-left="false"],
                    .template-builder-preview-sheet table[data-outer-left="false"] > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-outer-left="false"] > tbody > tr > td:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-left="false"] > thead > tr > th:first-child,
                    .template-builder-preview-sheet table[data-line-items="true"][data-outer-left="false"] > tbody > tr > td:first-child {
                      border-left: none !important;
                    }
                    .template-builder-preview-sheet table[data-h-lines="false"] tbody td,
                    .template-builder-preview-sheet table[data-border-style="vertical"] tbody td,
                    .template-builder-preview-sheet table[data-border-style="outline"] tbody td,
                    .template-builder-preview-sheet table[data-border-style="borderless"] tbody td {
                      border-bottom: none !important;
                    }
                    .template-builder-preview-sheet table[data-header-line="false"] thead th {
                      border-bottom: none !important;
                    }
                    .template-builder-preview-sheet table[data-v-lines="false"] th:not(:last-child),
                    .template-builder-preview-sheet table[data-v-lines="false"] td:not(:last-child),
                    .template-builder-preview-sheet table[data-border-style="horizontal"] th:not(:last-child),
                    .template-builder-preview-sheet table[data-border-style="horizontal"] td:not(:last-child),
                    .template-builder-preview-sheet table[data-border-style="outline"] th:not(:last-child),
                    .template-builder-preview-sheet table[data-border-style="outline"] td:not(:last-child),
                    .template-builder-preview-sheet table[data-border-style="borderless"] th:not(:last-child),
                    .template-builder-preview-sheet table[data-border-style="borderless"] td:not(:last-child) {
                      border-right: none !important;
                    }
                    .template-builder-preview-sheet [data-block="text"] {
                      margin-top: 4px !important;
                      margin-bottom: 14px !important;
                      box-sizing: border-box !important;
                    }
                    .template-builder-preview-sheet [data-block="line-items"] {
                      margin-top: 0 !important;
                      margin-bottom: 16px !important;
                      box-sizing: border-box !important;
                    }
                    .template-builder-preview-sheet [data-block="line-items"][data-space-after="0"],
                    .template-builder-preview-sheet [data-block="line-items"][data-margin="0"],
                    .template-builder-preview-sheet [data-block="line-items"][style*="margin: 0"],
                    .template-builder-preview-sheet [data-block="line-items"][style*="margin:0"],
                    .template-builder-preview-sheet td [data-block="line-items"],
                    .template-builder-preview-sheet th [data-block="line-items"] {
                      margin-top: 0 !important;
                      margin-bottom: 0 !important;
                      margin: 0 !important;
                    }
                    .template-builder-preview-sheet td:has(> [data-block]),
                    .template-builder-preview-sheet th:has(> [data-block]),
                    .template-builder-preview-sheet td:has([data-block="line-items"]),
                    .template-builder-preview-sheet th:has([data-block="line-items"]),
                    .template-builder-preview-sheet td:has([data-block="table"]),
                    .template-builder-preview-sheet th:has([data-block="table"]),
                    .template-builder-preview-sheet td[data-cell-padding="0"],
                    .template-builder-preview-sheet th[data-cell-padding="0"],
                    .template-builder-preview-sheet td[style*="padding: 0"],
                    .template-builder-preview-sheet td[style*="padding:0"],
                    .template-builder-preview-sheet th[style*="padding: 0"],
                    .template-builder-preview-sheet th[style*="padding:0"] {
                      padding: 0 !important;
                    }
                    .template-builder-preview-sheet [data-block="totals"],
                    .template-builder-preview-sheet .totals-bank-grid {
                      margin-top: 16px !important;
                      margin-bottom: 0 !important;
                      box-sizing: border-box !important;
                    }
                    .template-builder-preview-sheet [data-block="totals"] > div:first-child:not(:last-child):not([style*="margin-left"]),
                    .template-builder-preview-sheet [data-block="bank-details"]:not([style*="margin-left"]),
                    .template-builder-preview-sheet .bank-details-box:not([style*="margin-left"]) {
                      margin-left: 10px !important;
                    }
                    .template-builder-preview-sheet [data-block="totals"] > div:last-child:not([style*="margin-right"]),
                    .template-builder-preview-sheet .totals-table:not([style*="margin-right"]) {
                      margin-right: 10px !important;
                    }
                    .template-builder-preview-sheet .totals-bank-grid .right-pane .calc-row,
                    .template-builder-preview-sheet .totals-bank-grid .right-pane .grand-total-row {
                      padding-right: 24px !important;
                    }
                    .template-builder-preview-sheet [data-block="columns"] {
                      margin-top: 16px !important;
                      margin-bottom: 16px !important;
                      box-sizing: border-box !important;
                    }
                  </style>
                `;

                return (
                  <div className="min-w-fit w-full flex justify-center py-2">
                    <div
                      className="template-builder-preview-sheet bg-white text-slate-900 shadow-2xl border border-slate-200 rounded-sm"
                      dangerouslySetInnerHTML={{
                        __html: extraScopedStyles + sanitizedBody,
                      }}
                    />
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}