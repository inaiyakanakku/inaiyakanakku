import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  Plus,
  Search,
  Settings2,
  Trash2,
  Edit2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Hash,
  Eye,
  Sliders,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Clock,
  Tag,
  Boxes,
  FileCode,
  X,
  Check,
  ChevronRight,
  HelpCircle,
  Type,
  AlignLeft,
  Mail,
  Phone,
  ListFilter,
  Tags,
  Calendar,
  IndianRupee,
  CheckSquare,
  Link2,
  Calculator,
  User,
  Paperclip,
  Image as ImageIcon,
  Sigma,
  CircleDot,
  Table as TableIcon,
  PlusSquare,
  GitBranch,
  MoreHorizontal,
  Home as HomeIcon,
  FolderKanban,
  LayoutTemplate,
  ToggleLeft,
  ToggleRight,
  Columns,
  Maximize2,
  Copy,
  ChevronDown,
  Info,
  ExternalLink,
  ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { notifySuccess, notifyError } from '@/lib/notify';

export type ModuleViewMode = 'create' | 'quick-create' | 'detail-view' | 'quick-view' | 'canvas-free-flow';

export interface CustomFieldOption {
  id?: string;
  label: string;
  value: string;
  displayOrder?: number;
  isDefault?: boolean;
}

export interface CustomField {
  id: string;
  api_name: string;
  label: string;
  field_type: string;
  is_required: boolean;
  is_unique?: boolean;
  default_value?: string;
  help_text?: string;
  display_order: number;
  colSpan?: 1 | 2;
  section?: string;
  status?: 'ACTIVE' | 'DEPRECATED' | 'ARCHIVED';
  options?: CustomFieldOption[];
}

export interface CustomSection {
  id: string;
  title: string;
  description?: string;
  isCollapsible?: boolean;
}

export interface SubformBlock {
  id: string;
  title: string;
  fields: { key: string; label: string; type: string; width?: string }[];
}

export interface CanvasSlot {
  id: string;
  widget: 'STAT_CARD' | 'KEY_VALUE' | 'ITEMS_TABLE' | 'BADGE' | 'CARD_PANEL' | 'TEXTAREA_BLOCK';
  title?: string;
  fieldKey?: string;
  colSpan?: number;
}

export interface CanvasRow {
  id: string;
  title: string;
  layout: '1-col' | '2-col' | '3-col' | 'asymmetric';
  slots: CanvasSlot[];
}

export interface CustomModule {
  id: string;
  api_name: string;
  label_singular: string;
  label_plural: string;
  description?: string;
  icon: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  version: number;
  shared_to?: string;
  last_modified?: string;
  last_modified_by?: string;
  avatar_url?: string;
  has_owner?: boolean;
  has_auto_number?: boolean;
  auto_number_prefix?: string;
  auto_number_width?: number;
  has_image?: boolean;
  has_timeline?: boolean;
  has_attachments?: boolean;
  field_count?: string | number;
  record_count?: string | number;
  fields?: CustomField[];
  sections?: CustomSection[];
  subforms?: SubformBlock[];
  canvasRows?: CanvasRow[];
}

interface ModuleBuilderViewProps {
  token: string;
  companyId: string;
  permissions?: string[];
}

// 23 field types in the left palette (matching Screenshot 2)
const PALETTE_FIELD_TYPES = [
  { type: 'SINGLE_LINE', label: 'Single Line', icon: Type, defaultLabel: 'Text Field' },
  { type: 'MULTI_LINE', label: 'Multi-Line', icon: AlignLeft, defaultLabel: 'Description' },
  { type: 'EMAIL', label: 'Email', icon: Mail, defaultLabel: 'Email' },
  { type: 'PHONE', label: 'Phone', icon: Phone, defaultLabel: 'Phone' },
  { type: 'PICK_LIST', label: 'Pick List', icon: ListFilter, defaultLabel: 'Select Option' },
  { type: 'MULTI_SELECT', label: 'Multi-Select', icon: Tags, defaultLabel: 'Tags' },
  { type: 'DATE', label: 'Date', icon: Calendar, defaultLabel: 'Date' },
  { type: 'DATE_TIME', label: 'Date/Time', icon: Clock, defaultLabel: 'Date & Time' },
  { type: 'NUMBER', label: 'Number', icon: Hash, defaultLabel: 'Quantity' },
  { type: 'AUTO_NUMBER', label: 'Auto-Number', icon: Hash, defaultLabel: 'Reference ID' },
  { type: 'CURRENCY', label: 'Currency', icon: IndianRupee, defaultLabel: 'Amount (₹)' },
  { type: 'DECIMAL', label: '.00 Decimal', icon: Hash, defaultLabel: 'Rate / Ratio' },
  { type: 'PERCENT', label: '% Percent', icon: Hash, defaultLabel: 'Discount %' },
  { type: 'LONG_INTEGER', label: '9.9 Long Integer', icon: Hash, defaultLabel: 'Long Number' },
  { type: 'CHECKBOX', label: 'Checkbox', icon: CheckSquare, defaultLabel: 'Opt-in / Active' },
  { type: 'URL', label: 'URL', icon: Link2, defaultLabel: 'Website / Link' },
  { type: 'LOOKUP', label: 'Lookup', icon: Search, defaultLabel: 'Related Customer' },
  { type: 'FORMULA', label: 'fx Formula', icon: Calculator, defaultLabel: 'Calculated Value' },
  { type: 'USER', label: 'User', icon: User, defaultLabel: 'Assigned User' },
  { type: 'FILE_UPLOAD', label: 'File Upload', icon: Paperclip, defaultLabel: 'Attachment' },
  { type: 'IMAGE_UPLOAD', label: 'Image Upload', icon: ImageIcon, defaultLabel: 'Photo' },
  { type: 'ROLLUP_SUMMARY', label: 'Rollup Summary', icon: Sigma, defaultLabel: 'Summary Total' },
  { type: 'RADIO_BUTTON', label: 'Radio Button', icon: CircleDot, defaultLabel: 'Radio Choice' },
];

