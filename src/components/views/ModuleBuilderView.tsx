import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { notifySuccess, notifyError } from '@/lib/notify';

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
  is_unique: boolean;
  default_value?: string;
  help_text?: string;
  display_order: number;
  min_value?: number;
  max_value?: number;
  min_length?: number;
  max_length?: number;
  lookup_target_module?: string;
  status: 'ACTIVE' | 'DEPRECATED' | 'ARCHIVED';
  options?: CustomFieldOption[];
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
  has_owner: boolean;
  has_auto_number: boolean;
  auto_number_prefix?: string;
  auto_number_width: number;
  has_timeline: boolean;
  has_attachments: boolean;
  field_count?: string | number;
  record_count?: string | number;
  fields?: CustomField[];
}

interface ModuleBuilderViewProps {
  token: string;
  companyId: string;
  permissions: string[];
}

const FIELD_TYPES = [
  { value: 'TEXT', label: 'Single-line Text', description: 'Titles, codes, tags (up to 255 chars)' },
  { value: 'LONG_TEXT', label: 'Long Text / Textarea', description: 'Descriptions, multi-line notes, memos' },
  { value: 'NUMBER', label: 'Integer Number', description: 'Whole counts, item quantities' },
  { value: 'DECIMAL', label: 'Decimal Number', description: 'Precise measurements, percentages' },
  { value: 'CURRENCY', label: 'Currency Amount (₹)', description: 'Rupees & paise with exact arithmetic' },
  { value: 'DATE', label: 'Date', description: 'Calendar date without time' },
  { value: 'DATETIME', label: 'Date & Time', description: 'Timestamp with time precision' },
  { value: 'BOOLEAN', label: 'Yes/No Checkbox', description: 'True/False binary switch' },
  { value: 'PICKLIST', label: 'Picklist / Dropdown', description: 'Select a single option from a predefined list' },
  { value: 'MULTI_SELECT', label: 'Multi-select Tags', description: 'Select multiple tags or categories' },
  { value: 'EMAIL', label: 'Email Address', description: 'Validated email format' },
  { value: 'PHONE', label: 'Phone Number', description: 'Validated international or mobile phone' },
  { value: 'URL', label: 'Web URL', description: 'Weblink or documentation URL' },
  { value: 'AUTO_NUMBER', label: 'Auto-increment Number', description: 'Sequential record numbering (e.g. REC-0001)' },
  { value: 'LOOKUP', label: 'Lookup Relationship', description: 'Reference another module (Customer, Product, etc.)' },
];

