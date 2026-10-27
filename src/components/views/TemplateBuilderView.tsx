import React, { useState, useEffect } from 'react';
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
  Layers,
  Printer,
  ShieldCheck,
  PenTool,
  History,
  X,
  FileCheck,
  Tag,
  Hash,
  Sparkles,
  ExternalLink,
  Search,
  Check,
  Building2,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { RichDocumentEditor } from './RichDocumentEditor';
import { notifySuccess, notifyError } from '@/lib/notify';
import {
  SWIPE_GRID_TEMPLATE_HTML,
  SWIPE_GRID_TEMPLATE_CSS,
  SWIPE_GRID_SAMPLE_DATA,
} from '@/lib/defaultInvoiceTemplate';

export interface DocumentTemplate {
  id: string;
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
  versions?: Array<{
    id: string;
    version_number: number;
    change_summary: string;
    created_at: string;
  }>;
}

export interface GeneratedDoc {
  id: string;
  document_number: string;
  module_api_name: string;
  record_id?: string;
  document_purpose: string;
  status: string;
  page_size: string;
  output_format: string;
  file_size_bytes: number;
  checksum_sha256: string;
  created_at: string;
  template_name?: string;
  creator_name?: string;
  signoff_count?: number | string;
}

export interface SignatureAsset {
  id: string;
  title: string;
  signer_name: string;
  signer_designation: string;
  image_data: string;
  is_default: boolean;
  created_at: string;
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

const DESIGN_PRESETS = [
  {
    name: 'Swipe Clean Grid Invoice (Default)',
    module_api_name: 'invoices',
    document_purpose: 'INVOICE',
    page_size: 'A4',
    orientation: 'PORTRAIT',
    content_html: SWIPE_GRID_TEMPLATE_HTML,
    content_css: SWIPE_GRID_TEMPLATE_CSS,
    sample_data: SWIPE_GRID_SAMPLE_DATA,
  },
  {
    name: 'AKM Standard GST Tax Invoice (A4)',
    module_api_name: 'invoices',
    document_purpose: 'INVOICE',
    page_size: 'A4',
    orientation: 'PORTRAIT',
    content_html: `<div style="max-width: 800px; margin: auto; border: 1px solid #cbd5e1; padding: 28px; border-radius: 8px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px;">
    <div>
      <h2 style="margin: 0; font-size: 22px; color: #0f172a; font-weight: 700;">\${company.legal_name}</h2>
      <p style="margin: 4px 0 0; color: #475569; font-size: 13px;">\${company.address_line1}, \${company.city}, \${company.state_name} - \${company.postal_code}</p>
      <p style="margin: 2px 0 0; color: #475569; font-size: 13px;"><strong>GSTIN:</strong> \${company.gstin} | <strong>Phone:</strong> \${company.contact_phone}</p>
    </div>
    <div style="text-align: right;">
      <h1 style="margin: 0; color: #1e40af; font-size: 24px; font-weight: 800; letter-spacing: 1px;">TAX INVOICE</h1>
      <p style="margin: 4px 0 0; font-size: 13px;"><strong>Invoice #:</strong> \${document.document_number}</p>
      <p style="margin: 2px 0 0; font-size: 13px;"><strong>Date:</strong> \${document.issue_date}</p>
      <p style="margin: 2px 0 0; font-size: 13px;"><strong>Place of Supply:</strong> \${document.place_of_supply}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; background: #f8fafc; padding: 14px; border-radius: 6px; margin-bottom: 24px; border: 1px solid #e2e8f0;">
    <div>
      <h4 style="margin: 0 0 6px; font-size: 11px; text-transform: uppercase; color: #64748b;">Billed To:</h4>
      <p style="margin: 0; font-size: 14px; font-weight: 700; color: #0f172a;">\${customers.customer_name}</p>
      <p style="margin: 2px 0 0; font-size: 13px; color: #334155;">\${customers.address}</p>
      <p style="margin: 2px 0 0; font-size: 13px; color: #334155;"><strong>GSTIN:</strong> \${customers.gstin}</p>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 12px;">
    <thead>
      <tr style="background: #f1f5f9;">
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 6%;">#</th>
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 38%;">Description</th>
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 12%;">HSN/SAC</th>
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 10%;">Qty</th>
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 12%;">Rate (₹)</th>
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 10%;">GST (%)</th>
        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 12%;">Total (₹)</th>
      </tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">\${lines.item_number}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;"><strong>\${lines.product_name}</strong><br/><small style="color: #64748b;">\${lines.description}</small></td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">\${lines.hsn_code}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right;">\${lines.quantity} \${lines.uom}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right;">₹\${lines.unit_price}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right;">\${lines.tax_rate}%</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right; font-weight: 600;">₹\${lines.line_total}</td>
      </tr>
      {{/lines}}
    </tbody>
  </table>

  <div style="display: flex; justify-content: space-between; margin-bottom: 24px;">
    <div style="width: 46%; background: #fafafa; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; font-size: 11px;">
      <h4 style="margin: 0 0 6px;">Bank Details for Payment:</h4>
      <p style="margin: 2px 0;"><strong>Bank:</strong> \${company.bank_name}</p>
      <p style="margin: 2px 0;"><strong>Account:</strong> \${company.bank_account_no}</p>
      <p style="margin: 2px 0;"><strong>IFSC:</strong> \${company.bank_ifsc}</p>
      <p style="margin: 2px 0;"><strong>Branch:</strong> \${company.bank_branch}</p>
    </div>
    <div style="width: 48%;">
      <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #cbd5e1; font-size: 12px;"><span>Taxable Subtotal:</span><span>₹\${document.subtotal}</span></div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #cbd5e1; font-size: 12px;"><span>CGST:</span><span>₹\${document.cgst_total}</span></div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #cbd5e1; font-size: 12px;"><span>SGST:</span><span>₹\${document.sgst_total}</span></div>
      <div style="display: flex; justify-content: space-between; padding: 8px 0; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; margin-top: 6px; font-size: 15px; font-weight: 700; color: #0f172a;">
        <span>Grand Total:</span><span>₹\${document.grand_total}</span>
      </div>
      <p style="font-size: 11px; color: #64748b; margin: 6px 0 0;"><em>Amount in words: \${document.amount_in_words}</em></p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #e2e8f0; padding-top: 16px;">
    <div style="width: 58%; font-size: 11px; color: #64748b;">
      <p style="margin: 0;"><strong>Declaration:</strong> We declare that this invoice shows the actual price of goods described and all particulars are true and correct.</p>
    </div>
    <div style="text-align: center; width: 34%;">
      <p style="margin: 0; font-size: 11px; font-weight: 600;">For \${company.legal_name}</p>
      <div style="height: 55px; display: flex; align-items: center; justify-content: center;">
        <img src="\${signature.image_url}" alt="Signature" style="max-height: 48px;" />
      </div>
      <p style="margin: 2px 0 0; font-weight: 700; font-size: 12px;">\${signature.signer_name}</p>
      <p style="margin: 0; font-size: 11px; color: #64748b;">\${signature.designation}</p>
    </div>
  </div>
</div>`,
    content_css: `body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; font-size: 13px; line-height: 1.4; }`,
  },
  {
    name: 'Modern Minimalist Invoice (A4)',
    module_api_name: 'invoices',
    document_purpose: 'INVOICE',
    page_size: 'A4',
    orientation: 'PORTRAIT',
    content_html: `<div style="max-width: 800px; margin: auto; padding: 24px; font-family: 'Inter', sans-serif;">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px;">
    <div>
      <span style="background: #2563eb; color: #fff; padding: 4px 10px; border-radius: 4px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">Official Invoice</span>
      <h1 style="margin: 10px 0 0; font-size: 28px; font-weight: 800; color: #0f172a;">\${company.display_name}</h1>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 20px; font-weight: 700; color: #2563eb;">#\${document.document_number}</div>
      <div style="font-size: 13px; color: #64748b; margin-top: 4px;">Issued: \${document.issue_date}</div>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin-bottom: 32px; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 18px 0;">
    <div>
      <div style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase;">Invoice To:</div>
      <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">\${customers.customer_name}</div>
      <div style="font-size: 13px; color: #64748b; margin-top: 2px;">\${customers.address}</div>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase;">Amount Due:</div>
      <div style="font-size: 26px; font-weight: 800; color: #0f172a; margin-top: 2px;">₹\${document.grand_total}</div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 32px;">
    <thead>
      <tr style="border-bottom: 2px solid #0f172a;">
        <th style="padding: 10px 0; text-align: left; font-size: 12px; color: #475569; text-transform: uppercase;">Item & Details</th>
        <th style="padding: 10px 0; text-align: right; font-size: 12px; color: #475569; text-transform: uppercase;">Qty</th>
        <th style="padding: 10px 0; text-align: right; font-size: 12px; color: #475569; text-transform: uppercase;">Rate</th>
        <th style="padding: 10px 0; text-align: right; font-size: 12px; color: #475569; text-transform: uppercase;">Total</th>
      </tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 12px 0;"><strong>\${lines.product_name}</strong><br/><small style="color: #64748b;">\${lines.description}</small></td>
        <td style="padding: 12px 0; text-align: right;">\${lines.quantity}</td>
        <td style="padding: 12px 0; text-align: right;">₹\${lines.unit_price}</td>
        <td style="padding: 12px 0; text-align: right; font-weight: 600;">₹\${lines.line_total}</td>
      </tr>
      {{/lines}}
    </tbody>
  </table>

  <div style="display: flex; justify-content: flex-end;">
    <div style="width: 280px; background: #f8fafc; padding: 18px; border-radius: 8px;">
      <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px;"><span>Subtotal:</span><span>₹\${document.subtotal}</span></div>
      <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px;"><span>Tax (GST):</span><span>₹\${document.tax_total}</span></div>
      <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: 700; color: #0f172a; border-top: 1px solid #e2e8f0; padding-top: 8px; margin-top: 8px;">
        <span>Total:</span><span>₹\${document.grand_total}</span>
      </div>
    </div>
  </div>
</div>`,
    content_css: `body { font-family: "Inter", sans-serif; color: #0f172a; }`,
  },
  {
    name: 'AKM Express Counter Slip (Thermal 80mm)',
    module_api_name: 'invoices',
    document_purpose: 'RECEIPT',
    page_size: 'THERMAL_80MM',
    orientation: 'PORTRAIT',
    content_html: `<div style="font-family: 'Courier New', Courier, monospace; width: 280px; margin: auto; padding: 8px; font-size: 12px; color: #000;">
  <div style="text-align: center; font-weight: bold; font-size: 15px;">\${company.legal_name}</div>
  <div style="text-align: center; font-size: 10px;">\${company.address_line1}, \${company.city}</div>
  <div style="text-align: center; font-size: 10px;">GSTIN: \${company.gstin}</div>
  <div style="text-align: center; margin: 4px 0;">================================</div>
  <div style="display: flex; justify-content: space-between;"><span>Bill: \${document.document_number}</span><span>\${document.issue_date}</span></div>
  <div style="text-align: center; margin: 4px 0;">--------------------------------</div>
  <table style="width: 100%; font-size: 11px;">
    {{#lines}}
    <tr>
      <td style="text-align: left;">\${lines.product_name}</td>
      <td style="text-align: right;">\${lines.quantity}</td>
      <td style="text-align: right;">₹\${lines.line_total}</td>
    </tr>
    {{/lines}}
  </table>
  <div style="text-align: center; margin: 4px 0;">--------------------------------</div>
  <div style="display: flex; justify-content: space-between; font-weight: bold;"><span>TOTAL:</span><span>₹\${document.grand_total}</span></div>
  <div style="text-align: center; margin: 4px 0;">================================</div>
  <div style="text-align: center; font-size: 10px; margin-top: 6px;">Thank you for shopping with us!</div>
</div>`,
    content_css: `body { font-family: "Courier New", Courier, monospace; width: 280px; margin: 0; padding: 8px; font-size: 12px; color: #000; }`,
  },
];

interface TemplateBuilderViewProps {
  token: string;
  companyId: string;
  permissions: string[];
}

export function TemplateBuilderView({ token, companyId, permissions }: TemplateBuilderViewProps) {
  const [activeTab, setActiveTab] = useState<'templates' | 'documents' | 'signatures'>('templates');

  // Templates state
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  // Template Detail Sub-tabs and Field Explorer states
  const [detailTab, setDetailTab] = useState<'preview' | 'fields' | 'versions'>('preview');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [fieldSearch, setFieldSearch] = useState('');
  const [fieldCategoryFilter, setFieldCategoryFilter] = useState<'ALL' | 'GIVEN_MODULE' | 'RELATED_MODULE' | 'GLOBAL'>('ALL');

  // Editor & Preview state
  const [isEditing, setIsEditing] = useState(false);
  const [customModules, setCustomModules] = useState<Array<{ id: string; api_name: string; label_singular: string; label_plural: string }>>([]);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTemplateForm, setNewTemplateForm] = useState({
    name: 'New Custom Template',
    description: '',
    module_api_name: 'invoices',
    document_purpose: 'INVOICE',
    page_size: 'A4',
    orientation: 'PORTRAIT',
    presetName: 'Swipe Clean Grid Invoice (Default)',
  });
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
  const isEditorDirty = !editorData.id || JSON.stringify(editorData) !== initialEditorSnapshot;
  const canSaveTemplate = isEditorDirty && editorData.name.trim() !== '';

  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewChecksum, setPreviewChecksum] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Merge fields palette
  const [mergeGroups, setMergeGroups] = useState<MergeFieldGroup[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);

  // Documents state
  const [documents, setDocuments] = useState<GeneratedDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<GeneratedDoc | null>(null);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docSnapshotHtml, setDocSnapshotHtml] = useState('');
  const [docSignoffs, setDocSignoffs] = useState<any[]>([]);

  // Sign-off modal state
  const [signModalOpen, setSignModalOpen] = useState(false);
  const [signConsent, setSignConsent] = useState(false);
  const [signingDoc, setSigningDoc] = useState(false);

  // Signatures state
  const [signatures, setSignatures] = useState<SignatureAsset[]>([]);
  const [loadingSigs, setLoadingSigs] = useState(false);
  const [showSigModal, setShowSigModal] = useState(false);
  const [newSigData, setNewSigData] = useState({
    title: '',
    signerName: '',
    signerDesignation: 'Authorized Representative',
    imageData: '',
    isDefault: false,
  });

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCopyToken = (tok: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(tok);
    }
    setCopiedToken(tok);
    notifySuccess(`Copied ${tok} to clipboard!`);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  // 1. Load templates
  const loadTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (moduleFilter) params.append('moduleApiName', moduleFilter);

      const res = await fetch(`/api/v1/templates?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to load templates');
      setTemplates(data.data || []);
      if (!selectedTemplate && data.data?.length > 0) {
        loadTemplateDetail(data.data[0].id);
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoadingTemplates(false);
    }
  };

  // 2. Load template details
  const loadTemplateDetail = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/templates/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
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

  // 3. Load merge fields
  const loadMergeFields = async (modName: string) => {
    setLoadingFields(true);
    try {
      const res = await fetch(`/api/v1/templates/merge-fields/${modName}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.data?.groups) {
        setMergeGroups(data.data.groups);
      }
    } catch (err: any) {
      console.error('Failed to load merge fields', err);
    } finally {
      setLoadingFields(false);
    }
  };

  // 4. Load live preview
  const loadPreview = async (templateId: string, customHtml?: string, customCss?: string) => {
    setPreviewLoading(true);
    try {
      const res = await fetch(`/api/v1/templates/${templateId}/preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setPreviewHtml(data.data.html);
        setPreviewChecksum(data.data.checksumSha256);
      }
    } catch (err: any) {
      console.error('Preview error', err);
    } finally {
      setPreviewLoading(false);
    }
  };

  // 5. Load generated documents
  const loadDocuments = async () => {
    setLoadingDocs(true);
    try {
      const res = await fetch('/api/v1/documents', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setDocuments(data.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoadingDocs(false);
    }
  };

  // 6. Load signature assets
  const loadSignatures = async () => {
    setLoadingSigs(true);
    try {
      const res = await fetch('/api/v1/signatures', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setSignatures(data.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoadingSigs(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'templates') loadTemplates();
    else if (activeTab === 'documents') loadDocuments();
    else if (activeTab === 'signatures') loadSignatures();
  }, [activeTab, companyId, moduleFilter]);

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

  const handleCreateNewTemplateFromModal = (e: React.FormEvent) => {
    e.preventDefault();
    const preset = DESIGN_PRESETS.find((p) => p.name === newTemplateForm.presetName) || DESIGN_PRESETS[0];
    const initial = {
      name: newTemplateForm.name.trim(),
      description: newTemplateForm.description.trim(),
      module_api_name: newTemplateForm.module_api_name,
      document_purpose: newTemplateForm.document_purpose,
      output_format: 'PDF',
      page_size: newTemplateForm.page_size,
      orientation: newTemplateForm.orientation,
      is_default: false,
      content_html: preset.content_html,
      content_css: preset.content_css,
      change_summary: 'Initial draft',
    };
    setEditorData(initial);
    setInitialEditorSnapshot('');
    setSelectedTemplate(null);
    setIsEditing(true);
    setShowNewModal(false);
    loadMergeFields(newTemplateForm.module_api_name);
  };

  // Handle save template
  const handleSaveTemplate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingTemplate(true);
    setErrorMessage(null);
    try {
      const url = editorData.id ? `/api/v1/templates/${editorData.id}` : '/api/v1/templates';
      const method = editorData.id ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editorData),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to save template');

      const msg = editorData.id ? 'Template version updated successfully.' : 'New template created successfully.';
      setSuccessMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setSuccessMessage(null), 4000);
      setIsEditing(false);
      loadTemplates();
      if (data.data?.id) loadTemplateDetail(data.data.id);
    } catch (err: any) {
      const errMsg = err.message || 'Failed to save template';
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to duplicate template');
      const msg = 'Template duplicated successfully.';
      setSuccessMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setSuccessMessage(null), 4000);
      loadTemplates();
    } catch (err: any) {
      const errMsg = err.message || 'Failed to duplicate template';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    }
  };

  // Issue test document
  const handleIssueTestDoc = async () => {
    if (!selectedTemplate) return;
    try {
      const docNum = `DOC-${Date.now().toString().slice(-6)}`;
      const res = await fetch('/api/v1/documents/render-jobs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          templateId: selectedTemplate.id,
          moduleApiName: selectedTemplate.module_api_name,
          documentNumber: docNum,
          documentPurpose: selectedTemplate.document_purpose,
          pageSize: selectedTemplate.page_size,
          outputFormat: selectedTemplate.output_format,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to issue document');
      setSuccessMessage(`Document ${docNum} generated with SHA-256 seal.`);
      setTimeout(() => setSuccessMessage(null), 4000);
      setActiveTab('documents');
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  // View document details
  const handleViewDoc = async (doc: GeneratedDoc) => {
    setSelectedDoc(doc);
    setDocModalOpen(true);
    try {
      const res = await fetch(`/api/v1/documents/${doc.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setDocSnapshotHtml(data.data.content_snapshot_html);
        setDocSignoffs(data.data.signoffs || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Perform sign-off
  const handleSignOffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !signConsent) return;
    setSigningDoc(true);
    try {
      const res = await fetch(`/api/v1/documents/${selectedDoc.id}/sign-off`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          consentText: 'I confirm that this document is accurate, reviewed, and approved.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Sign-off failed');

      setSuccessMessage('Document sign-off verified and bound to cryptographic checksum.');
      setTimeout(() => setSuccessMessage(null), 4000);
      setSignModalOpen(false);
      setSignConsent(false);
      handleViewDoc(selectedDoc);
      loadDocuments();
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setSigningDoc(false);
    }
  };

  // Add signature asset
  const handleCreateSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/signatures', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newSigData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to save signature');
      setSuccessMessage('Signature asset registered.');
      setTimeout(() => setSuccessMessage(null), 3000);
      setShowSigModal(false);
      setNewSigData({
        title: '',
        signerName: '',
        signerDesignation: 'Authorized Representative',
        imageData: '',
        isDefault: false,
      });
      loadSignatures();
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  // Module-wise templates grouping
  const moduleCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    templates.forEach((t) => {
      const m = t.module_api_name || 'invoices';
      counts[m] = (counts[m] || 0) + 1;
    });
    return counts;
  }, [templates]);

  const groupedTemplates = React.useMemo(() => {
    const groups: { moduleApiName: string; label: string; templates: DocumentTemplate[] }[] = [];
    const map = new Map<string, DocumentTemplate[]>();

    templates.forEach((tmpl) => {
      const mod = tmpl.module_api_name || 'invoices';
      if (!map.has(mod)) map.set(mod, []);
      map.get(mod)!.push(tmpl);
    });

    map.forEach((tmpls, modKey) => {
      let label = modKey.charAt(0).toUpperCase() + modKey.slice(1);
      if (modKey === 'invoices') label = 'Invoices';
      else if (modKey === 'customers') label = 'Customers';
      else if (modKey === 'products') label = 'Products';
      else if (modKey === 'vendors') label = 'Vendors';
      else if (modKey === 'quotations') label = 'Quotations';
      else if (modKey === 'payments') label = 'Payments';
      else if (modKey === 'accounts') label = 'Accounts';
      else if (modKey === 'orders') label = 'Orders';
      else {
        const custom = customModules.find((cm) => cm.api_name === modKey);
        if (custom) label = custom.label_plural || custom.label_singular || modKey;
      }
      groups.push({ moduleApiName: modKey, label, templates: tmpls });
    });

    return groups;
  }, [templates, customModules]);

  const tokenStats = React.useMemo(() => {
    let given = 0;
    let related = 0;
    let global = 0;
    mergeGroups.forEach((g) => {
      const cat = g.category || (g.name.includes('Company') || g.name.includes('User') || g.name.includes('Signature') ? 'GLOBAL' : g.name.includes('Line') || g.name.includes('Customer') ? 'RELATED_MODULE' : 'GIVEN_MODULE');
      if (cat === 'GIVEN_MODULE') given += g.tokens.length;
      else if (cat === 'RELATED_MODULE') related += g.tokens.length;
      else if (cat === 'GLOBAL') global += g.tokens.length;
    });
    return { given, related, global, total: given + related + global };
  }, [mergeGroups]);

  const categorizedGroups = React.useMemo(() => {
    const filterText = fieldSearch.toLowerCase().trim();

    return mergeGroups
      .map((g) => {
        const cat = g.category || (g.name.includes('Company') || g.name.includes('User') || g.name.includes('Signature') ? 'GLOBAL' : g.name.includes('Line') || g.name.includes('Customer') ? 'RELATED_MODULE' : 'GIVEN_MODULE');

        if (fieldCategoryFilter !== 'ALL' && cat !== fieldCategoryFilter) {
          return null;
        }

        const filteredTokens = g.tokens.filter(
          (t) =>
            !filterText ||
            t.token.toLowerCase().includes(filterText) ||
            t.label.toLowerCase().includes(filterText) ||
            t.example.toLowerCase().includes(filterText)
        );

        if (filterText && filteredTokens.length === 0) return null;

        return {
          ...g,
          category: cat,
          tokens: filteredTokens,
        };
      })
      .filter(Boolean) as MergeFieldGroup[];
  }, [mergeGroups, fieldCategoryFilter, fieldSearch]);

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-slate-500/10 text-slate-600 dark:text-slate-400 rounded-lg">
              <Printer className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Template Builder &amp; PDF Engine
            </h1>
            <Badge tone="outline" className="font-mono text-xs bg-slate-50 dark:bg-slate-950/40 text-slate-700 dark:text-slate-400 border-slate-200/60 dark:border-slate-800/40">
              Phase 6
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Dynamic document templates, safe token substitution, SHA-256 snapshot reproduction, and digital sign-offs.
          </p>
        </div>

        {/* Sub-tab navigation */}
        <div className="flex items-center gap-2 bg-muted/60 p-1 rounded-lg border border-border/60">
          <button
            onClick={() => { setActiveTab('templates'); setIsEditing(false); }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'templates'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Templates
          </button>
          <button
            onClick={() => setActiveTab('documents')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'documents'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileCheck className="h-3.5 w-3.5" />
            Issued Documents
          </button>
          <button
            onClick={() => setActiveTab('signatures')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'signatures'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            Signatures
          </button>
        </div>
      </div>

      {/* Alert Banners */}
      {successMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 px-4 py-3 rounded-lg text-sm flex items-center gap-2 animate-in fade-in shadow-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 px-4 py-3 rounded-lg text-sm flex items-center justify-between gap-2 animate-in fade-in shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="font-medium">{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: TEMPLATES BUILDER */}
      {activeTab === 'templates' && (
        !isEditing ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Module-Wise Template Catalog */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-primary" />
                    Module-Wise Templates
                  </h2>
                  <p className="text-[11px] text-muted-foreground">Categorized document templates by target module</p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setShowNewModal(true)}
                  className="h-8 gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Template
                </Button>
              </div>

              {/* Module Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setModuleFilter('')}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1 ${
                    moduleFilter === ''
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-muted/70 text-muted-foreground hover:text-foreground hover:bg-muted'
                  }`}
                >
                  <span>All</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${moduleFilter === '' ? 'bg-primary-foreground/20 text-white' : 'bg-background/80 text-muted-foreground'}`}>
                    {templates.length}
                  </span>
                </button>
                {Object.entries(moduleCounts).map(([modKey, cnt]) => {
                  const isSelected = moduleFilter === modKey;
                  const displayName = modKey.charAt(0).toUpperCase() + modKey.slice(1);
                  return (
                    <button
                      key={modKey}
                      type="button"
                      onClick={() => setModuleFilter(isSelected ? '' : modKey)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'bg-muted/70 text-muted-foreground hover:text-foreground hover:bg-muted'
                      }`}
                    >
                      <span>{displayName}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-primary-foreground/20 text-white' : 'bg-background/80 text-muted-foreground'}`}>
                        {cnt}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search filter */}
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadTemplates()}
                  placeholder="Search template name, description, or module..."
                  className="pl-8 h-8 text-xs font-medium"
                />
              </div>
            </div>

            <div className="space-y-4">
              {loadingTemplates ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading templates...</div>
              ) : templates.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl bg-muted/10">
                  No templates found for the selected module. Click &ldquo;Create Template&rdquo; to add one.
                </div>
              ) : (
                groupedTemplates
                  .filter((g) => !moduleFilter || g.moduleApiName === moduleFilter)
                  .map((group) => (
                    <div key={group.moduleApiName} className="space-y-2">
                      <div className="flex items-center justify-between px-1 pt-2 border-t border-border/40 first:border-t-0 first:pt-0">
                        <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                          <span className="w-2 h-2 rounded-full bg-primary" />
                          <span className="uppercase tracking-wider">{group.label} Module</span>
                        </div>
                        <Badge tone="neutral" className="text-[10px] px-2 py-0 font-semibold font-mono">
                          {group.templates.length} {group.templates.length === 1 ? 'template' : 'templates'}
                        </Badge>
                      </div>
                      <div className="space-y-2">
                        {group.templates.map((tmpl) => (
                          <div
                            key={tmpl.id}
                            onClick={() => {
                              setIsEditing(false);
                              loadTemplateDetail(tmpl.id);
                            }}
                            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                              selectedTemplate?.id === tmpl.id
                                ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary/20'
                                : 'border-border/60 hover:border-border hover:bg-muted/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="font-semibold text-xs sm:text-sm text-foreground flex items-center gap-1.5 truncate">
                                  <span className="truncate">{tmpl.name}</span>
                                  {tmpl.is_default && (
                                    <Badge tone="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 py-0 shrink-0 font-semibold">
                                      Default
                                    </Badge>
                                  )}
                                </div>
                                {tmpl.description ? (
                                  <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                                    {tmpl.description}
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-muted-foreground/60 italic">
                                    No description provided
                                  </p>
                                )}
                                <div className="flex items-center gap-2 text-[10px] text-muted-foreground pt-1">
                                  <span className="font-mono bg-muted/80 px-1.5 py-0.5 rounded font-semibold text-foreground/80">
                                    {tmpl.module_api_name}
                                  </span>
                                  <span>•</span>
                                  <span>{tmpl.page_size}</span>
                                  <span>•</span>
                                  <span>v{tmpl.version}</span>
                                </div>
                              </div>
                              <Badge tone="neutral" className="text-[10px] shrink-0 font-mono">
                                {tmpl.output_format}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>

          {/* Right Column: Template Detail & Field Explorer */}
          <div className="lg:col-span-7 space-y-4">
            {selectedTemplate ? (
              <div className="bg-card border border-border/70 rounded-xl overflow-hidden shadow-sm">
                {/* Header Actions */}
                <div className="p-4 border-b border-border/50 flex flex-wrap items-start justify-between gap-3 bg-muted/20">
                  <div className="space-y-1 max-w-md">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-base text-foreground">
                        {selectedTemplate.name}
                      </h3>
                      <Badge tone="neutral" className="text-[10px]">
                        v{selectedTemplate.version}
                      </Badge>
                      {selectedTemplate.is_default && (
                        <Badge tone="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 py-0">
                          Default Template
                        </Badge>
                      )}
                    </div>
                    {selectedTemplate.description && (
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {selectedTemplate.description}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-xs text-muted-foreground pt-0.5">
                      <span>Module: <strong className="text-foreground font-mono">{selectedTemplate.module_api_name}</strong></span>
                      <span>•</span>
                      <span>Size: <strong className="text-foreground">{selectedTemplate.page_size}</strong></span>
                      <span>•</span>
                      <span>Orientation: <strong className="text-foreground">{selectedTemplate.orientation}</strong></span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDuplicate(selectedTemplate.id)}
                      className="h-8 gap-1.5 text-xs font-semibold"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsEditing(true)}
                      className="h-8 gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/5 font-semibold"
                    >
                      <PenTool className="h-3.5 w-3.5" />
                      Open Studio Designer
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleIssueTestDoc}
                      className="h-8 gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Issue Test Doc
                    </Button>
                  </div>
                </div>

                {/* Sub-Tabs: Live Preview vs Merge Fields vs Versions */}
                <div className="flex items-center gap-4 border-b border-border/60 px-4 pt-2.5 bg-muted/10">
                  <button
                    type="button"
                    onClick={() => setDetailTab('preview')}
                    className={`pb-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-all ${
                      detailTab === 'preview'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Live Render Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('fields')}
                    className={`pb-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-all ${
                      detailTab === 'fields'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Tag className="h-3.5 w-3.5" />
                    <span>Merge Fields &amp; Tokens ({tokenStats.total})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('versions')}
                    className={`pb-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-all ${
                      detailTab === 'versions'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Revision History ({selectedTemplate.versions?.length || 1})</span>
                  </button>
                </div>

                {/* Tab 1: Live Render Preview */}
                {detailTab === 'preview' && (
                  <div className="p-4 bg-muted/10 space-y-2">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Eye className="h-3.5 w-3.5" />
                        <span>Live Render Output</span>
                        {previewChecksum && (
                          <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded text-foreground/80">
                            SHA-256: {previewChecksum.slice(0, 16)}...
                          </span>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => loadPreview(selectedTemplate.id)}
                        disabled={previewLoading}
                        className="h-7 text-xs gap-1"
                      >
                        <RefreshCw className={`h-3 w-3 ${previewLoading ? 'animate-spin' : ''}`} />
                        Refresh Preview
                      </Button>
                    </div>

                    <div className="border border-border/80 rounded-lg overflow-hidden bg-background shadow-inner">
                      <iframe
                        srcDoc={previewHtml}
                        title="Document Preview"
                        className="w-full h-[540px] border-none bg-white"
                        sandbox="allow-same-origin"
                      />
                    </div>
                  </div>
                )}

                {/* Tab 2: Categorized Merge Fields & Tokens Explorer */}
                {detailTab === 'fields' && (
                  <div className="p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/30 p-3 rounded-xl border border-border/60">
                      <div>
                        <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Tag className="h-4 w-4 text-primary" />
                          Field Token Explorer for {selectedTemplate.module_api_name}
                        </h4>
                        <p className="text-[11px] text-muted-foreground">
                          Click any token or copy button to copy it to clipboard for use in HTML/CSS templates.
                        </p>
                      </div>

                      {/* Category Quick Filter Pills */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFieldCategoryFilter('ALL')}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            fieldCategoryFilter === 'ALL'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          All ({tokenStats.total})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFieldCategoryFilter('GIVEN_MODULE')}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            fieldCategoryFilter === 'GIVEN_MODULE'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-muted text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Given Module ({tokenStats.given})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFieldCategoryFilter('RELATED_MODULE')}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            fieldCategoryFilter === 'RELATED_MODULE'
                              ? 'pill-active-theme'
                              : 'bg-muted text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Related Module ({tokenStats.related})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFieldCategoryFilter('GLOBAL')}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            fieldCategoryFilter === 'GLOBAL'
                              ? 'bg-purple-600 text-white'
                              : 'bg-muted text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Global Details ({tokenStats.global})
                        </button>
                      </div>
                    </div>

                    {/* Field search input */}
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" />
                      <Input
                        value={fieldSearch}
                        onChange={(e) => setFieldSearch(e.target.value)}
                        placeholder="Search tokens, labels, or sample values (e.g. subtotal, gstin, bank, tax)..."
                        className="pl-9 h-8 text-xs font-medium"
                      />
                    </div>

                    {/* Categorized Token Groups */}
                    <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                      {categorizedGroups.length === 0 ? (
                        <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl">
                          No merge fields match your filter &ldquo;{fieldSearch}&rdquo;.
                        </div>
                      ) : (
                        categorizedGroups.map((grp) => {
                          const catBadge =
                            grp.category === 'GIVEN_MODULE' ? (
                              <Badge tone="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                Given Module Field
                              </Badge>
                            ) : grp.category === 'RELATED_MODULE' ? (
                              <Badge tone="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                                Related Module Field
                              </Badge>
                            ) : (
                              <Badge tone="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800">
                                Global Detail
                              </Badge>
                            );

                          return (
                            <div key={grp.name} className="border border-border/60 rounded-xl p-3.5 bg-card space-y-2.5 shadow-2xs">
                              <div className="flex items-center justify-between border-b border-border/40 pb-2">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <h5 className="text-xs font-bold text-foreground">{grp.name}</h5>
                                    {catBadge}
                                  </div>
                                  {grp.description && (
                                    <p className="text-[11px] text-muted-foreground">{grp.description}</p>
                                  )}
                                </div>
                                <span className="text-[10px] font-semibold text-muted-foreground font-mono">
                                  {grp.tokens.length} fields
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {grp.tokens.map((tok) => {
                                  const isCopied = copiedToken === tok.token;
                                  return (
                                    <div
                                      key={tok.token}
                                      onClick={() => handleCopyToken(tok.token)}
                                      className="p-2.5 rounded-lg border border-border/60 hover:border-primary/50 bg-background/80 hover:bg-primary/5 transition-all cursor-pointer flex items-center justify-between group"
                                      title="Click to copy token"
                                    >
                                      <div className="min-w-0 pr-2 space-y-0.5">
                                        <div className="font-mono text-xs font-bold text-primary truncate flex items-center gap-1">
                                          <span>{tok.token}</span>
                                        </div>
                                        <div className="text-[11px] text-foreground font-medium truncate">
                                          {tok.label}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground truncate">
                                          Example: <span className="italic font-mono">{tok.example}</span>
                                        </div>
                                      </div>

                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className={`h-7 px-2 text-[10px] font-semibold shrink-0 gap-1 transition-all ${
                                          isCopied
                                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                            : 'text-muted-foreground group-hover:text-primary group-hover:bg-primary/10'
                                        }`}
                                      >
                                        {isCopied ? (
                                          <>
                                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                            <span>Copied!</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3 w-3" />
                                            <span>Copy</span>
                                          </>
                                        )}
                                      </Button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* Tab 3: Revision History */}
                {detailTab === 'versions' && (
                  <div className="p-4 space-y-3">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Immutable Version Log ({selectedTemplate.versions?.length || 1} versions recorded)
                    </div>
                    <div className="border border-border/60 rounded-xl overflow-hidden divide-y divide-border/60 bg-background">
                      {(selectedTemplate.versions && selectedTemplate.versions.length > 0) ? (
                        selectedTemplate.versions.map((ver) => (
                          <div key={ver.id} className="p-3 text-xs flex items-center justify-between">
                            <div className="space-y-0.5">
                              <div className="font-bold text-foreground flex items-center gap-2">
                                <span>Version {ver.version_number}</span>
                                {ver.version_number === selectedTemplate.version && (
                                  <Badge tone="neutral" className="text-[9px] py-0">Current</Badge>
                                )}
                              </div>
                              <p className="text-muted-foreground text-[11px]">{ver.change_summary || 'No summary provided'}</p>
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {new Date(ver.created_at).toLocaleString()}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="p-4 text-xs text-muted-foreground text-center">
                          Version 1 (Initial creation)
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-12 text-center text-sm text-muted-foreground border border-dashed rounded-xl bg-card">
                Select a template from the list or click &ldquo;Create Template&rdquo; to launch the designer.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* =========================================================================
           EXPANSIVE STUDIO MODE: Full-Width Rich Document Editor Studio
        ========================================================================= */
        <div className="space-y-4 animate-in fade-in">
            {/* Studio Navigation & Settings Bar */}
            <div className="bg-card border border-border/80 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                  className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
                >
                  ← All Templates
                </Button>
                <div className="h-5 w-[1px] bg-border" />
                <div className="flex items-center gap-2">
                  <Input
                    value={editorData.name}
                    onChange={(e) => setEditorData({ ...editorData, name: e.target.value })}
                    className="h-8 text-xs font-semibold w-56 bg-background"
                    placeholder="Template Name"
                  />
                  <div className="flex items-center gap-1.5 text-xs">
                    <label htmlFor="studio-module-dropdown" className="text-muted-foreground font-medium text-xs">
                      Module:
                    </label>
                    <select
                      id="studio-module-dropdown"
                      value={editorData.module_api_name}
                      onChange={(e) => {
                        const newMod = e.target.value;
                        setEditorData({ ...editorData, module_api_name: newMod });
                        loadMergeFields(newMod);
                      }}
                      className="h-8 px-2.5 rounded-md border border-input bg-background text-xs font-semibold text-foreground focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <optgroup label="System Modules">
                        <option value="invoices">Invoices</option>
                        <option value="customers">Customers</option>
                        <option value="products">Products</option>
                        <option value="payments">Payments</option>
                        <option value="accounts">Accounts</option>
                        <option value="orders">Orders</option>
                      </optgroup>
                      {customModules.length > 0 && (
                        <optgroup label="Custom Modules">
                          {customModules.map((cm) => (
                            <option key={cm.api_name} value={cm.api_name}>
                              {cm.label_plural || cm.api_name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </div>
              </div>

              {/* Layout Config Selectors & Presets */}
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={editorData.document_purpose}
                  onChange={(e) => setEditorData({ ...editorData, document_purpose: e.target.value })}
                  className="h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground"
                >
                  <option value="INVOICE">Tax Invoice</option>
                  <option value="QUOTATION">Quotation</option>
                  <option value="RECEIPT">Receipt</option>
                  <option value="PURCHASE_ORDER">Purchase Order</option>
                  <option value="CUSTOM">Custom Module</option>
                </select>

                <select
                  value={editorData.page_size}
                  onChange={(e) => setEditorData({ ...editorData, page_size: e.target.value })}
                  className="h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground font-mono"
                >
                  <option value="A4">A4 (210 x 297 mm)</option>
                  <option value="A5">A5 (148 x 210 mm)</option>
                  <option value="LETTER">Letter (8.5 x 11 in)</option>
                  <option value="THERMAL_80MM">Thermal 80mm Roll</option>
                  <option value="THERMAL_58MM">Thermal 58mm Roll</option>
                </select>

                <select
                  value={editorData.orientation}
                  onChange={(e) => setEditorData({ ...editorData, orientation: e.target.value })}
                  className="h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground"
                >
                  <option value="PORTRAIT">Portrait</option>
                  <option value="LANDSCAPE">Landscape</option>
                </select>

                {/* Preset Designs Inserter */}
                <select
                  onChange={(e) => {
                    const preset = DESIGN_PRESETS.find((p) => p.name === e.target.value);
                    if (preset) {
                      setEditorData({
                        ...editorData,
                        content_html: preset.content_html,
                        content_css: preset.content_css,
                        page_size: preset.page_size,
                        orientation: preset.orientation,
                        document_purpose: preset.document_purpose,
                      });
                      setSuccessMessage(`Loaded "${preset.name}" preset.`);
                      setTimeout(() => setSuccessMessage(null), 3000);
                    }
                  }}
                  defaultValue=""
                  className="h-8 px-2.5 rounded-md border border-primary/40 bg-primary/5 text-xs text-primary font-medium"
                >
                  <option value="" disabled>⚡ Load Preset Design...</option>
                  {DESIGN_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleSaveTemplate()}
                  disabled={savingTemplate || !canSaveTemplate}
                  className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {savingTemplate ? 'Saving...' : 'Save & Publish'}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                  className="h-8 text-xs"
                >
                  Cancel
                </Button>
              </div>
            </div>

            {/* Template Description & Revision Notes in Studio */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div className="bg-muted/30 border border-border/60 rounded-lg px-3 py-2 flex items-center gap-2">
                <span className="text-xs text-muted-foreground shrink-0 font-medium">Description:</span>
                <input
                  type="text"
                  value={editorData.description}
                  onChange={(e) => setEditorData({ ...editorData, description: e.target.value })}
                  placeholder="Describe template purpose, intended output, and design notes..."
                  className="w-full bg-transparent text-xs text-foreground outline-none"
                />
              </div>

              {editorData.id ? (
                <div className="bg-muted/30 border border-border/60 rounded-lg px-3 py-2 flex items-center gap-2">
                  <span className="text-xs text-muted-foreground shrink-0 font-medium">Revision Notes:</span>
                  <input
                    type="text"
                    value={editorData.change_summary}
                    onChange={(e) => setEditorData({ ...editorData, change_summary: e.target.value })}
                    placeholder="Describe your design updates (e.g. Added GST breakdown table and updated bank details)..."
                    className="w-full bg-transparent text-xs text-foreground outline-none"
                  />
                </div>
              ) : (
                <div className="bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 flex items-center gap-2 text-xs text-primary font-medium">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>Drafting new template for &ldquo;{editorData.module_api_name}&rdquo; module</span>
                </div>
              )}
            </div>

            {/* Rich Document Editor Studio Canvas */}
            <RichDocumentEditor
              initialHtml={editorData.content_html}
              initialCss={editorData.content_css}
              pageSize={editorData.page_size}
              orientation={editorData.orientation}
              mergeGroups={mergeGroups}
              onChange={(html, css) => {
                setEditorData((prev) => ({ ...prev, content_html: html, content_css: css }));
              }}
              onSave={() => handleSaveTemplate()}
              isSaving={savingTemplate}
            />
          </div>
        )
      )}

      {/* TAB 2: ISSUED DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Durable Document Snapshots ({documents.length})
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={loadDocuments}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3 w-3 ${loadingDocs ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          <div className="border border-border/70 rounded-xl overflow-hidden bg-card shadow-sm">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-muted/40 border-b border-border/70 text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Document #</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4">Template</th>
                  <th className="py-3 px-4">Integrity Seal (SHA-256)</th>
                  <th className="py-3 px-4">Sign-offs</th>
                  <th className="py-3 px-4">Generated At</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {loadingDocs ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-muted-foreground">
                      Loading documents...
                    </td>
                  </tr>
                ) : documents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-muted-foreground">
                      No documents generated yet.
                    </td>
                  </tr>
                ) : (
                  documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-foreground">
                        {doc.document_number}
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone="outline" className="text-xs">
                          {doc.document_purpose}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground text-xs">
                        {doc.template_name || doc.module_api_name}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                        <span className="bg-muted px-2 py-0.5 rounded text-[11px] text-foreground/80">
                          {doc.checksum_sha256.slice(0, 16)}...
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {Number(doc.signoff_count) > 0 ? (
                          <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-xs">
                            ✓ Signed ({doc.signoff_count})
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">Unsigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {new Date(doc.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewDoc(doc)}
                          className="h-7 text-xs"
                        >
                          View
                        </Button>
                        <a
                          href={`/api/v1/documents/${doc.id}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                        >
                          <Download className="h-3 w-3" />
                          PDF
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SIGNATURE ASSETS */}
      {activeTab === 'signatures' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-base text-foreground flex items-center gap-2">
                <PenTool className="h-4 w-4 text-primary" />
                Signatory Stamps &amp; Legal Sign-off Records
              </h3>
              <p className="text-xs text-muted-foreground">
                Manage registered authorized signatures used in commercial documents.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setShowSigModal(true)}
              className="h-8 gap-1.5 text-xs bg-primary text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Signature Asset
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {signatures.map((sig) => (
              <div
                key={sig.id}
                className="bg-card border border-border/70 rounded-xl p-4 space-y-3 shadow-sm relative"
              >
                {sig.is_default && (
                  <Badge className="absolute top-3 right-3 text-[10px] bg-primary text-primary-foreground">
                    Default Signatory
                  </Badge>
                )}
                <div>
                  <h4 className="font-semibold text-sm text-foreground">{sig.title}</h4>
                  <p className="text-xs text-muted-foreground">
                    {sig.signer_name} • {sig.signer_designation}
                  </p>
                </div>

                <div className="h-20 bg-muted/20 border border-border/50 rounded-lg flex items-center justify-center p-2">
                  <img src={sig.image_data} alt="Signature stamp" className="max-h-16" />
                </div>

                <div className="text-[11px] text-muted-foreground">
                  Registered: {new Date(sig.created_at).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DOCUMENT DETAIL MODAL */}
      {docModalOpen && selectedDoc && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b flex items-center justify-between bg-muted/20">
              <div>
                <h3 className="font-semibold text-base text-foreground flex items-center gap-2">
                  <FileCheck className="h-4 w-4 text-primary" />
                  Document Snapshot: {selectedDoc.document_number}
                </h3>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  <span className="font-mono bg-muted px-1.5 py-0.5 rounded text-[11px]">
                    SHA-256: {selectedDoc.checksum_sha256}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSignModalOpen(true);
                  }}
                  className="h-8 gap-1.5 text-xs"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Apply Sign-Off
                </Button>
                <a
                  href={`/api/v1/documents/${selectedDoc.id}/download`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs inline-flex items-center gap-1.5 font-medium hover:bg-primary/90"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </a>
                <button
                  onClick={() => setDocModalOpen(false)}
                  className="p-1 hover:bg-muted rounded text-muted-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Document Preview Frame */}
            <div className="p-4 flex-1 overflow-y-auto space-y-4">
              <div className="border rounded-lg overflow-hidden bg-white shadow-inner">
                <iframe
                  srcDoc={docSnapshotHtml}
                  title="Issued Document"
                  className="w-full h-[450px] border-none"
                  sandbox="allow-same-origin"
                />
              </div>

              {/* Signoffs Section */}
              {docSignoffs.length > 0 && (
                <div className="border border-emerald-500/30 bg-emerald-500/5 rounded-lg p-3 space-y-2">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Verified Digital Sign-Off Evidence ({docSignoffs.length})
                  </div>
                  {docSignoffs.map((s) => (
                    <div key={s.id} className="text-xs text-muted-foreground border-t border-emerald-500/20 pt-1.5 flex justify-between">
                      <div>
                        <strong>{s.signer_name}</strong> ({s.signoff_type}) • <em>"{s.consent_text}"</em>
                      </div>
                      <div className="font-mono text-[11px]">
                        {new Date(s.signed_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SIGN-OFF CONFIRMATION MODAL */}
      {signModalOpen && selectedDoc && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSignOffSubmit}
            className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-semibold text-base text-foreground flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Sign Document {selectedDoc.document_number}
              </h3>
              <button
                type="button"
                onClick={() => setSignModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              Applying your internal sign-off will cryptographically lock your name, timestamp, and IP to the SHA-256 hash of this immutable document.
            </p>

            <div className="p-3 bg-muted/30 border border-border/70 rounded-lg space-y-1">
              <div className="text-xs text-muted-foreground">Target Document SHA-256:</div>
              <div className="font-mono text-[11px] text-foreground break-all">
                {selectedDoc.checksum_sha256}
              </div>
            </div>

            <div className="flex items-start gap-2 pt-1">
              <input
                type="checkbox"
                id="consentCheck"
                checked={signConsent}
                onChange={(e) => setSignConsent(e.target.checked)}
                className="mt-0.5 rounded border-input"
                required
              />
              <label htmlFor="consentCheck" className="text-xs text-foreground cursor-pointer">
                I hereby confirm that this commercial document is verified, accurate, and approved for issuance.
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <Button
                type="submit"
                size="sm"
                disabled={!signConsent || signingDoc}
                className="h-8 text-xs bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {signingDoc ? 'Registering...' : 'Confirm & Sign Document'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSignModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE SIGNATURE ASSET MODAL */}
      {showSigModal && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSignature}
            className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-semibold text-base text-foreground flex items-center gap-2">
                <PenTool className="h-4 w-4 text-primary" />
                Register Signature Asset
              </h3>
              <button
                type="button"
                onClick={() => setShowSigModal(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Signatory Title</label>
                <Input
                  value={newSigData.title}
                  onChange={(e) => setNewSigData({ ...newSigData, title: e.target.value })}
                  placeholder="e.g. Managing Director Authorized Signatory"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Signer Full Name</label>
                <Input
                  value={newSigData.signerName}
                  onChange={(e) => setNewSigData({ ...newSigData, signerName: e.target.value })}
                  placeholder="e.g. Sundar Pichappa"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Designation</label>
                <Input
                  value={newSigData.signerDesignation}
                  onChange={(e) => setNewSigData({ ...newSigData, signerDesignation: e.target.value })}
                  placeholder="e.g. Managing Director"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Image Data (SVG or Data URL)</label>
                <textarea
                  value={newSigData.imageData}
                  onChange={(e) => setNewSigData({ ...newSigData, imageData: e.target.value })}
                  placeholder="data:image/svg+xml;utf8,<svg>...</svg>"
                  rows={4}
                  className="w-full text-xs font-mono p-2 border rounded-md bg-background text-foreground"
                  required
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="defaultSig"
                  checked={newSigData.isDefault}
                  onChange={(e) => setNewSigData({ ...newSigData, isDefault: e.target.checked })}
                  className="rounded border-input"
                />
                <label htmlFor="defaultSig" className="text-xs text-foreground cursor-pointer">
                  Set as default signature for documents
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <Button type="submit" size="sm" disabled={!newSigData.signerName.trim() || !newSigData.title.trim()} className="h-8 text-xs bg-primary text-primary-foreground">
                Save Signature
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowSigModal(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE NEW TEMPLATE (Dropdown module selection) */}
      {showNewModal && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleCreateNewTemplateFromModal}
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Plus className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-foreground">Create New Template</h3>
                  <p className="text-xs text-muted-foreground">Select module and layout presets to launch Studio</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-muted-foreground hover:text-foreground p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Template Name <span className="text-destructive">*</span>
                </label>
                <Input
                  required
                  placeholder="e.g. Sales Tax Invoice (A4)"
                  value={newTemplateForm.name}
                  onChange={(e) => setNewTemplateForm({ ...newTemplateForm, name: e.target.value })}
                  className="text-xs font-medium"
                />
              </div>

              {/* Module Selection Dropdown */}
              <div className="space-y-1">
                <label htmlFor="new-template-module-select" className="text-xs font-semibold text-foreground">
                  Target Module <span className="text-destructive">*</span>
                </label>
                <select
                  id="new-template-module-select"
                  required
                  value={newTemplateForm.module_api_name}
                  onChange={(e) => setNewTemplateForm({ ...newTemplateForm, module_api_name: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  <optgroup label="System Modules">
                    <option value="invoices">Invoices (Tax invoices, customer billing)</option>
                    <option value="customers">Customers (Party details &amp; addresses)</option>
                    <option value="products">Products (Catalog items, SKUs, rates)</option>
                    <option value="payments">Payments (Collections, UPI, settlements)</option>
                    <option value="accounts">Accounts (Ledgers, debtor balances)</option>
                    <option value="orders">Orders (Sales bookings &amp; fulfillment)</option>
                  </optgroup>
                  {customModules.length > 0 && (
                    <optgroup label="Custom Modules">
                      {customModules.map((cm) => (
                        <option key={cm.api_name} value={cm.api_name}>
                          {cm.label_plural} ({cm.api_name})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <p className="text-[11px] text-muted-foreground">The template will be mapped to this module's data records and merge tokens.</p>
              </div>

              {/* Description Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Description / Layout Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Clean tax invoice with GST breakdown, bank details and QR code..."
                  value={newTemplateForm.description}
                  onChange={(e) => setNewTemplateForm({ ...newTemplateForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:ring-2 focus:ring-primary outline-none resize-none leading-relaxed"
                />
                <p className="text-[11px] text-muted-foreground">Briefly explain what this template is for and how it will be used.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Document Purpose</label>
                  <select
                    value={newTemplateForm.document_purpose}
                    onChange={(e) => setNewTemplateForm({ ...newTemplateForm, document_purpose: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground cursor-pointer"
                  >
                    <option value="INVOICE">Tax Invoice</option>
                    <option value="QUOTATION">Quotation / Proforma</option>
                    <option value="RECEIPT">Payment Receipt</option>
                    <option value="PURCHASE_ORDER">Purchase Order</option>
                    <option value="CUSTOM">Custom Document</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Page Size &amp; Orientation</label>
                  <select
                    value={`${newTemplateForm.page_size}_${newTemplateForm.orientation}`}
                    onChange={(e) => {
                      const [sz, ori] = e.target.value.split('_');
                      setNewTemplateForm({ ...newTemplateForm, page_size: sz, orientation: ori });
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground font-mono cursor-pointer"
                  >
                    <option value="A4_PORTRAIT">A4 Portrait</option>
                    <option value="A4_LANDSCAPE">A4 Landscape</option>
                    <option value="A5_PORTRAIT">A5 Portrait</option>
                    <option value="LETTER_PORTRAIT">Letter (8.5x11 in)</option>
                    <option value="THERMAL_80MM_PORTRAIT">Thermal 80mm Roll</option>
                    <option value="THERMAL_58MM_PORTRAIT">Thermal 58mm Roll</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Starter Preset</label>
                <select
                  value={newTemplateForm.presetName}
                  onChange={(e) => setNewTemplateForm({ ...newTemplateForm, presetName: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground cursor-pointer"
                >
                  {DESIGN_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button type="submit" size="sm" disabled={!newTemplateForm.name.trim()} className="bg-primary text-primary-foreground font-semibold">
                Launch Studio Designer →
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowNewModal(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