export function ModuleBuilderView({ token, companyId }: ModuleBuilderViewProps) {
  // Modules list & active studio state
  const [modules, setModules] = useState<CustomModule[]>([]);
  const [selectedModule, setSelectedModule] = useState<CustomModule | null>(null);
  const [viewMode, setViewMode] = useState<ModuleViewMode>('create');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [isLivePreview, setIsLivePreview] = useState(false);

  // Studio editable state for the active module
  const [activeTitle, setActiveTitle] = useState('Untitled');
  const [hasImageUpload, setHasImageUpload] = useState(true);
  const [activeSections, setActiveSections] = useState<CustomSection[]>([
    { id: 'sec-main', title: 'Untitled Information' },
  ]);
  const [activeFields, setActiveFields] = useState<CustomField[]>([
    { id: 'f-1', api_name: 'untitled_name', label: 'Untitled Name', field_type: 'SINGLE_LINE', is_required: true, display_order: 1, colSpan: 1 },
    { id: 'f-2', api_name: 'untitled_owner', label: 'Untitled Owner', field_type: 'USER', is_required: false, display_order: 2, colSpan: 1 },
    { id: 'f-3', api_name: 'email', label: 'Email', field_type: 'EMAIL', is_required: false, display_order: 3, colSpan: 1 },
    { id: 'f-4', api_name: 'secondary_email', label: 'Secondary Email', field_type: 'EMAIL', is_required: false, display_order: 4, colSpan: 1 },
    { id: 'f-5', api_name: 'created_by', label: 'Created By', field_type: 'SINGLE_LINE', is_required: false, display_order: 5, colSpan: 1 },
    { id: 'f-6', api_name: 'modified_by', label: 'Modified By', field_type: 'SINGLE_LINE', is_required: false, display_order: 6, colSpan: 1 },
    { id: 'f-7', api_name: 'email_opt_out', label: 'Email Opt Out', field_type: 'CHECKBOX', is_required: false, display_order: 7, colSpan: 1 },
  ]);
  const [activeSubforms, setActiveSubforms] = useState<SubformBlock[]>([]);
  const [canvasRows, setCanvasRows] = useState<CanvasRow[]>([
    {
      id: 'row-1',
      title: 'Top Performance KPIs',
      layout: '3-col',
      slots: [
        { id: 'slot-1', widget: 'STAT_CARD', title: 'Active Items', fieldKey: 'active_count' },
        { id: 'slot-2', widget: 'STAT_CARD', title: 'SLA Compliance', fieldKey: 'sla_pct' },
        { id: 'slot-3', widget: 'BADGE', title: 'Status Lifecycle', fieldKey: 'status' },
      ],
    },
    {
      id: 'row-2',
      title: 'Primary Record Highlights',
      layout: '2-col',
      slots: [
        { id: 'slot-4', widget: 'KEY_VALUE', title: 'Essential Details', colSpan: 1 },
        { id: 'slot-5', widget: 'TEXTAREA_BLOCK', title: 'Internal Memos & Audit Notes', colSpan: 1 },
      ],
    },
    {
      id: 'row-3',
      title: 'Related Sub-Items & Activities',
      layout: '1-col',
      slots: [
        { id: 'slot-6', widget: 'ITEMS_TABLE', title: 'Line Items Subform' },
      ],
    },
  ]);

  // Module Studio snapshot & dirty tracking
  const [initialModuleSnapshot, setInitialModuleSnapshot] = useState<string>('');

  const currentModuleSnapshot = useMemo(() => JSON.stringify({
    title: activeTitle,
    hasImage: hasImageUpload,
    sections: activeSections,
    fields: activeFields,
    subforms: activeSubforms,
    canvasRows,
  }), [activeTitle, hasImageUpload, activeSections, activeFields, activeSubforms, canvasRows]);

  const isModuleDirty = Boolean(initialModuleSnapshot) && currentModuleSnapshot !== initialModuleSnapshot;

  // Modals & Menu Popovers
  const [fieldActionMenuId, setFieldActionMenuId] = useState<string | null>(null);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editFieldLabel, setEditFieldLabel] = useState('');

  // Default seed custom modules for billing & commercial operations
  const defaultDirectoryModules: CustomModule[] = useMemo(
    () => [
      {
        id: 'mod-contracts',
        api_name: 'vendor_contracts',
        label_singular: 'Vendor Contract',
        label_plural: 'Vendor Contracts',
        icon: 'FolderKanban',
        status: 'ACTIVE',
        version: 1,
        shared_to: 'All Profiles',
        last_modified: 'Oct 24, 2026',
        field_count: 8,
      },
      {
        id: 'mod-delivery-challans',
        api_name: 'delivery_challans',
        label_singular: 'Delivery Challan',
        label_plural: 'Delivery Challans',
        icon: 'FolderKanban',
        status: 'ACTIVE',
        version: 1,
        shared_to: 'All Profiles',
        last_modified: 'Oct 20, 2026',
        field_count: 10,
      },
    ],
    []
  );

  // Load modules from backend API
  const loadModules = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/custom-modules', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.data)) {
        const backendMods: CustomModule[] = data.data.map((m: any) => ({
          ...m,
          shared_to: m.shared_to || 'All Profiles',
          last_modified: m.updated_at ? new Date(m.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today',
        }));

        const merged = [...defaultDirectoryModules];
        backendMods.forEach((bm) => {
          if (!merged.some((m) => m.api_name === bm.api_name)) {
            merged.push(bm);
          }
        });
        setModules(merged);
      } else {
        setModules(defaultDirectoryModules);
      }
    } catch (err: any) {
      setModules(defaultDirectoryModules);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModules();
  }, []);

  // Filtered module list for View 1
  const filteredModules = useMemo(() => {
    return modules.filter((m) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        m.label_plural.toLowerCase().includes(q) ||
        m.label_singular.toLowerCase().includes(q) ||
        m.api_name.toLowerCase().includes(q)
      );
    });
  }, [modules, search]);

  // Open Studio for a specific module
  const handleOpenStudio = (mod: CustomModule) => {
    setSelectedModule(mod);
    const targetTitle = mod.label_singular || 'Untitled Module';
    setActiveTitle(targetTitle);
    setViewMode('create');

    // Populate active fields
    const initialFields: CustomField[] = (mod.fields && mod.fields.length > 0)
      ? mod.fields
      : [
          { id: 'f-1', api_name: `${mod.api_name}_name`, label: `${targetTitle} Name`, field_type: 'SINGLE_LINE', is_required: true, display_order: 1, colSpan: 1 },
          { id: 'f-2', api_name: `${mod.api_name}_owner`, label: `${targetTitle} Owner`, field_type: 'USER', is_required: false, display_order: 2, colSpan: 1 },
          { id: 'f-3', api_name: 'email', label: 'Email', field_type: 'EMAIL', is_required: false, display_order: 3, colSpan: 1 },
          { id: 'f-4', api_name: 'secondary_email', label: 'Secondary Email', field_type: 'EMAIL', is_required: false, display_order: 4, colSpan: 1 },
          { id: 'f-5', api_name: 'created_by', label: 'Created By', field_type: 'SINGLE_LINE', is_required: false, display_order: 5, colSpan: 1 },
          { id: 'f-6', api_name: 'modified_by', label: 'Modified By', field_type: 'SINGLE_LINE', is_required: false, display_order: 6, colSpan: 1 },
          { id: 'f-7', api_name: 'email_opt_out', label: 'Email Opt Out', field_type: 'CHECKBOX', is_required: false, display_order: 7, colSpan: 1 },
        ];
    setActiveFields(initialFields);

    const initialSections: CustomSection[] = [
      { id: 'sec-main', title: `${targetTitle} Information` },
    ];
    setActiveSections(initialSections);

    setInitialModuleSnapshot(JSON.stringify({
      title: targetTitle,
      hasImage: hasImageUpload,
      sections: initialSections,
      fields: initialFields,
      subforms: activeSubforms,
      canvasRows,
    }));
  };

  // Create New Module button action
  const handleCreateNewModule = () => {
    const newMod: CustomModule = {
      id: `mod-${Date.now()}`,
      api_name: `custom_module_${Math.floor(Math.random() * 1000)}`,
      label_singular: 'Untitled Module',
      label_plural: 'Untitled Modules',
      icon: 'FolderKanban',
      status: 'ACTIVE',
      version: 1,
      shared_to: 'All Profiles',
      last_modified: 'Just now',
    };
    handleOpenStudio(newMod);
  };

  // Toggle Module Status (iOS green switch in table)
  const handleToggleModuleStatus = async (mod: CustomModule, e: React.MouseEvent) => {
    e.stopPropagation();
    const newStatus = mod.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setModules((prev) =>
      prev.map((m) => (m.id === mod.id ? { ...m, status: newStatus } : m))
    );

    try {
      await fetch(`/api/v1/custom-modules/${mod.api_name}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      notifySuccess(`Status updated to ${newStatus}`);
    } catch (err) {
      // optimistic update retained for UI responsiveness
    }
  };

  // Add field from Left Palette
  const handleAddFieldFromPalette = (fieldDef: (typeof PALETTE_FIELD_TYPES)[0]) => {
    const nextIdx = activeFields.length + 1;
    const cleanSlug = fieldDef.label.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const newField: CustomField = {
      id: `f-${Date.now()}-${nextIdx}`,
      api_name: `${cleanSlug}_${nextIdx}`,
      label: `${activeTitle} ${fieldDef.defaultLabel}`,
      field_type: fieldDef.type,
      is_required: false,
      display_order: nextIdx,
      colSpan: 1,
    };
    setActiveFields((prev) => [...prev, newField]);
    notifySuccess(`Added field '${newField.label}'`);
  };

  // Add New Section
  const handleAddNewSection = () => {
    const nextSecIdx = activeSections.length + 1;
    const newSec: CustomSection = {
      id: `sec-${Date.now()}`,
      title: `${activeTitle} Details Section ${nextSecIdx}`,
    };
    setActiveSections((prev) => [...prev, newSec]);
    notifySuccess(`Added section '${newSec.title}'`);
  };

  // Add Subform
  const handleAddSubform = () => {
    const newSubform: SubformBlock = {
      id: `subform-${Date.now()}`,
      title: `${activeTitle} Line Items Subform`,
      fields: [
        { key: 'item_name', label: 'Item / Service', type: 'TEXT', width: '40%' },
        { key: 'quantity', label: 'Qty', type: 'NUMBER', width: '20%' },
        { key: 'rate', label: 'Unit Rate (₹)', type: 'CURRENCY', width: '20%' },
        { key: 'total', label: 'Total (₹)', type: 'CURRENCY', width: '20%' },
      ],
    };
    setActiveSubforms((prev) => [...prev, newSubform]);
    notifySuccess(`Subform '${newSubform.title}' added to canvas`);
  };

  // Field Actions
  const handleToggleMandatory = (fieldId: string) => {
    setActiveFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, is_required: !f.is_required } : f))
    );
    setFieldActionMenuId(null);
  };

  const handleToggleColSpan = (fieldId: string) => {
    setActiveFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, colSpan: f.colSpan === 2 ? 1 : 2 } : f))
    );
    setFieldActionMenuId(null);
  };

  const handleDeleteField = (fieldId: string) => {
    setActiveFields((prev) => prev.filter((f) => f.id !== fieldId));
    setFieldActionMenuId(null);
    notifySuccess('Field removed');
  };

  const handleStartRename = (field: CustomField) => {
    setEditingFieldId(field.id);
    setEditFieldLabel(field.label);
    setFieldActionMenuId(null);
  };

  const handleSaveRename = (fieldId: string) => {
    if (editFieldLabel.trim()) {
      setActiveFields((prev) =>
        prev.map((f) => (f.id === fieldId ? { ...f, label: editFieldLabel.trim() } : f))
      );
    }
    setEditingFieldId(null);
  };

  // Save Layout & Module
  const handleSaveModule = async (closeAfter: boolean = false) => {
    setSaving(true);
    try {
      const apiSlug = activeTitle.toLowerCase().replace(/[^a-z0-9]/g, '_').trim() || 'custom_module';
      const payload = {
        apiName: selectedModule?.api_name || apiSlug,
        labelSingular: activeTitle,
        labelPlural: activeTitle.endsWith('s') ? activeTitle : `${activeTitle}s`,
        description: `Configured in Module Studio with ${activeFields.length} dynamic fields.`,
        hasAutoNumber: true,
        autoNumberPrefix: activeTitle.substring(0, 3).toUpperCase(),
        fields: activeFields,
        sections: activeSections,
        subforms: activeSubforms,
        canvasRows,
      };

      // Persist to layouts API
      await fetch('/api/v1/layouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entityType: payload.apiName.toUpperCase(),
          layoutType: viewMode.toUpperCase().replace('-', '_'),
          fields: activeFields.map((f, idx) => ({
            key: f.api_name,
            label: f.label,
            type: f.field_type,
            required: f.is_required,
            visible: true,
            order: idx + 1,
            colSpan: f.colSpan || 1,
          })),
          sections: activeSections,
          canvasRows,
        }),
      });

      notifySuccess(`Module '${activeTitle}' layout saved successfully!`);
      setInitialModuleSnapshot(currentModuleSnapshot);

      if (closeAfter) {
        setSelectedModule(null);
        loadModules();
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to save layout');
    } finally {
      setSaving(false);
    }
  };

  // Helper icon renderer for field cards
  const renderFieldIcon = (fieldType: string) => {
    switch (fieldType) {
      case 'SINGLE_LINE':
        return <Type className="h-4 w-4 text-muted-foreground" />;
      case 'MULTI_LINE':
        return <AlignLeft className="h-4 w-4 text-muted-foreground" />;
      case 'EMAIL':
        return <Mail className="h-4 w-4 text-muted-foreground" />;
      case 'PHONE':
        return <Phone className="h-4 w-4 text-muted-foreground" />;
      case 'PICK_LIST':
        return <ListFilter className="h-4 w-4 text-muted-foreground" />;
      case 'MULTI_SELECT':
        return <Tags className="h-4 w-4 text-muted-foreground" />;
      case 'DATE':
        return <Calendar className="h-4 w-4 text-muted-foreground" />;
      case 'DATE_TIME':
        return <Clock className="h-4 w-4 text-muted-foreground" />;
      case 'NUMBER':
      case 'AUTO_NUMBER':
      case 'DECIMAL':
      case 'PERCENT':
      case 'LONG_INTEGER':
        return <Hash className="h-4 w-4 text-muted-foreground" />;
      case 'CURRENCY':
        return <IndianRupee className="h-4 w-4 text-muted-foreground" />;
      case 'CHECKBOX':
        return <CheckSquare className="h-4 w-4 text-muted-foreground" />;
      case 'URL':
        return <Link2 className="h-4 w-4 text-muted-foreground" />;
      case 'LOOKUP':
        return <Search className="h-4 w-4 text-muted-foreground" />;
      case 'FORMULA':
        return <Calculator className="h-4 w-4 text-muted-foreground" />;
      case 'USER':
        return <User className="h-4 w-4 text-muted-foreground" />;
      case 'FILE_UPLOAD':
        return <Paperclip className="h-4 w-4 text-muted-foreground" />;
      case 'IMAGE_UPLOAD':
        return <ImageIcon className="h-4 w-4 text-muted-foreground" />;
      case 'ROLLUP_SUMMARY':
        return <Sigma className="h-4 w-4 text-muted-foreground" />;
      case 'RADIO_BUTTON':
        return <CircleDot className="h-4 w-4 text-muted-foreground" />;
      default:
        return <Type className="h-4 w-4 text-muted-foreground" />;
    }
  };

  // -------------------------------------------------------------
  // VIEW 1: MODULES DIRECTORY TABLE
  // -------------------------------------------------------------
  if (!selectedModule) {
    return (
      <div className="flex-1 bg-background p-6 space-y-6 overflow-y-auto">
        {/* Top Action Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search custom modules..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-card border border-border rounded-lg shadow-2xs focus:outline-hidden focus:ring-1 focus:ring-primary text-foreground placeholder:text-muted-foreground"
              />
            </div>

            <span className="text-xs font-medium text-muted-foreground px-2 py-1 rounded-md bg-muted/60 border border-border/60">
              {filteredModules.length} {filteredModules.length === 1 ? 'Module' : 'Modules'}
            </span>
          </div>

          {/* Right Action Button */}
          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              onClick={handleCreateNewModule}
              className="btn-save flex items-center gap-1.5 px-4 py-2 text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create New Module</span>
            </button>
          </div>
        </div>

        {/* Modules Directory Table Card */}
        <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground bg-muted/30">
                  <th className="py-3.5 px-6">Module Name</th>
                  <th className="py-3.5 px-6">API Identifier</th>
                  <th className="py-3.5 px-6">Fields</th>
                  <th className="py-3.5 px-6">Shared To</th>
                  <th className="py-3.5 px-6">Last Modified</th>
                  <th className="py-3.5 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-xs">
                {filteredModules.map((mod) => (
                  <tr
                    key={mod.id}
                    onClick={() => handleOpenStudio(mod)}
                    className="hover:bg-muted/40 transition-colors cursor-pointer group"
                  >
                    {/* Module Name */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary group-hover:border-primary/40 transition-colors">
                          <FolderKanban className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="font-semibold text-foreground text-sm block">
                            {mod.label_plural}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {mod.label_singular}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* API Identifier */}
                    <td className="py-4 px-6">
                      <span className="font-mono text-xs text-muted-foreground px-2 py-0.5 rounded-md bg-muted/60 border border-border/60">
                        {mod.api_name}
                      </span>
                    </td>

                    {/* Fields Count */}
                    <td className="py-4 px-6 text-foreground">
                      <span className="font-medium text-xs">
                        {mod.fields?.length || mod.field_count || 8} fields
                      </span>
                    </td>

                    {/* Shared To */}
                    <td className="py-4 px-6 text-muted-foreground">
                      {mod.shared_to || 'All Profiles'}
                    </td>

                    {/* Last Modified */}
                    <td className="py-4 px-6 text-muted-foreground">
                      {mod.last_modified || 'Recently'}
                    </td>

                    {/* Status Toggle Switch */}
                    <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={(e) => handleToggleModuleStatus(mod, e)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                          mod.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            mod.status === 'ACTIVE' ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: MODULE STUDIO & MULTI-VIEW BUILDER
  // -------------------------------------------------------------
  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-foreground">
      {/* Top Header Bar matching Kanakku Pro theme */}
      <header className="h-13 bg-card text-foreground px-5 flex items-center justify-between shrink-0 border-b border-border shadow-2xs select-none">
        {/* Left: Editable Module Name & Custom Module Badge */}
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={activeTitle}
            onChange={(e) => setActiveTitle(e.target.value)}
            className="text-base font-bold bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-hidden text-foreground px-1 py-0.5 rounded-sm transition-all"
            placeholder="Untitled Module"
          />

          <span className="text-border">|</span>

          <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-primary/10 text-primary border border-primary/20">
            Custom Module
          </span>
        </div>

        {/* Center: 5 View Mode Tabs */}
        <nav className="flex items-center gap-6 h-full text-xs font-medium">
          {[
            { id: 'create', label: 'Create' },
            { id: 'quick-create', label: 'Quick Create' },
            { id: 'detail-view', label: 'Detail View' },
            { id: 'quick-view', label: 'Quick View' },
            { id: 'canvas-free-flow', label: 'Canvas Free Flow View' },
          ].map((tab) => {
            const isActive = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id as ModuleViewMode)}
                className={`h-full flex items-center border-b-2 transition-all cursor-pointer relative px-1 ${
                  isActive
                    ? 'border-primary text-primary font-semibold'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Help, Cancel, Save and Close, Save, Preview */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedModule(null)}
            className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground bg-muted/50 hover:bg-muted border border-border rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            onClick={() => handleSaveModule(true)}
            disabled={saving || !isModuleDirty}
            className="px-3 py-1.5 text-xs font-medium text-foreground bg-background hover:bg-muted border border-border rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
          >
            Save and Close
          </button>

          <button
            onClick={() => handleSaveModule(false)}
            disabled={saving || !isModuleDirty}
            className="btn-save flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Save</span>
          </button>

          <button
            onClick={() => setIsLivePreview(!isLivePreview)}
            title={isLivePreview ? 'Back to Editor Canvas' : 'Preview Interactive Form'}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isLivePreview
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background hover:bg-muted border-border text-muted-foreground hover:text-foreground shadow-2xs'
            }`}
          >
            <Eye className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Studio Body: Left Theme-Matching Palette + Center Canvas */}
      <div className="flex flex-1 overflow-hidden bg-background">
        {/* Left Palette: Clean, theme-aware, matches app design */}
        <aside className="w-68 sm:w-72 bg-card text-foreground border-r border-border flex flex-col shrink-0 overflow-y-auto select-none p-3 space-y-4">
          <div className="px-1 flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Field Types</span>
            <span className="text-[10.5px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">Click to add</span>
          </div>

          {/* 2-Column Grid of 23 Field Types */}
          <div className="grid grid-cols-2 gap-1.5">
            {PALETTE_FIELD_TYPES.map((field) => {
              const IconComp = field.icon;
              return (
                <button
                  key={field.type}
                  onClick={() => handleAddFieldFromPalette(field)}
                  className="flex items-center gap-2 p-2 rounded-lg bg-background hover:bg-muted/70 hover:border-primary/40 border border-border/80 text-left text-xs font-medium text-foreground transition-all cursor-pointer group shadow-2xs hover:shadow-xs"
                >
                  <IconComp className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" />
                  <span className="truncate">{field.label}</span>
                </button>
              );
            })}
          </div>

          {/* Action Buttons: Subform & New Section */}
          <div className="space-y-2 pt-2 border-t border-border">
            <button
              onClick={handleAddSubform}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-background hover:bg-muted border border-border text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-2xs"
            >
              <TableIcon className="h-3.5 w-3.5 text-primary" />
              <span>Subform</span>
            </button>

            <button
              onClick={handleAddNewSection}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-background hover:bg-muted border border-border text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-2xs"
            >
              <PlusSquare className="h-3.5 w-3.5 text-primary" />
              <span>NEW SECTION</span>
            </button>
          </div>

          {/* Collapsible Accordions: Components & Unused Items */}
          <div className="space-y-1 pt-2 border-t border-border text-xs">
            <details className="group">
              <summary className="flex items-center justify-between p-2 rounded-lg hover:bg-muted text-foreground font-medium cursor-pointer list-none">
                <span>Components</span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-open:rotate-90 transition-transform" />
              </summary>
              <div className="p-2 space-y-1 text-muted-foreground text-[11px]">
                <div className="p-1.5 rounded-md hover:bg-muted flex items-center gap-2 cursor-pointer">
                  <Columns className="h-3.5 w-3.5 text-primary" />
                  <span>2-Column Splitter</span>
                </div>
                <div className="p-1.5 rounded-md hover:bg-muted flex items-center gap-2 cursor-pointer">
                  <Info className="h-3.5 w-3.5 text-primary" />
                  <span>Callout Banner</span>
                </div>
              </div>
            </details>

            <details className="group">
              <summary className="flex items-center justify-between p-2 rounded-lg hover:bg-muted text-foreground font-medium cursor-pointer list-none">
                <span>Unused Items</span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-open:rotate-90 transition-transform" />
              </summary>
              <div className="p-2 text-muted-foreground text-[11px] italic">
                No unused fields in layout.
              </div>
            </details>
          </div>

          {/* Footer Count: Custom Fields Left */}
          <div className="mt-auto pt-3 border-t border-border text-[11px] text-muted-foreground font-medium flex items-center justify-between">
            <span>Custom Fields Limit</span>
            <span className="text-primary font-semibold">512 left</span>
          </div>
        </aside>

        {/* Center Canvas Area */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8 flex justify-center bg-muted/20">
          <div className="w-full max-w-4xl space-y-6">
            {/* VIEW MODE 1: CREATE VIEW */}
            {viewMode === 'create' && (
              <>
                {/* Top Action Header Card */}
                <div className="bg-card border border-border rounded-xl p-5 shadow-xs flex items-center justify-between">
                  <h2 className="text-base font-bold text-foreground">
                    Create {activeTitle}
                  </h2>

                  <div className="flex flex-col items-end gap-1.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedModule(null)}
                        className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground bg-muted/50 hover:bg-muted border border-border rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveModule(false)}
                        disabled={saving || !isModuleDirty}
                        className="px-3 py-1.5 text-xs font-medium text-foreground bg-background hover:bg-muted border border-border rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
                      >
                        Save and New
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveModule(false)}
                        disabled={saving || !isModuleDirty}
                        className="btn-save px-4 py-1.5 text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Save
                      </button>
                    </div>

                    <button
                      type="button"
                      className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>⇆ Manage Edit Page Buttons</span>
                    </button>
                  </div>
                </div>

                {/* Module Image Upload Card */}
                <div className="bg-card border border-border rounded-xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">
                      {activeTitle} Image
                    </h3>
                    <button
                      type="button"
                      onClick={() => setHasImageUpload(!hasImageUpload)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        hasImageUpload ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          hasImageUpload ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {hasImageUpload && (
                    <div className="relative h-24 w-24 rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center text-muted-foreground bg-muted/30 group">
                      <button
                        type="button"
                        className="absolute top-1 right-1 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                      <ImageIcon className="h-8 w-8 text-muted-foreground/60 group-hover:text-muted-foreground transition-colors" />
                    </div>
                  )}
                </div>

                {/* Main Information Section with 2-Column Fields */}
                {activeSections.map((sec) => (
                  <div
                    key={sec.id}
                    className="bg-card border border-border rounded-xl p-6 shadow-xs space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <h3 className="text-sm font-bold text-foreground">
                        {sec.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          const newName = prompt('Enter new section name:', sec.title);
                          if (newName) {
                            setActiveSections((prev) =>
                              prev.map((s) => (s.id === sec.id ? { ...s, title: newName } : s))
                            );
                          }
                        }}
                        className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* 2-Column Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {activeFields.map((field) => {
                        const isMandatory = field.is_required;
                        const isFullWidth = field.colSpan === 2;

                        return (
                          <div
                            key={field.id}
                            className={`relative bg-card hover:bg-muted/30 border rounded-lg p-3 flex items-center justify-between transition-all group shadow-2xs ${
                              isFullWidth ? 'md:col-span-2' : ''
                            } ${
                              isMandatory
                                ? 'border-border border-l-4 border-l-red-500'
                                : 'border-border'
                            }`}
                          >
                            {/* Field Icon & Label */}
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <div className="shrink-0">{renderFieldIcon(field.field_type)}</div>

                              {editingFieldId === field.id ? (
                                <input
                                  type="text"
                                  value={editFieldLabel}
                                  onChange={(e) => setEditFieldLabel(e.target.value)}
                                  onBlur={() => handleSaveRename(field.id)}
                                  onKeyDown={(e) => e.key === 'Enter' && handleSaveRename(field.id)}
                                  autoFocus
                                  className="text-xs font-medium text-foreground bg-muted px-2 py-1 rounded-sm border border-primary focus:outline-hidden"
                                />
                              ) : (
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="text-xs font-medium text-foreground truncate">
                                    {field.label}
                                  </span>
                                  {isMandatory && (
                                    <span className="text-red-500 text-xs font-bold leading-none">*</span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Options Button (...) */}
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setFieldActionMenuId(fieldActionMenuId === field.id ? null : field.id)
                                }
                                className="p-1 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>

                              {/* Dropdown Menu */}
                              {fieldActionMenuId === field.id && (
                                <div className="absolute right-0 top-full mt-1 w-44 bg-card border border-border rounded-lg shadow-lg py-1 z-30 text-xs animate-in fade-in">
                                  <button
                                    onClick={() => handleToggleMandatory(field.id)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between text-foreground cursor-pointer"
                                  >
                                    <span>{isMandatory ? 'Make Optional' : 'Mark Mandatory'}</span>
                                    {isMandatory && <Check className="h-3.5 w-3.5 text-red-500" />}
                                  </button>

                                  <button
                                    onClick={() => handleToggleColSpan(field.id)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-muted text-foreground cursor-pointer"
                                  >
                                    <span>{isFullWidth ? 'Half Width (1 Col)' : 'Full Width (2 Col)'}</span>
                                  </button>

                                  <button
                                    onClick={() => handleStartRename(field)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-muted text-foreground cursor-pointer"
                                  >
                                    <span>Rename Field</span>
                                  </button>

                                  <div className="border-t border-border my-1" />

                                  <button
                                    onClick={() => handleDeleteField(field.id)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-destructive/10 text-destructive flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Remove Field</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {/* Render Subforms if added */}
                {activeSubforms.map((subform) => (
                  <div
                    key={subform.id}
                    className="bg-card border border-border rounded-xl p-6 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <div className="flex items-center gap-2">
                        <TableIcon className="h-4 w-4 text-primary" />
                        <h3 className="text-sm font-bold text-foreground">
                          {subform.title}
                        </h3>
                      </div>
                      <button
                        onClick={() =>
                          setActiveSubforms((prev) => prev.filter((s) => s.id !== subform.id))
                        }
                        className="text-xs text-destructive hover:underline cursor-pointer"
                      >
                        Remove Subform
                      </button>
                    </div>

                    <div className="border border-border rounded-lg overflow-hidden text-xs">
                      <div className="bg-muted/40 grid grid-cols-4 font-semibold text-foreground p-2.5 border-b border-border">
                        {subform.fields.map((f) => (
                          <div key={f.key}>{f.label}</div>
                        ))}
                      </div>
                      <div className="p-3 text-muted-foreground text-center italic">
                        Subform rows dynamically entered by users during record creation.
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* VIEW MODE 2: QUICK CREATE VIEW */}
            {viewMode === 'quick-create' && (
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
                <div className="border-b border-border pb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-foreground">
                      Quick Create {activeTitle} Drawer
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Compact slide-over form preview for rapid record entry from anywhere in the app.
                    </p>
                  </div>
                  <Badge tone="neutral" size="sm">Drawer Preview</Badge>
                </div>

                <div className="max-w-md mx-auto bg-muted/20 border border-border rounded-xl p-5 space-y-4 shadow-md">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="font-bold text-xs text-foreground">
                      Quick Create: {activeTitle}
                    </span>
                    <X className="h-4 w-4 text-muted-foreground" />
                  </div>

                  <div className="space-y-3">
                    {activeFields
                      .filter((f) => f.is_required || f.display_order <= 5)
                      .map((field) => (
                        <div key={field.id} className="space-y-1">
                          <label className="text-[11px] font-semibold text-foreground flex items-center justify-between">
                            <span>{field.label}</span>
                            {field.is_required && <span className="text-red-500">*</span>}
                          </label>
                          <input
                            type="text"
                            placeholder={`Enter ${field.label.toLowerCase()}...`}
                            disabled
                            className="w-full text-xs p-2 bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground"
                          />
                        </div>
                      ))}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                    <button className="px-3 py-1.5 text-xs text-muted-foreground bg-background border border-border rounded-md hover:bg-muted cursor-pointer">
                      Cancel
                    </button>
                    <button className="btn-save px-3 py-1.5 text-xs rounded-md font-semibold cursor-pointer">
                      Save Record
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW MODE 3: DETAIL VIEW */}
            {viewMode === 'detail-view' && (
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
                {/* Header Banner */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-5">
                  <div className="flex items-center gap-3.5">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      <FolderKanban className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-foreground">
                          {activeTitle} Record Sample #001
                        </h2>
                        <Badge tone="success" size="sm" dot>Active</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Detailed 360-degree overview layout with field groups, subforms, and audit history.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-md hover:bg-muted text-foreground cursor-pointer">
                      Edit
                    </button>
                    <button className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-md hover:bg-muted text-foreground cursor-pointer">
                      Clone
                    </button>
                    <button className="btn-save px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer">
                      More Actions
                    </button>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-6 border-b border-border text-xs font-semibold text-muted-foreground pb-2">
                  <span className="text-primary border-b-2 border-primary pb-2 -mb-2 cursor-pointer font-bold">
                    Overview
                  </span>
                  <span className="hover:text-foreground cursor-pointer">Timeline</span>
                  <span className="hover:text-foreground cursor-pointer">Related Items</span>
                  <span className="hover:text-foreground cursor-pointer">Audit Log</span>
                </div>

                {/* 2-Column Key Value Display */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8 bg-muted/20 p-5 rounded-xl border border-border">
                  {activeFields.map((field) => (
                    <div key={field.id} className="flex flex-col space-y-1">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        {field.label}
                      </span>
                      <span className="text-xs font-medium text-foreground">
                        {field.field_type === 'EMAIL'
                          ? 'contact@example.com'
                          : field.field_type === 'PHONE'
                          ? '+91 98765 43210'
                          : field.field_type === 'CHECKBOX'
                          ? 'Yes (Opted In)'
                          : field.field_type === 'CURRENCY'
                          ? '₹ 45,000.00'
                          : field.field_type === 'DATE'
                          ? 'Oct 28, 2026'
                          : 'Sample Text Value'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW MODE 4: QUICK VIEW */}
            {viewMode === 'quick-view' && (
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
                <div className="border-b border-border pb-4">
                  <h2 className="text-base font-bold text-foreground">
                    Quick View Peek Card Layout
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    How records in this module appear when hovering or peeking from table lists.
                  </p>
                </div>

                <div className="max-w-md mx-auto bg-card border border-border rounded-xl p-5 shadow-xl space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600">
                      <FolderKanban className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">
                        {activeTitle} #1004
                      </h4>
                      <span className="text-xs text-muted-foreground">Created 2 hours ago</span>
                    </div>
                  </div>

                  <div className="divide-y divide-border text-xs">
                    {activeFields.slice(0, 5).map((f) => (
                      <div key={f.id} className="py-2 flex items-center justify-between">
                        <span className="text-muted-foreground">{f.label}</span>
                        <span className="font-semibold text-foreground">
                          Sample Entry
                        </span>
                      </div>
                    ))}
                  </div>

                  <button className="w-full btn-save py-2 font-semibold text-xs rounded-md shadow-xs transition-colors cursor-pointer">
                    Open Full Record
                  </button>
                </div>
              </div>
            )}

            {/* VIEW MODE 5: CANVAS FREE FLOW VIEW */}
            {viewMode === 'canvas-free-flow' && (
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-bold text-foreground">
                      Canvas Free Flow Visual Grid Designer
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Freely compose modular rows, multi-column slots, stat cards, and dynamic widgets.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const newRow: CanvasRow = {
                          id: `row-${Date.now()}`,
                          title: `Row ${canvasRows.length + 1}`,
                          layout: '2-col',
                          slots: [
                            { id: `s-${Date.now()}-1`, widget: 'STAT_CARD', title: 'New KPI Metric' },
                            { id: `s-${Date.now()}-2`, widget: 'KEY_VALUE', title: 'Record Highlights' },
                          ],
                        };
                        setCanvasRows((prev) => [...prev, newRow]);
                        notifySuccess('Added new canvas row');
                      }}
                      className="btn-save flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Row</span>
                    </button>
                  </div>
                </div>

                {/* Canvas Rows */}
                <div className="space-y-4">
                  {canvasRows.map((row, rIdx) => (
                    <div
                      key={row.id}
                      className="border border-border rounded-xl p-4 bg-muted/20 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-foreground">
                          Row {rIdx + 1}: {row.title} ({row.layout})
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={row.layout}
                            onChange={(e) => {
                              const newLayout = e.target.value as any;
                              setCanvasRows((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, layout: newLayout } : r))
                              );
                            }}
                            className="text-xs bg-background border border-border rounded-md px-2 py-1 text-foreground"
                          >
                            <option value="1-col">1 Column</option>
                            <option value="2-col">2 Columns (50/50)</option>
                            <option value="3-col">3 Columns (33/33/33)</option>
                            <option value="asymmetric">Asymmetric (66/33)</option>
                          </select>
                          <button
                            onClick={() =>
                              setCanvasRows((prev) => prev.filter((r) => r.id !== row.id))
                            }
                            className="text-destructive hover:opacity-80 p-1 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Slots */}
                      <div
                        className={`grid gap-3 ${
                          row.layout === '1-col'
                            ? 'grid-cols-1'
                            : row.layout === '3-col'
                            ? 'grid-cols-1 md:grid-cols-3'
                            : row.layout === 'asymmetric'
                            ? 'grid-cols-1 md:grid-cols-3'
                            : 'grid-cols-1 md:grid-cols-2'
                        }`}
                      >
                        {row.slots.map((slot, sIdx) => {
                          const isAsymWide = row.layout === 'asymmetric' && sIdx === 0;
                          return (
                            <div
                              key={slot.id}
                              className={`bg-card border border-border rounded-lg p-3.5 flex flex-col justify-between shadow-2xs ${
                                isAsymWide ? 'md:col-span-2' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between pb-2 border-b border-border text-xs">
                                <span className="font-semibold text-foreground">
                                  {slot.title || slot.widget}
                                </span>
                                <Badge tone="neutral" size="sm">{slot.widget}</Badge>
                              </div>

                              <div className="py-4 text-center text-xs text-muted-foreground">
                                {slot.widget === 'STAT_CARD' && (
                                  <div className="space-y-1">
                                    <div className="text-xl font-bold text-foreground">94.8%</div>
                                    <div className="text-[11px] text-emerald-600 font-medium">+4.2% this month</div>
                                  </div>
                                )}
                                {slot.widget === 'KEY_VALUE' && (
                                  <div className="text-left space-y-1">
                                    <div className="text-[11px] text-muted-foreground">Record ID: REC-9921</div>
                                    <div className="text-[11px] text-muted-foreground">Assignee: Operations Team</div>
                                  </div>
                                )}
                                {slot.widget === 'BADGE' && (
                                  <div className="flex justify-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-[11px] font-semibold border border-emerald-500/20">Active</span>
                                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-semibold border border-primary/20">Verified</span>
                                  </div>
                                )}
                                {slot.widget === 'ITEMS_TABLE' && (
                                  <div className="italic text-muted-foreground">Subform Data Table Slot</div>
                                )}
                                {slot.widget === 'TEXTAREA_BLOCK' && (
                                  <div className="italic text-muted-foreground">Rich Memos & Audit Notes Slot</div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