export function ModuleBuilderView({ token, companyId }: ModuleBuilderViewProps) {
  const [modules, setModules] = useState<CustomModule[]>([]);
  const [selectedModule, setSelectedModule] = useState<CustomModule | null>(null);
  const [activeTab, setActiveTab] = useState<'fields' | 'preview' | 'migration'>('fields');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // New Module Modal
  const [showModuleModal, setShowModuleModal] = useState(false);
  const [modSaving, setModSaving] = useState(false);
  const [moduleForm, setModuleForm] = useState({
    apiName: '',
    labelSingular: '',
    labelPlural: '',
    description: '',
    icon: 'Layers',
    hasAutoNumber: false,
    autoNumberPrefix: '',
  });

  // New Field Modal
  const [showFieldModal, setShowFieldModal] = useState(false);
  const [fieldSaving, setFieldSaving] = useState(false);
  const [fieldForm, setFieldForm] = useState({
    apiName: '',
    label: '',
    fieldType: 'TEXT',
    isRequired: false,
    isUnique: false,
    defaultValue: '',
    helpText: '',
    minValue: '',
    maxValue: '',
    lookupTargetModule: '',
    options: [{ label: '', value: '' }],
  });

  // Migration Preview State
  const [migrationFieldId, setMigrationFieldId] = useState<string>('');
  const [migrationTargetType, setMigrationTargetType] = useState<string>('LONG_TEXT');
  const [migrationResult, setMigrationResult] = useState<any>(null);
  const [migrationLoading, setMigrationLoading] = useState(false);

  // Form preview interactive state
  const [previewValues, setPreviewValues] = useState<Record<string, any>>({});

  const loadModules = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/v1/custom-modules', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to load custom modules');
      setModules(data.data || []);

      // If a module was already selected, refresh it
      if (selectedModule) {
        const refreshed = await fetchModuleDetails(selectedModule.api_name);
        if (refreshed) setSelectedModule(refreshed);
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchModuleDetails = async (idOrApiName: string) => {
    try {
      const res = await fetch(`/api/v1/custom-modules/${idOrApiName}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) return data.data;
      return null;
    } catch (err) {
      return null;
    }
  };

  useEffect(() => {
    loadModules();
  }, []);

  const handleSelectModule = async (mod: CustomModule) => {
    setLoading(true);
    try {
      const details = await fetchModuleDetails(mod.api_name);
      if (details) {
        setSelectedModule(details);
        // Reset preview form
        const defaults: Record<string, any> = {};
        details.fields?.forEach((f: CustomField) => {
          if (f.default_value) defaults[f.api_name] = f.default_value;
          else if (f.field_type === 'BOOLEAN') defaults[f.api_name] = false;
        });
        setPreviewValues(defaults);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setModSaving(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/v1/custom-modules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(moduleForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create module');

      setShowModuleModal(false);
      setModuleForm({
        apiName: '',
        labelSingular: '',
        labelPlural: '',
        description: '',
        icon: 'Layers',
        hasAutoNumber: false,
        autoNumberPrefix: '',
      });
      const msg = `Custom module '${data.data.label_singular}' created successfully.`;
      setSuccessMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setSuccessMessage(null), 3000);
      loadModules();
      handleSelectModule(data.data);
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setModSaving(false);
    }
  };

  const handleCreateField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedModule) return;
    setFieldSaving(true);
    setErrorMessage(null);
    try {
      // Filter out empty options for picklists
      const cleanOptions = fieldForm.options.filter((o) => o.label.trim() !== '');

      const payload = {
        apiName: fieldForm.apiName,
        label: fieldForm.label,
        fieldType: fieldForm.fieldType,
        isRequired: fieldForm.isRequired,
        isUnique: fieldForm.isUnique,
        defaultValue: fieldForm.defaultValue || undefined,
        helpText: fieldForm.helpText || undefined,
        minValue: fieldForm.minValue ? parseFloat(fieldForm.minValue) : undefined,
        maxValue: fieldForm.maxValue ? parseFloat(fieldForm.maxValue) : undefined,
        lookupTargetModule: fieldForm.lookupTargetModule || undefined,
        options: cleanOptions,
      };

      const res = await fetch(`/api/v1/custom-modules/${selectedModule.id}/fields`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to add field');

      setShowFieldModal(false);
      setFieldForm({
        apiName: '',
        label: '',
        fieldType: 'TEXT',
        isRequired: false,
        isUnique: false,
        defaultValue: '',
        helpText: '',
        minValue: '',
        maxValue: '',
        lookupTargetModule: '',
        options: [{ label: '', value: '' }],
      });
      const msg = `Field '${data.data.label}' added successfully.`;
      setSuccessMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setSuccessMessage(null), 3000);

      // Refresh module
      const refreshed = await fetchModuleDetails(selectedModule.id);
      if (refreshed) setSelectedModule(refreshed);
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setFieldSaving(false);
    }
  };

  const handleDeprecateField = async (fieldId: string, fieldLabel: string) => {
    if (!selectedModule || !confirm(`Deprecate field '${fieldLabel}'? This hides it from new records while preserving historical data.`)) return;
    try {
      const res = await fetch(`/api/v1/custom-modules/${selectedModule.id}/fields/${fieldId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to deprecate field');

      setSuccessMessage(`Field '${fieldLabel}' is now deprecated.`);
      setTimeout(() => setSuccessMessage(null), 3000);
      const refreshed = await fetchModuleDetails(selectedModule.id);
      if (refreshed) setSelectedModule(refreshed);
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  const handleRunMigrationPreview = async () => {
    if (!selectedModule || !migrationFieldId) return;
    setMigrationLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/v1/custom-modules/${selectedModule.id}/fields/${migrationFieldId}/preview-migration`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ targetType: migrationTargetType }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Preview error');
      setMigrationResult(data.data);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setMigrationLoading(false);
    }
  };

  const filteredModules = modules.filter(
    (m) =>
      search === '' ||
      m.label_singular.toLowerCase().includes(search.toLowerCase()) ||
      m.api_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Top Banner / Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 rounded-lg">
              <Cpu className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Custom Module Builder
            </h1>
            <Badge tone="outline" className="font-mono text-xs bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 border-cyan-200/60 dark:border-cyan-800/40">
              Phase 4
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Metadata-driven business schemas, dynamic typed fields, versioning, and migration compatibility previews.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedModule && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedModule(null)}
              className="gap-1.5"
            >
              ← Back to All Modules
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={loadModules}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button
            size="sm"
            onClick={() => setShowModuleModal(true)}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            New Module
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-sm px-4 py-3 rounded-xl animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive text-sm px-4 py-3 rounded-xl animate-in fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="ml-auto text-xs hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: MODULES DIRECTORY GRID (WHEN NO MODULE IS SELECTED) */}
      {!selectedModule && (
        <div className="space-y-5">
          {/* Search bar */}
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search custom modules by name or API slug..."
              className="pl-9 bg-card h-10 w-full"
            />
          </div>

          {filteredModules.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 bg-card border border-dashed border-border rounded-2xl text-center">
              <Layers className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <h3 className="font-semibold text-foreground">No custom modules found</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Create your first metadata-driven custom module (e.g. Quality Audits, Machinery Tracker, Batch Lots).
              </p>
              <Button size="sm" onClick={() => setShowModuleModal(true)} className="mt-4 gap-2">
                <Plus className="h-4 w-4" />
                Create Module
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredModules.map((mod) => (
                <div
                  key={mod.id}
                  onClick={() => handleSelectModule(mod)}
                  className="flex flex-col justify-between p-6 rounded-2xl border border-border bg-card hover:border-primary/50 hover:shadow-md transition-all cursor-pointer group space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                          <Cpu className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-bold text-foreground text-base group-hover:text-primary transition-colors">
                            {mod.label_plural}
                          </h3>
                          <span className="text-xs font-mono text-muted-foreground">/{mod.api_name}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Badge tone="neutral" size="sm" className="font-mono">
                          v{mod.version}
                        </Badge>
                        <Badge tone={mod.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm" dot>
                          {mod.status}
                        </Badge>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {mod.description || 'No description provided.'}
                    </p>

                    <div className="flex items-center gap-2 pt-2 border-t border-border/50 text-xs text-muted-foreground flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-muted font-medium">
                        {mod.field_count || 0} Dynamic Fields
                      </span>
                      {mod.has_auto_number && (
                        <span className="px-2 py-0.5 rounded-md bg-muted font-mono text-[11px]">
                          Prefix: {mod.auto_number_prefix}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/50 text-xs font-semibold text-primary group-hover:translate-x-0.5 transition-transform">
                    <span>Configure Schema &amp; Fields</span>
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: MODULE DETAIL & FIELD BUILDER WORKSPACE */}
      {selectedModule && (
        <div className="space-y-6">
          {/* Module Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Cpu className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-foreground">{selectedModule.label_plural}</h2>
                  <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                    api: {selectedModule.api_name}
                  </span>
                  <Badge tone="neutral" size="sm">Schema v{selectedModule.version}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{selectedModule.description}</p>
              </div>
            </div>

            {/* Sub-view switcher */}
            <div className="flex rounded-xl bg-muted p-1 border border-border self-start sm:self-center">
              <button
                onClick={() => setActiveTab('fields')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === 'fields'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                Field Schema ({selectedModule.fields?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('preview')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === 'preview'
                    ? 'bg-card text-foreground shadow-xs text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-primary" />
                Live Form Preview
              </button>
              <button
                onClick={() => {
                  setActiveTab('migration');
                  if (selectedModule.fields && selectedModule.fields.length > 0 && !migrationFieldId) {
                    setMigrationFieldId(selectedModule.fields[0].id);
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === 'migration'
                    ? 'bg-card text-foreground shadow-xs text-amber-500'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Migration Simulator
              </button>
            </div>
          </div>

          {/* TAB 1: FIELD SCHEMA TABLE */}
          {activeTab === 'fields' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-foreground">Custom Field Definitions</h3>
                  <p className="text-xs text-muted-foreground">Configured typed attributes for this custom business entity.</p>
                </div>

                <Button
                  size="sm"
                  onClick={() => setShowFieldModal(true)}
                  className="gap-2 bg-primary text-primary-foreground font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Add Custom Field
                </Button>
              </div>

              <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                      <tr>
                        <th className="py-3 px-4">Order</th>
                        <th className="py-3 px-4">Field Label &amp; Slug</th>
                        <th className="py-3 px-4">Field Type</th>
                        <th className="py-3 px-4">Constraints</th>
                        <th className="py-3 px-4">Options / Target</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {selectedModule.fields && selectedModule.fields.length > 0 ? (
                        selectedModule.fields.map((field) => (
                          <tr key={field.id} className="hover:bg-muted/20 transition-colors">
                            <td className="py-3 px-4 font-mono text-muted-foreground">{field.display_order}</td>
                            <td className="py-3 px-4">
                              <span className="font-semibold text-foreground block">{field.label}</span>
                              <span className="font-mono text-[11px] text-muted-foreground">api_name: {field.api_name}</span>
                            </td>
                            <td className="py-3 px-4">
                              <Badge tone="info" size="sm" className="font-mono">
                                {field.field_type}
                              </Badge>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {field.is_required && (
                                  <Badge tone="destructive" size="sm">Required</Badge>
                                )}
                                {field.is_unique && (
                                  <Badge tone="warning" size="sm">Unique</Badge>
                                )}
                                {!field.is_required && !field.is_unique && (
                                  <span className="text-muted-foreground">Optional</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {field.options && field.options.length > 0 ? (
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {field.options.length} options ({field.options.map((o) => o.label).slice(0, 2).join(', ')}...)
                                </span>
                              ) : field.lookup_target_module ? (
                                <span className="font-mono text-[11px] text-primary">
                                  → {field.lookup_target_module}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <Badge
                                tone={field.status === 'ACTIVE' ? 'success' : 'warning'}
                                size="sm"
                                dot
                              >
                                {field.status}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {field.status === 'ACTIVE' && (
                                <button
                                  onClick={() => handleDeprecateField(field.id, field.label)}
                                  className="text-xs font-semibold text-muted-foreground hover:text-destructive transition-colors"
                                  title="Deprecate field safely"
                                >
                                  Deprecate
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-muted-foreground">
                            No custom fields added yet. Click &quot;Add Custom Field&quot; to begin.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE FORM PREVIEW (LAYROPRO DYNAMIC FORM COMPONENT) */}
          {activeTab === 'preview' && (
            <div className="bg-card border border-border p-6 rounded-2xl shadow-xs space-y-6 max-w-2xl mx-auto animate-in fade-in">
              <div className="border-b border-border pb-4">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <Eye className="h-5 w-5" />
                  <span>Dynamic Form Render Preview</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  This form is dynamically generated directly from the database schema metadata for &apos;{selectedModule.label_singular}&apos;.
                </p>
              </div>

              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); alert('Metadata validation passed! Values: ' + JSON.stringify(previewValues, null, 2)); }}>
                {selectedModule.fields?.filter((f) => f.status === 'ACTIVE').map((field) => (
                  <div key={field.id} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                        <span>{field.label}</span>
                        {field.is_required && <span className="text-destructive">*</span>}
                        {field.is_unique && <span className="text-[10px] text-amber-500 font-mono">(unique)</span>}
                      </label>
                      <span className="text-[10px] font-mono text-muted-foreground">{field.field_type}</span>
                    </div>

                    {/* TEXT / LONG_TEXT / EMAIL / PHONE / URL */}
                    {['TEXT', 'EMAIL', 'PHONE', 'URL'].includes(field.field_type) && (
                      <Input
                        required={field.is_required}
                        placeholder={field.help_text || `Enter ${field.label.toLowerCase()}`}
                        value={previewValues[field.api_name] || ''}
                        onChange={(e) => setPreviewValues({ ...previewValues, [field.api_name]: e.target.value })}
                        className="bg-background text-xs"
                      />
                    )}

                    {field.field_type === 'LONG_TEXT' && (
                      <textarea
                        rows={3}
                        required={field.is_required}
                        placeholder={field.help_text || `Enter ${field.label.toLowerCase()}`}
                        value={previewValues[field.api_name] || ''}
                        onChange={(e) => setPreviewValues({ ...previewValues, [field.api_name]: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                      />
                    )}

                    {/* NUMBER / DECIMAL / CURRENCY */}
                    {['NUMBER', 'DECIMAL', 'CURRENCY'].includes(field.field_type) && (
                      <div className="relative">
                        {field.field_type === 'CURRENCY' && (
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">₹</span>
                        )}
                        <Input
                          type="number"
                          step={field.field_type === 'NUMBER' ? '1' : '0.01'}
                          required={field.is_required}
                          placeholder={field.field_type === 'CURRENCY' ? '0.00' : '0'}
                          value={previewValues[field.api_name] || ''}
                          onChange={(e) => setPreviewValues({ ...previewValues, [field.api_name]: e.target.value })}
                          className={`bg-background text-xs ${field.field_type === 'CURRENCY' ? 'pl-7' : ''}`}
                        />
                      </div>
                    )}

                    {/* DATE / DATETIME */}
                    {['DATE', 'DATETIME'].includes(field.field_type) && (
                      <Input
                        type={field.field_type === 'DATE' ? 'date' : 'datetime-local'}
                        required={field.is_required}
                        value={previewValues[field.api_name] || ''}
                        onChange={(e) => setPreviewValues({ ...previewValues, [field.api_name]: e.target.value })}
                        className="bg-background text-xs"
                      />
                    )}

                    {/* BOOLEAN */}
                    {field.field_type === 'BOOLEAN' && (
                      <label className="flex items-center gap-2 cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={!!previewValues[field.api_name]}
                          onChange={(e) => setPreviewValues({ ...previewValues, [field.api_name]: e.target.checked })}
                          className="h-4 w-4 rounded-sm border-border text-primary focus:ring-primary"
                        />
                        <span className="text-xs text-foreground font-medium">{field.help_text || `Enable ${field.label}`}</span>
                      </label>
                    )}

                    {/* PICKLIST */}
                    {field.field_type === 'PICKLIST' && (
                      <select
                        required={field.is_required}
                        value={previewValues[field.api_name] || ''}
                        onChange={(e) => setPreviewValues({ ...previewValues, [field.api_name]: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                      >
                        <option value="">-- Choose Option --</option>
                        {field.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {field.help_text && field.field_type !== 'BOOLEAN' && (
                      <p className="text-[11px] text-muted-foreground">{field.help_text}</p>
                    )}
                  </div>
                ))}

                <div className="pt-4 border-t border-border flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setPreviewValues({})}>
                    Clear Form
                  </Button>
                  <Button type="submit" size="sm" className="bg-primary text-primary-foreground font-semibold">
                    Test Form Validation
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: MIGRATION & TYPE COMPATIBILITY SIMULATOR */}
          {activeTab === 'migration' && (
            <div className="bg-card border border-border p-6 rounded-2xl shadow-xs space-y-6 max-w-2xl mx-auto animate-in fade-in">
              <div>
                <div className="flex items-center gap-2 text-amber-500 font-bold">
                  <Sparkles className="h-5 w-5" />
                  <span>Field Type Compatibility &amp; Migration Simulator</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Tests Section 7.4 of the Blueprint: Simulates field type conversions to verify safe widening and flag incompatible data loss risks prior to committing metadata changes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-muted/40 border border-border/50">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Select Field to Convert</label>
                  <select
                    value={migrationFieldId}
                    onChange={(e) => setMigrationFieldId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-xs text-foreground"
                  >
                    {selectedModule.fields?.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label} ({f.field_type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Target Type</label>
                  <select
                    value={migrationTargetType}
                    onChange={(e) => setMigrationTargetType(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-xs text-foreground"
                  >
                    {FIELD_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label} ({t.value})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button
                onClick={handleRunMigrationPreview}
                disabled={migrationLoading || !migrationFieldId}
                className="w-full bg-primary text-primary-foreground font-semibold gap-2"
              >
                <Sparkles className="h-4 w-4" />
                {migrationLoading ? 'Analyzing Conversion Compatibility...' : 'Run Compatibility Analysis'}
              </Button>

              {migrationResult && (
                <div
                  className={`p-5 rounded-xl border space-y-3 animate-in fade-in ${
                    migrationResult.isCompatible
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-destructive/10 border-destructive/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Badge tone={migrationResult.isCompatible ? 'success' : 'destructive'} size="md">
                      {migrationResult.isCompatible ? 'COMPATIBLE CONVERSION' : 'INCOMPATIBLE CONVERSION'}
                    </Badge>
                    <span className="text-xs font-mono font-bold text-foreground">
                      Strategy: {migrationResult.strategy}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-foreground">
                    {migrationResult.guidance}
                  </p>

                  <div className="pt-2 border-t border-border/40 text-[11px] font-mono text-muted-foreground flex justify-between">
                    <span>Field: {migrationResult.apiName} ({migrationResult.currentType} → {migrationResult.targetType})</span>
                    <span>Existing Rows Evaluated: {migrationResult.affectedRows}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: CREATE CUSTOM MODULE */}
      {showModuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">New Custom Module</h3>
                  <p className="text-xs text-muted-foreground">Define a new business object without modifying core database code.</p>
                </div>
              </div>
              <button onClick={() => setShowModuleModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3 py-2 rounded-lg">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleCreateModule} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    Singular Label <span className="text-destructive">*</span>
                  </label>
                  <Input
                    required
                    placeholder="e.g. Recipe Batch"
                    value={moduleForm.labelSingular}
                    onChange={(e) => {
                      const val = e.target.value;
                      const slug = val.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                      setModuleForm({
                        ...moduleForm,
                        labelSingular: val,
                        apiName: moduleForm.apiName || slug,
                        labelPlural: moduleForm.labelPlural || (val ? val + 'es' : ''),
                      });
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    Plural Label <span className="text-destructive">*</span>
                  </label>
                  <Input
                    required
                    placeholder="e.g. Recipe Batches"
                    value={moduleForm.labelPlural}
                    onChange={(e) => setModuleForm({ ...moduleForm, labelPlural: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  API Name (Slug) <span className="text-destructive">*</span>
                </label>
                <Input
                  required
                  placeholder="e.g. recipe_batches (lowercase, numbers, underscores)"
                  value={moduleForm.apiName}
                  onChange={(e) => setModuleForm({ ...moduleForm, apiName: e.target.value.toLowerCase() })}
                  className="font-mono text-xs"
                />
                <p className="text-[10px] text-muted-foreground">Stable programmatic identifier. Cannot be a SQL or system reserved keyword.</p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Description</label>
                <textarea
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                  placeholder="What business process does this module represent?"
                  value={moduleForm.description}
                  onChange={(e) => setModuleForm({ ...moduleForm, description: e.target.value })}
                />
              </div>

              <div className="p-3 rounded-xl bg-muted/40 border border-border/50 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={moduleForm.hasAutoNumber}
                    onChange={(e) => setModuleForm({ ...moduleForm, hasAutoNumber: e.target.checked })}
                    className="h-4 w-4 rounded-sm border-border text-primary"
                  />
                  <span className="text-xs font-semibold text-foreground">Enable Auto-Numbered Records</span>
                </label>

                {moduleForm.hasAutoNumber && (
                  <div className="pt-2">
                    <label className="text-[11px] text-muted-foreground">Record Prefix (e.g. BATCH- or EQ-):</label>
                    <Input
                      placeholder="e.g. BATCH-"
                      value={moduleForm.autoNumberPrefix}
                      onChange={(e) => setModuleForm({ ...moduleForm, autoNumberPrefix: e.target.value.toUpperCase() })}
                      className="font-mono text-xs mt-1"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button type="submit" disabled={modSaving || !moduleForm.labelSingular.trim()} className="bg-primary text-primary-foreground font-semibold">
                  {modSaving ? 'Creating...' : 'Create Module'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowModuleModal(false)} disabled={modSaving}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD CUSTOM FIELD */}
      {showFieldModal && selectedModule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-5 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Sliders className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Add Custom Field</h3>
                  <p className="text-xs text-muted-foreground">To module: {selectedModule.label_singular}</p>
                </div>
              </div>
              <button onClick={() => setShowFieldModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3 py-2 rounded-lg">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleCreateField} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    Field Label <span className="text-destructive">*</span>
                  </label>
                  <Input
                    required
                    placeholder="e.g. Motor Horsepower"
                    value={fieldForm.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      const slug = val.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                      setFieldForm({
                        ...fieldForm,
                        label: val,
                        apiName: fieldForm.apiName || slug,
                      });
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    API Slug <span className="text-destructive">*</span>
                  </label>
                  <Input
                    required
                    placeholder="e.g. motor_horsepower"
                    value={fieldForm.apiName}
                    onChange={(e) => setFieldForm({ ...fieldForm, apiName: e.target.value.toLowerCase() })}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Field Type <span className="text-destructive">*</span>
                </label>
                <select
                  value={fieldForm.fieldType}
                  onChange={(e) => setFieldForm({ ...fieldForm, fieldType: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-background text-xs text-foreground font-semibold"
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label} — {t.description}
                    </option>
                  ))}
                </select>
              </div>

              {/* LOOKUP TARGET MODULE SELECTION DROPDOWN */}
              {fieldForm.fieldType === 'LOOKUP' && (
                <div className="space-y-1.5 p-3 rounded-xl bg-primary/5 border border-primary/20">
                  <label htmlFor="lookup-target-module-dropdown" className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>Lookup Target Module (Dropdown) <span className="text-destructive">*</span></span>
                    <span className="text-[10px] text-muted-foreground">Reference module</span>
                  </label>
                  <select
                    id="lookup-target-module-dropdown"
                    required
                    value={fieldForm.lookupTargetModule}
                    onChange={(e) => setFieldForm({ ...fieldForm, lookupTargetModule: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    <option value="">-- Choose Module to Reference (Dropdown) --</option>
                    <optgroup label="System Modules">
                      <option value="customers">Customers</option>
                      <option value="products">Products</option>
                      <option value="invoices">Invoices</option>
                      <option value="payments">Payments</option>
                      <option value="accounts">Accounts</option>
                      <option value="orders">Orders</option>
                    </optgroup>
                    {modules.length > 0 && (
                      <optgroup label="Custom Modules">
                        {modules.map((m) => (
                          <option key={m.api_name} value={m.api_name}>
                            {m.label_plural} ({m.api_name})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <p className="text-[11px] text-muted-foreground">Select which system or custom module this field will link to.</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-muted/40 border border-border/50">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.isRequired}
                    onChange={(e) => setFieldForm({ ...fieldForm, isRequired: e.target.checked })}
                    className="h-4 w-4 rounded-sm border-border text-primary"
                  />
                  <span className="text-xs font-semibold text-foreground">Required Field</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.isUnique}
                    onChange={(e) => setFieldForm({ ...fieldForm, isUnique: e.target.checked })}
                    className="h-4 w-4 rounded-sm border-border text-primary"
                  />
                  <span className="text-xs font-semibold text-foreground">Unique Value</span>
                </label>
              </div>

              {/* PICKLIST OPTIONS BUILDER */}
              {['PICKLIST', 'MULTI_SELECT'].includes(fieldForm.fieldType) && (
                <div className="p-3 rounded-xl bg-muted/40 border border-border/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-foreground">Picklist Dropdown Options</label>
                    <button
                      type="button"
                      onClick={() => setFieldForm({ ...fieldForm, options: [...fieldForm.options, { label: '', value: '' }] })}
                      className="text-xs text-primary font-bold hover:underline"
                    >
                      + Add Option
                    </button>
                  </div>

                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {fieldForm.options.map((opt, idx) => (
                      <div key={idx} className="flex gap-2 items-center">
                        <Input
                          placeholder={`Option ${idx + 1} Label`}
                          value={opt.label}
                          onChange={(e) => {
                            const newOpts = [...fieldForm.options];
                            newOpts[idx].label = e.target.value;
                            newOpts[idx].value = e.target.value.toUpperCase().replace(/\s+/g, '_');
                            setFieldForm({ ...fieldForm, options: newOpts });
                          }}
                          className="text-xs"
                        />
                        {fieldForm.options.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const newOpts = fieldForm.options.filter((_, i) => i !== idx);
                              setFieldForm({ ...fieldForm, options: newOpts });
                            }}
                            className="p-1 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Help Text / Description</label>
                <Input
                  placeholder="Guidance displayed beneath the input in forms"
                  value={fieldForm.helpText}
                  onChange={(e) => setFieldForm({ ...fieldForm, helpText: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button type="submit" disabled={fieldSaving || !fieldForm.label.trim()} className="bg-primary text-primary-foreground font-semibold">
                  {fieldSaving ? 'Adding...' : 'Save Field'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowFieldModal(false)} disabled={fieldSaving}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
