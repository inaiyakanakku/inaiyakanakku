import React, { useState, useEffect } from 'react';
import {
  Boxes,
  Search,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Upload,
  Download,
  MessageSquare,
  Send,
  Calendar,
  X,
  Archive,
  RotateCcw,
  Tag,
  ArrowRight,
  Sliders,
  DollarSign,
  Layers,
  Cpu,
  ArrowLeft,
  Check,
  Settings,
  Edit,
  Trash2,
  FileSpreadsheet,
  ChevronDown,
  FileText,
  BellPlus,
  LayoutTemplate,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { exportToCSV, parseCSV, cn } from '@/lib/utils';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { DocumentSettingsModal } from '@/components/common/DocumentSettingsModal';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';
import { QuickEditField } from '@/components/common/QuickEditField';
import { RecordFieldRow } from '@/components/common/RecordFieldRow';
import { quickEditRecord } from '@/lib/quickEditApi';
import {
  validateEmailValue,
  validateIsoDateValue,
  validateNumberValue,
  validatePhoneValue,
  validateUrlValue,
} from '@/lib/fieldValidation';
import { formatAppDate, formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { FreeFlowCanvasRenderer, type FreeFlowCanvasViewDef } from '@/components/common/FreeFlowCanvasEditor';

export interface CustomRecord {
  id: string;
  record_number?: string;
  data: Record<string, any>;
  status: 'ACTIVE' | 'ARCHIVED';
  owner_id?: string;
  owner_name?: string;
  created_by?: string;
  creator_name?: string;
  comment_count?: string | number;
  created_at: string;
  updated_at: string;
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
  lookup_target_module?: string;
  options?: Array<{ label: string; value: string; isDefault?: boolean }>;
}

export interface CustomModule {
  id: string;
  api_name: string;
  label_singular: string;
  label_plural: string;
  icon?: string;
  version: number;
  has_auto_number: boolean;
  auto_number_prefix?: string;
}

export interface RecordComment {
  id: string;
  author_name?: string;
  author_email?: string;
  comment_text: string;
  created_at: string;
}

interface CustomRecordsViewProps {
  token: string;
  companyId: string;
  permissions: string[];
  initialModuleApi?: string;
  initialRecordId?: string;
  initialCreate?: boolean;
  initialEdit?: boolean;
  initialDelete?: boolean;
}

export function CustomRecordsView({
  token,
  companyId,
  permissions,
  initialModuleApi,
  initialRecordId,
  initialCreate,
  initialEdit,
  initialDelete,
}: CustomRecordsViewProps) {
  useUserDateTimePreferences();
  const [modules, setModules] = useState<CustomModule[]>([]);
  const [selectedModuleApi, setSelectedModuleApi] = useState<string>(initialModuleApi || '');
  const [fields, setFields] = useState<CustomField[]>([]);
  const [records, setRecords] = useState<CustomRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE'>('ACTIVE');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDocumentSettingsOpen, setIsDocumentSettingsOpen] = useState(false);

  // New/Edit Record Modal
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [savingRecord, setSavingRecord] = useState(false);

  const isRecordDirty = Object.values(formData).some(
    (v) => v !== undefined && v !== null && String(v).trim() !== ''
  );

  // Comments Drawer
  const [drawerRecord, setDrawerRecord] = useState<CustomRecord | null>(null);
  const [comments, setComments] = useState<RecordComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [commentsLoading, setCommentsLoading] = useState(false);

  const handleQuickEditCustomField = async (record: CustomRecord, field: CustomField, nextRaw: string) => {
    let parsedValue: any = nextRaw;
    const upperType = String(field.field_type || '').toUpperCase();
    if (upperType === 'BOOLEAN' || upperType === 'CHECKBOX') {
      parsedValue = nextRaw === 'true';
    } else if (['NUMBER', 'CURRENCY', 'DECIMAL', 'PERCENT', 'INTEGER', 'FLOAT'].includes(upperType)) {
      parsedValue = nextRaw.trim() === '' ? null : Number(nextRaw);
    } else if (upperType === 'DATE' || upperType === 'DATETIME') {
      parsedValue = nextRaw.trim() === '' ? null : nextRaw;
    }

    const updated = await quickEditRecord<CustomRecord>(
      `/api/v1/modules/${encodeURIComponent(selectedModuleApi)}/records/${record.id}`,
      token,
      companyId,
      { data: { [field.api_name]: parsedValue } }
    );
    setDrawerRecord((prev) => (prev && prev.id === record.id ? { ...prev, ...updated } : prev));
    setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, ...updated } : r)));
    notifySuccess(`${field.label} updated.`);
  };

  // Multi-select & Bulk operations
  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // Clear selections when module or status filter changes
  useEffect(() => {
    setSelectedRecordIds(new Set());
  }, [selectedModuleApi, statusFilter]);

  const {
    page: recPage,
    setPage: setRecPage,
    pageSize: recPageSize,
    setPageSize: setRecPageSize,
    pageCount: recPageCount,
    total: recTotal,
    paginatedItems: paginatedRecords,
  } = usePagination(records, `custom_${selectedModuleApi || 'records'}`);

  const toggleSelectRecord = (id: string) => {
    setSelectedRecordIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedRecords.map((r) => r.id);
    const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedRecordIds.has(id));
    setSelectedRecordIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedRecordIds.size === 0 || !selectedModuleApi) return;
    const ids = Array.from(selectedRecordIds);
    setBulkProcessing(true);
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/records/bulk-delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} record(s) to Recycle Bin.`);
      setSelectedRecordIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadModuleData();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedRecordIds.size === 0) return;
    const selected = records.filter((r) => selectedRecordIds.has(r.id));
    const rows = selected.map((r) => {
      const row: Record<string, any> = {
        'Record Number': r.record_number || r.id,
        Status: r.status,
        Created: r.created_at,
      };
      fields.forEach((f) => {
        row[f.label] = r.data[f.api_name] ?? '';
      });
      return row;
    });
    exportToCSV(`${selectedModuleApi || 'custom'}_selected_records.csv`, rows);
    notifySuccess(`Exported ${selected.length} records to CSV.`);
  };

  // Import Modal & Export
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importCsvText, setImportCsvText] = useState('');
  const [importJson, setImportJson] = useState('');
  const [parsedRows, setParsedRows] = useState<Record<string, any>[]>([]);
  const [isDryRun, setIsDryRun] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [canvasViews, setCanvasViews] = useState<FreeFlowCanvasViewDef[]>([]);
  const [activeCanvasViewId, setActiveCanvasViewId] = useState<string>('');
  const [canvasPreviewRecord, setCanvasPreviewRecord] = useState<CustomRecord | null>(null);

  // 1. Load active custom modules
  const loadModules = async () => {
    try {
      const res = await fetch('/api/v1/custom-modules', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.data && data.data.length > 0) {
        setModules(data.data);
        if (!selectedModuleApi) {
          const match = initialModuleApi
            ? data.data.find(
                (m: any) =>
                  m.api_name === initialModuleApi ||
                  String(m.id) === String(initialModuleApi) ||
                  String(m.org_record_id) === String(initialModuleApi) ||
                  String(m.public_id) === String(initialModuleApi)
              )
            : null;
          setSelectedModuleApi(match ? match.api_name : data.data[0].api_name);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadModules();
  }, []);

  useEffect(() => {
    if (initialModuleApi && initialModuleApi !== selectedModuleApi) {
      setSelectedModuleApi(initialModuleApi);
    }
  }, [initialModuleApi]);

  // 2. Load fields metadata & records when selected module changes
  const loadModuleData = async () => {
    if (!selectedModuleApi) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      // Fetch metadata & fields
      const metaRes = await fetch(`/api/v1/custom-modules/${selectedModuleApi}/metadata`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const metaData = await metaRes.json();
      if (!metaRes.ok) throw new Error(metaData.error?.message || 'Failed to load module schema');
      setFields(metaData.data.fields || []);

      // Fetch records
      const params = new URLSearchParams();
      params.append('status', 'ACTIVE');
      params.append('limit', '1000');
      if (search.trim()) params.append('search', search.trim());

      const recRes = await fetch(`/api/v1/modules/${selectedModuleApi}/records?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const recData = await recRes.json();
      if (!recRes.ok) throw new Error(recData.error?.message || 'Failed to load records');
      setRecords(recData.data || []);

      // Load saved free-flow Canvas Views for this module (non-blocking)
      fetch(`/api/v1/layouts?entityType=${encodeURIComponent(selectedModuleApi.toUpperCase())}&layoutType=CANVAS_VIEW`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          const settings = json?.data?.settings || {};
          if (Array.isArray(settings.canvasViews) && settings.canvasViews.length > 0) {
            setCanvasViews(settings.canvasViews);
            setActiveCanvasViewId(settings.activeCanvasViewId || settings.canvasViews[0].id);
          } else {
            setCanvasViews([]);
            setActiveCanvasViewId('');
          }
        })
        .catch(() => {
          setCanvasViews([]);
        });
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModuleData();
  }, [selectedModuleApi, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadModuleData();
  };

  const handleCloseRecordModal = () => {
    setShowRecordModal(false);
    setEditingRecordId(null);
    if (typeof window !== 'undefined' && selectedModuleApi) {
      window.history.replaceState({ tab: 'custom-records' }, '', `#/records/${selectedModuleApi}`);
    }
  };

  // Open modal for new record
  const handleOpenCreateModal = () => {
    const initial: Record<string, any> = {};
    fields.forEach((f) => {
      if (f.default_value) initial[f.api_name] = f.default_value;
      else if (f.field_type === 'BOOLEAN') initial[f.api_name] = false;
      else if (f.field_type === 'PICKLIST' && f.options && f.options.length > 0) {
        const def = f.options.find((o) => o.isDefault);
        if (def) initial[f.api_name] = def.value;
      }
    });
    setFormData(initial);
    setEditingRecordId(null);
    setShowRecordModal(true);
    if (typeof window !== 'undefined' && selectedModuleApi) {
      window.history.pushState({ tab: 'custom-records', isCreate: true }, '', `#/records/${selectedModuleApi}/create`);
    }
  };

  // Open modal for editing record
  const handleOpenEditModal = (rec: CustomRecord) => {
    setFormData({ ...rec.data });
    setEditingRecordId(rec.id);
    setShowRecordModal(true);
    if (typeof window !== 'undefined' && selectedModuleApi) {
      const targetId = (rec as any).org_record_id || rec.id;
      window.history.pushState({ tab: 'custom-records', recordId: targetId }, '', `#/records/${selectedModuleApi}/${targetId}/edit`);
    }
  };

  // Deep-linking sync on load / reload
  useEffect(() => {
    if (initialCreate && fields.length > 0 && !showRecordModal) {
      handleOpenCreateModal();
    }
  }, [initialCreate, fields.length]);

  useEffect(() => {
    if (initialEdit && initialRecordId && records.length > 0 && !showRecordModal) {
      const match = records.find(
        (r) =>
          String(r.id) === String(initialRecordId) ||
          String((r as any).org_record_id) === String(initialRecordId) ||
          String((r as any).public_id) === String(initialRecordId)
      );
      if (match) {
        handleOpenEditModal(match);
      } else if (token && selectedModuleApi) {
        fetch(`/api/v1/modules/${selectedModuleApi}/records/${initialRecordId}/edit`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) handleOpenEditModal(d.data);
          })
          .catch(() => {});
      }
    } else if (!initialEdit && initialRecordId && records.length > 0 && !drawerRecord) {
      const match = records.find(
        (r) =>
          String(r.id) === String(initialRecordId) ||
          String((r as any).org_record_id) === String(initialRecordId) ||
          String((r as any).public_id) === String(initialRecordId)
      );
      if (match) {
        openDrawer(match);
      } else if (token && selectedModuleApi) {
        fetch(`/api/v1/modules/${selectedModuleApi}/records/${initialRecordId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) openDrawer(d.data);
          })
          .catch(() => {});
      }
    }
  }, [initialEdit, initialRecordId, records.length]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first !== 'records' && first !== 'record' && first !== 'custom-records' && first !== 'custom-record') return;

      const mod = parts[1];
      if (!mod) return;
      if (mod !== selectedModuleApi) {
        setSelectedModuleApi(mod);
      }

      if (parts[2] === 'create' || parts[2] === 'new') {
        handleOpenCreateModal();
        setDrawerRecord(null);
      } else if (parts[2]) {
        const id = parts[2];
        const isEdit = parts[3] === 'edit' || window.location.hash.endsWith('/edit');
        const match = records.find(
          (r) =>
            String(r.id) === String(id) ||
            String((r as any).org_record_id) === String(id) ||
            String((r as any).public_id) === String(id)
        );
        if (match) {
          if (isEdit) {
            handleOpenEditModal(match);
            setDrawerRecord(null);
          } else {
            setShowRecordModal(false);
            openDrawer(match);
          }
        }
      } else {
        setShowRecordModal(false);
        setEditingRecordId(null);
        setDrawerRecord(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [records, selectedModuleApi]);

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const field of fields) {
      if (field.field_type === 'AUTO_NUMBER') continue;
      const rawVal = formData[field.api_name];
      const strVal = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();
      const upperType = String(field.field_type || '').toUpperCase();
      if (field.is_required && !strVal) {
        const msg = `${field.label} is required.`;
        setErrorMessage(msg);
        notifyError(msg);
        return;
      }
      if (!strVal) continue;
      let fieldErr: string | null = null;
      if (upperType === 'EMAIL') {
        fieldErr = validateEmailValue(strVal);
      } else if (upperType === 'PHONE') {
        fieldErr = validatePhoneValue(strVal);
      } else if (upperType === 'URL') {
        fieldErr = validateUrlValue(strVal);
      } else if (upperType === 'DATE' || upperType === 'DATETIME') {
        fieldErr = validateIsoDateValue(strVal, { label: field.label });
      } else if (['NUMBER', 'CURRENCY', 'DECIMAL', 'PERCENT', 'INTEGER', 'FLOAT'].includes(upperType)) {
        fieldErr = validateNumberValue(strVal, {
          min: field.min_value,
          max: field.max_value,
          label: field.label,
        });
      }
      if (fieldErr) {
        setErrorMessage(`${field.label}: ${fieldErr}`);
        notifyError(`${field.label}: ${fieldErr}`);
        return;
      }
    }
    setSavingRecord(true);
    setErrorMessage(null);
    try {
      const url = editingRecordId
        ? `/api/v1/modules/${selectedModuleApi}/records/${editingRecordId}/edit`
        : `/api/v1/modules/${selectedModuleApi}/records/create`;
      const method = editingRecordId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ data: formData }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to save record');

      if (data?.data) {
        setShowRecordModal(false);
        setEditingRecordId(null);
        openDrawer(data.data, true);
      } else {
        handleCloseRecordModal();
      }
      const msg = editingRecordId ? 'Record updated successfully.' : 'Record created successfully.';
      notifySuccess(msg);
      loadModuleData();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setSavingRecord(false);
    }
  };

  const handleArchive = async (id: string, recordNum?: string, skipConfirm = false) => {
    if (!skipConfirm && !(await appConfirm({ title: 'Delete Record', message: `Delete record ${recordNum || id} and move to Recycle Bin?`, confirmLabel: 'Move to Recycle Bin' }))) return;
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/records/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Delete error');
      const msg = 'Record moved to Recycle Bin.';
      notifySuccess(msg);
      loadModuleData();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    }
  };

  const handleRestore = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/records/${id}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Restore error');
      const msg = 'Record restored to active status.';
      notifySuccess(msg);
      loadModuleData();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    }
  };

  // Open comments drawer (Record View Mode)
  const openDrawer = async (rec: CustomRecord, replaceHistory = false) => {
    setDrawerRecord(rec);
    if (typeof window !== 'undefined' && selectedModuleApi) {
      const targetId = (rec as any).org_record_id || (rec as any).public_id || rec.id;
      const targetHash = `#/records/${selectedModuleApi}/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'custom-records', recordId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'custom-records', recordId: targetId }, '', targetHash);
      }
    }
    setCommentsLoading(true);
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/records/${rec.id}/comments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setComments(data.data || []);
    } finally {
      setCommentsLoading(false);
    }
  };

  const closeDrawer = () => {
    setDrawerRecord(null);
    if (typeof window !== 'undefined' && selectedModuleApi) {
      window.history.replaceState({ tab: 'custom-records' }, '', `#/records/${selectedModuleApi}`);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerRecord || !newComment.trim()) return;
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/records/${drawerRecord.id}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ commentText: newComment.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Comment error');
      setComments([...comments, data.data]);
      setNewComment('');
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  // Export records as CSV
  const handleExportCSV = async () => {
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/export?format=csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedModuleApi}_export_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        notifySuccess(`Exported records as CSV.`);
      } else {
        // Client-side fallback
        const rows = records.map((r) => {
          const row: Record<string, any> = {
            'Record Number': r.record_number || r.id,
            Status: r.status,
            'Created At': r.created_at,
          };
          fields.forEach((f) => {
            row[f.label || f.api_name] = r.data[f.api_name] ?? '';
          });
          return row;
        });
        exportToCSV(`${selectedModuleApi}_records.csv`, rows);
        notifySuccess(`Exported ${records.length} records to CSV.`);
      }
    } catch (e: any) {
      notifyError('CSV export failed');
    }
  };

  // Export records as JSON
  const handleExportJSON = async () => {
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/export?format=json`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedModuleApi}_export_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notifySuccess(`Exported records as JSON.`);
    } catch (e: any) {
      notifyError('JSON export failed');
    }
  };

  // Download sample CSV template
  const handleDownloadSampleTemplate = async () => {
    try {
      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/template`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedModuleApi}_sample_template.csv`;
        a.click();
        URL.revokeObjectURL(url);
        notifySuccess('Sample CSV template downloaded.');
      } else {
        // Fallback: client-side template generator
        const sampleRow: Record<string, any> = {};
        fields.forEach((f) => {
          sampleRow[f.label || f.api_name] = f.field_type === 'NUMBER' ? 100 : `Sample ${f.label}`;
        });
        exportToCSV(`${selectedModuleApi}_sample_template.csv`, [sampleRow]);
        notifySuccess('Sample CSV template downloaded.');
      }
    } catch {
      notifyError('Failed to download CSV template');
    }
  };

  // CSV text change & parse
  const handleCsvTextChange = (text: string) => {
    setImportCsvText(text);
    setImportResult(null);
    try {
      const rows = parseCSV(text);
      setParsedRows(rows);
    } catch {
      setParsedRows([]);
    }
  };

  // CSV file picker
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        handleCsvTextChange(text);
      }
    };
    reader.readAsText(file);
  };

  // Run Batch Import
  const handleRunImport = async () => {
    setImporting(true);
    setImportResult(null);
    setErrorMessage(null);
    try {
      let rowsToSend: any[] = [];
      if (importFormat === 'csv') {
        if (!parsedRows || parsedRows.length === 0) {
          throw new Error('Please upload a valid CSV file or paste CSV content with at least one data row.');
        }
        rowsToSend = parsedRows;
      } else {
        try {
          rowsToSend = JSON.parse(importJson);
        } catch (e) {
          throw new Error('Invalid JSON format. Please provide an array of JSON objects.');
        }
        if (!Array.isArray(rowsToSend)) {
          throw new Error('Import data must be a JSON array of objects.');
        }
      }

      const res = await fetch(`/api/v1/modules/${selectedModuleApi}/import-jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rows: rowsToSend, dryRun: isDryRun }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Import failed');

      setImportResult(data.data);
      if (!isDryRun && data.data.importedRows > 0) {
        notifySuccess(`Successfully imported ${data.data.importedRows} records!`);
        loadModuleData();
      } else if (isDryRun) {
        notifySuccess(`Validation complete: ${data.data.importedRows} valid, ${data.data.failedRows} failed.`);
      }
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const activeModule = modules.find((m) => m.api_name === selectedModuleApi);

  // Full-page Record Creator / Editor (NO POPUPS)
  if (showRecordModal) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-background pb-20">
        {/* Sticky Top Header Bar */}
        <div className="sticky top-0 z-30 bg-white dark:bg-card border-b border-slate-200 dark:border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCloseRecordModal}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-100 dark:hover:bg-muted transition-colors flex items-center gap-1 text-xs font-semibold"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to {activeModule?.label_plural || 'Records'}</span>
              </button>
              <div className="h-4 w-px bg-slate-200 dark:bg-border" />
              <div>
                <h1 className="text-base font-bold text-slate-900 dark:text-foreground flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-blue-600" />
                  {editingRecordId ? `Edit ${activeModule?.label_singular}` : `New ${activeModule?.label_singular}`}
                </h1>
                <p className="text-[11px] text-slate-400">
                  Populate dynamic attributes according to the schema definition
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveRecord}
                disabled={savingRecord || !isRecordDirty}
                className="btn-save h-8 px-4 font-semibold text-xs shadow-xs gap-1.5 cursor-pointer"
              >
                {savingRecord ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    Save Record <Check className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCloseRecordModal}
                disabled={savingRecord}
                className="h-8 text-xs font-semibold"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>

        {/* Full Page Body */}
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
          {errorMessage && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-600 text-xs px-4 py-3 rounded-xl animate-in fade-in">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSaveRecord} className="space-y-6">
            <div className="bg-white dark:bg-card border border-slate-200 dark:border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-border pb-3">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-blue-600" />
                  <h3 className="font-bold text-sm text-foreground">Record Attributes</h3>
                </div>
                <span className="text-[11px] text-rose-500 font-medium">* Required fields</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {fields.map((field) => (
                  <div key={field.id} className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                      <span>
                        {field.label} {field.is_required && <span className="text-rose-500">*</span>}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">{field.field_type}</span>
                    </label>

                    {/* Dynamic inputs */}
                    {['TEXT', 'EMAIL', 'PHONE', 'URL'].includes(field.field_type) && (
                      <Input
                        required={field.is_required}
                        placeholder={field.help_text || `Enter ${field.label.toLowerCase()}`}
                        value={formData[field.api_name] ?? ''}
                        onChange={(e) => setFormData({ ...formData, [field.api_name]: e.target.value })}
                        className="text-xs h-9"
                      />
                    )}

                    {field.field_type === 'LONG_TEXT' && (
                      <textarea
                        rows={3}
                        required={field.is_required}
                        placeholder={field.help_text || `Enter ${field.label.toLowerCase()}`}
                        value={formData[field.api_name] ?? ''}
                        onChange={(e) => setFormData({ ...formData, [field.api_name]: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-input bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                      />
                    )}

                    {['NUMBER', 'DECIMAL', 'CURRENCY'].includes(field.field_type) && (
                      <div className="relative">
                        {field.field_type === 'CURRENCY' && (
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">₹</span>
                        )}
                        <Input
                          type="number"
                          step={field.field_type === 'NUMBER' ? '1' : '0.01'}
                          required={field.is_required}
                          value={formData[field.api_name] ?? ''}
                          onChange={(e) => setFormData({ ...formData, [field.api_name]: e.target.value })}
                          className={`text-xs h-9 ${field.field_type === 'CURRENCY' ? 'pl-7' : ''}`}
                        />
                      </div>
                    )}

                    {['DATE', 'DATETIME'].includes(field.field_type) && (
                      <Input
                        type={field.field_type === 'DATE' ? 'date' : 'datetime-local'}
                        required={field.is_required}
                        value={formData[field.api_name] ?? ''}
                        onChange={(e) => setFormData({ ...formData, [field.api_name]: e.target.value })}
                        className="text-xs h-9"
                      />
                    )}

                    {field.field_type === 'BOOLEAN' && (
                      <label className="flex items-center gap-2 cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={!!formData[field.api_name]}
                          onChange={(e) => setFormData({ ...formData, [field.api_name]: e.target.checked })}
                          className="h-4 w-4 rounded-sm border-border text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-xs text-foreground font-medium">{field.help_text || `Enable ${field.label}`}</span>
                      </label>
                    )}

                    {field.field_type === 'PICKLIST' && (
                      <select
                        required={field.is_required}
                        value={formData[field.api_name] ?? ''}
                        onChange={(e) => setFormData({ ...formData, [field.api_name]: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="">-- Choose Option --</option>
                        {field.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {field.field_type === 'AUTO_NUMBER' && (
                      <Input
                        readOnly
                        value={
                          formData[field.api_name] ||
                          (editingRecordId
                            ? records.find((r) => r.id === editingRecordId)?.record_number || 'Auto-generated'
                            : `Auto-generated (${activeModule?.auto_number_prefix || 'REC-'}...)`)
                        }
                        className="text-xs h-9 font-mono bg-muted/50 text-muted-foreground cursor-not-allowed"
                      />
                    )}

                    {field.help_text && field.field_type !== 'BOOLEAN' && (
                      <p className="text-[10px] text-muted-foreground">{field.help_text}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Bar */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-border">
              <Button
                type="submit"
                disabled={savingRecord || !isRecordDirty}
                className="btn-save text-xs font-semibold px-5 cursor-pointer"
              >
                {savingRecord ? 'Saving...' : editingRecordId ? 'Update Record →' : 'Save Record →'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleCloseRecordModal}
                disabled={savingRecord}
                className="text-xs font-semibold"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Boxes className="h-6 w-6 text-primary" />
              Custom Records &amp; Operations
            </h1>
            <Badge tone="primary">Phase 5</Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Operate custom business entities with dynamic typed inputs, auto-numbering, timeline notes, and batch import jobs.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsDocumentSettingsOpen(true)}
            className="gap-1.5 text-xs font-semibold bg-white dark:bg-card border-slate-200 dark:border-border text-slate-700 dark:text-foreground hover:bg-slate-50 dark:hover:bg-muted shadow-2xs"
          >
            <Settings className="h-3.5 w-3.5 text-slate-500" />
            Document Settings
          </Button>

          {/* Export Records Dropdown */}
          <div className="relative inline-block text-left">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsExportMenuOpen((prev) => !prev)}
              className="gap-1.5 text-xs font-semibold bg-white dark:bg-card border-slate-200 dark:border-border text-slate-700 dark:text-foreground hover:bg-slate-50 dark:hover:bg-muted shadow-2xs"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              Export Records
              <ChevronDown className="h-3 w-3 opacity-60 ml-0.5" />
            </Button>
            {isExportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsExportMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-card border border-border shadow-xl z-50 py-1.5 animate-in fade-in zoom-in-95">
                  <button
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportCSV();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <span className="font-semibold block">Export as CSV</span>
                      <span className="text-[10px] text-muted-foreground">Spreadsheet format (.csv)</span>
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      handleExportJSON();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <Download className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <span className="font-semibold block">Export as JSON</span>
                      <span className="text-[10px] text-muted-foreground">Schema backup (.json)</span>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setImportFormat('csv');
              setImportCsvText('');
              setParsedRows([]);
              setImportResult(null);
              setErrorMessage(null);
              setShowImportModal(true);
            }}
            className="gap-1.5 text-xs font-semibold bg-white dark:bg-card border-slate-200 dark:border-border text-slate-700 dark:text-foreground hover:bg-slate-50 dark:hover:bg-muted shadow-2xs"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            Import Records
          </Button>

          <Button
            size="sm"
            onClick={handleOpenCreateModal}
            className="gap-2 bg-primary text-primary-foreground font-semibold"
          >
            <Plus className="h-4 w-4" />
            New {activeModule?.label_singular || 'Record'}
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

      {/* Module Selector Bar (Dropdown + Pills) */}
      <div className="flex flex-wrap items-center gap-3 pb-1">
        <div className="flex items-center gap-2">
          <label htmlFor="custom-records-module-dropdown" className="text-xs text-muted-foreground font-semibold uppercase tracking-wider shrink-0">
            Active Module:
          </label>
          <select
            id="custom-records-module-dropdown"
            value={selectedModuleApi}
            onChange={(e) => setSelectedModuleApi(e.target.value)}
            className="h-8 px-2.5 rounded-xl border border-border bg-background text-xs font-semibold text-foreground focus:ring-2 focus:ring-primary cursor-pointer"
          >
            {modules.map((m) => (
              <option key={m.id} value={m.api_name}>
                {m.label_plural} ({m.api_name})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {modules.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelectedModuleApi(m.api_name)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                selectedModuleApi === m.api_name
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-card border border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>{m.label_plural}</span>
              <span className="text-[10px] font-mono opacity-80">v{m.version}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-card border border-border p-3 rounded-2xl shadow-xs">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${activeModule?.label_plural || 'records'} by number or attributes...`}
            className="pl-9 bg-background h-10 w-full text-xs"
          />
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground shadow-xs">
            Active ({records.length})
          </span>

          <Button variant="outline" size="sm" onClick={loadModuleData} disabled={loading} className="gap-1 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Records Table */}
      {loading && records.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card border border-border rounded-2xl">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mb-3" />
          <p className="text-sm text-muted-foreground">Loading records...</p>
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card border border-dashed border-border rounded-2xl text-center">
          <Boxes className="h-12 w-12 text-muted-foreground/30 mb-3" />
          <h3 className="font-semibold text-foreground">No records found</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            {search ? `No record matched "${search}".` : `Add your first ${activeModule?.label_singular || 'record'} or import a batch.`}
          </p>
          <Button size="sm" onClick={handleOpenCreateModal} className="mt-4 gap-2">
            <Plus className="h-4 w-4" />
            Add First {activeModule?.label_singular || 'Record'}
          </Button>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <Checkbox
                      checked={
                        paginatedRecords.length > 0 && paginatedRecords.every((r) => selectedRecordIds.has(r.id))
                          ? true
                          : paginatedRecords.some((r) => selectedRecordIds.has(r.id))
                          ? 'indeterminate'
                          : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all records on page"
                    />
                  </th>
                  <th className="py-3 px-4">Record #</th>
                  {fields.slice(0, 4).map((f) => (
                    <th key={f.id} className="py-3 px-4">{f.label}</th>
                  ))}
                  <th className="py-3 px-4">Timeline</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {paginatedRecords.map((rec) => {
                  const isSelected = selectedRecordIds.has(rec.id);
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => openDrawer(rec)}
                      className={cn(
                        'hover:bg-muted/20 transition-colors cursor-pointer',
                        isSelected && 'bg-primary/5 dark:bg-primary/10'
                      )}
                    >
                      <td className="py-3 px-4 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectRecord(rec.id)}
                          aria-label={`Select record ${rec.record_number || rec.id}`}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-foreground bg-muted px-2 py-0.5 rounded-md">
                          {rec.record_number || rec.id.slice(0, 8)}
                        </span>
                      </td>

                    {fields.slice(0, 4).map((f) => {
                      const val = rec.data[f.api_name];
                      return (
                        <td key={f.id} className="py-3 px-4">
                          {val === undefined || val === null || val === '' ? (
                            <span className="text-muted-foreground">—</span>
                          ) : f.field_type === 'CURRENCY' ? (
                            <span className="font-mono font-semibold text-foreground">
                              ₹{Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          ) : f.field_type === 'PICKLIST' ? (
                            <Badge tone="info" size="sm">
                              {f.options?.find((o) => o.value === String(val))?.label || String(val)}
                            </Badge>
                          ) : f.field_type === 'DATE' ? (
                            <span className="text-foreground">{formatAppDate(val)}</span>
                          ) : f.field_type === 'BOOLEAN' ? (
                            <Badge tone={val ? 'success' : 'neutral'} size="sm">
                              {val ? 'Yes' : 'No'}
                            </Badge>
                          ) : (
                            <span className="text-foreground font-medium truncate max-w-xs block">
                              {String(val)}
                            </span>
                          )}
                        </td>
                      );
                    })}

                    <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => openDrawer(rec)}
                        className="flex items-center gap-1.5 text-xs text-primary font-medium hover:underline"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>{Number(rec.comment_count || 0)} notes</span>
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <Badge tone={rec.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm" dot>
                        {rec.status}
                      </Badge>
                    </td>

                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end">
                        <RowActionMenu
                          onView={() => openDrawer(rec)}
                          viewLabel="View Record Details"
                          onEdit={() => handleOpenEditModal(rec)}
                          editLabel="Edit Record"
                          onDelete={() => handleArchive(rec.id, rec.record_number, true)}
                          deleteLabel="Delete Record"
                          deleteConfirmMessage={`Move record #${rec.record_number || rec.id.slice(0, 8)} to the Recycle Bin?`}
                          extraItems={[
                            {
                              id: 'notes',
                              label: 'Timeline & Notes',
                              icon: <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />,
                              onClick: () => openDrawer(rec),
                            },
                            ...(rec.status !== 'ACTIVE'
                              ? [
                                  {
                                    id: 'restore',
                                    label: 'Restore Record',
                                    icon: <RotateCcw className="h-3.5 w-3.5 text-blue-600" />,
                                    onClick: () => handleRestore(rec.id),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && records.length > 0 && (
        <ListPaginationBar
          page={recPage}
          pageCount={recPageCount}
          total={recTotal}
          pageSize={recPageSize}
          onPageChange={setRecPage}
          onPageSizeChange={setRecPageSize}
          entityLabel={activeModule?.label_plural?.toLowerCase() || 'records'}
        />
      )}



      {/* DRAWER: RECORD COMMENTS & TIMELINE */}
      {drawerRecord && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-end bg-black/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-card border-l border-border h-full w-full max-w-md shadow-2xl p-6 flex flex-col justify-between animate-in slide-in-from-right">
            <div>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-foreground">Record Timeline &amp; Notes</h3>
                </div>
                <button onClick={closeDrawer} className="text-muted-foreground hover:text-foreground">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="py-3 border-b border-border/50 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-foreground bg-muted px-2 py-0.5 rounded-md">
                    {drawerRecord.record_number || drawerRecord.id}
                  </span>
                  <p className="text-xs text-muted-foreground mt-1">
                    Added on {formatAppDateTime(drawerRecord.created_at)}
                  </p>
                </div>
                {canvasViews.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCanvasPreviewRecord(drawerRecord)}
                    className="h-7 px-2.5 text-[11px] gap-1.5 text-primary"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    <span>Canvas View</span>
                  </Button>
                )}
              </div>

              <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                {fields.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Record Details (Click any field to quick edit)
                    </div>
                    <div className="space-y-2 text-xs">
                      {fields.map((field) => {
                        const rawVal = drawerRecord.data?.[field.api_name];
                        const upperType = String(field.field_type || '').toUpperCase();
                        const isNumber = ['NUMBER', 'CURRENCY', 'DECIMAL', 'PERCENT', 'INTEGER', 'FLOAT'].includes(upperType);
                        const isDate = upperType === 'DATE' || upperType === 'DATETIME';
                        const isBool = upperType === 'BOOLEAN' || upperType === 'CHECKBOX';
                        const isTextarea = upperType === 'TEXTAREA' || upperType === 'LONG_TEXT';
                        const isSelect =
                          isBool ||
                          ((upperType === 'PICKLIST' || upperType === 'SELECT' || upperType === 'DROPDOWN') &&
                            Array.isArray(field.options) &&
                            field.options.length > 0);

                        const quickType = isBool
                          ? 'select'
                          : isSelect
                          ? 'select'
                          : isDate
                          ? 'date'
                          : isNumber
                          ? 'number'
                          : isTextarea
                          ? 'textarea'
                          : upperType === 'EMAIL'
                          ? 'email'
                          : upperType === 'PHONE'
                          ? 'tel'
                          : upperType === 'URL'
                          ? 'url'
                          : 'text';

                        const options = isBool
                          ? [
                              { value: 'true', label: 'Yes' },
                              { value: 'false', label: 'No' },
                            ]
                          : Array.isArray(field.options)
                          ? field.options.map((opt) => ({ value: String(opt.value), label: opt.label }))
                          : [];

                        const normalizedVal = isBool
                          ? rawVal === true || rawVal === 'true'
                            ? 'true'
                            : 'false'
                          : rawVal ?? '';

                        const displayVal = isBool
                          ? rawVal === true || rawVal === 'true'
                            ? 'Yes'
                            : 'No'
                          : isDate && rawVal
                          ? formatAppDate(String(rawVal))
                          : rawVal !== undefined && rawVal !== null && rawVal !== ''
                          ? String(rawVal)
                          : undefined;

                        return (
                          <RecordFieldRow
                            key={field.id || field.api_name}
                            label={field.label}
                            className="p-2.5 border-border/70"
                            labelClassName="w-24 sm:w-32"
                          >
                            <QuickEditField
                              label={field.label}
                              type={quickType}
                              options={options}
                              value={normalizedVal}
                              displayValue={displayVal}
                              displayClassName="font-medium text-foreground text-right"
                              validate={(nextVal) => {
                                if (field.is_required && !nextVal.trim()) {
                                  return `${field.label} is required`;
                                }
                                if (isNumber && nextVal.trim() !== '') {
                                  const num = Number(nextVal);
                                  if (Number.isNaN(num)) return 'Must be a valid number';
                                  if (field.min_value !== undefined && num < field.min_value) {
                                    return `Minimum ${field.min_value}`;
                                  }
                                  if (field.max_value !== undefined && num > field.max_value) {
                                    return `Maximum ${field.max_value}`;
                                  }
                                }
                                return null;
                              }}
                              onSave={(nextVal) => handleQuickEditCustomField(drawerRecord, field, nextVal)}
                            />
                          </RecordFieldRow>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                    Timeline Notes
                  </div>
                  {commentsLoading ? (
                    <p className="text-xs text-muted-foreground">Loading comments...</p>
                  ) : comments.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic text-center py-4">
                      No timeline notes on this record yet. Post an update below.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {comments.map((c) => (
                        <div key={c.id} className="p-3 rounded-xl bg-muted/40 border border-border/50 space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-foreground">{c.author_name || 'Staff Member'}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {formatAppDateTime(c.created_at)}
                            </span>
                          </div>
                          <p className="text-foreground/90 leading-relaxed">{c.comment_text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <RecordEmailsPanel
                  token={token}
                  companyId={companyId}
                  sourceType="CUSTOM_RECORD"
                  sourceId={drawerRecord.id}
                  recordLabel={drawerRecord.record_number || drawerRecord.id}
                  defaultRecipientEmail={
                    String(
                      drawerRecord.data?.email ||
                        drawerRecord.data?.customer_email ||
                        drawerRecord.data?.contact_email ||
                        ''
                    )
                  }
                  defaultSubject={`Regarding ${activeModule?.label_singular || 'Record'} ${drawerRecord.record_number || ''}`.trim()}
                  compact
                />
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-border">
              <form onSubmit={handlePostComment} className="flex gap-2">
                <Input
                  placeholder="Post comment or operational note..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  className="text-xs"
                />
                <Button type="submit" size="sm" className="gap-1 shrink-0">
                  <Send className="h-3.5 w-3.5" />
                  Post
                </Button>
              </form>

              <div className="flex items-center justify-between pt-2 border-t border-border/50">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    if (await appConfirm({ title: 'Archive Record', message: `Are you sure you want to archive record #${drawerRecord.record_number || drawerRecord.id.slice(0, 8)}?`, confirmLabel: 'Archive' })) {
                      handleArchive(drawerRecord.id, drawerRecord.record_number, true);
                      closeDrawer();
                    }
                  }}
                  className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1 text-rose-500" /> {drawerRecord.status === 'ACTIVE' ? 'Archive' : 'Delete'}
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      const rec = drawerRecord;
                      handleOpenEditModal(rec);
                    }}
                    className="btn-save h-8 text-xs font-semibold cursor-pointer"
                  >
                    <Edit className="h-3.5 w-3.5 mr-1" /> Edit Record
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={closeDrawer}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BATCH IMPORT ENGINE (CSV & JSON) */}
      {showImportModal && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Import Records</h3>
                  <p className="text-xs text-muted-foreground">
                    Batch import records for <span className="font-semibold text-foreground">{activeModule?.label_plural || 'this module'}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Format Selector Tabs */}
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <button
                type="button"
                onClick={() => setImportFormat('csv')}
                className={cn(
                  'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all',
                  importFormat === 'csv'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted'
                )}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                CSV Spreadsheet (.csv)
              </button>
              <button
                type="button"
                onClick={() => setImportFormat('json')}
                className={cn(
                  'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all',
                  importFormat === 'json'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted'
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                JSON Array (.json)
              </button>
            </div>

            <div className="space-y-4">
              {importFormat === 'csv' ? (
                <>
                  {/* Template download banner */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-border/50 text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>Need the column structure for {activeModule?.label_singular}?</span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDownloadSampleTemplate}
                      className="gap-1.5 text-xs h-7 font-semibold"
                    >
                      <Download className="h-3 w-3" />
                      Download Sample CSV
                    </Button>
                  </div>

                  {/* File Upload Drop Zone */}
                  <div className="border-2 border-dashed border-border rounded-xl p-4 text-center hover:border-primary/50 transition-colors bg-muted/10">
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      id="csv-file-input"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <label htmlFor="csv-file-input" className="cursor-pointer block space-y-1">
                      <Upload className="h-6 w-6 text-primary mx-auto mb-1 opacity-80" />
                      <span className="text-xs font-semibold text-foreground block">
                        Click to upload CSV file or drag and drop
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        Accepts standard comma-separated (.csv) files
                      </span>
                    </label>
                  </div>

                  {/* CSV Raw Text Area */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-foreground">Or Paste CSV Text</label>
                      {parsedRows.length > 0 && (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          ✓ {parsedRows.length} data rows detected
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={5}
                      placeholder={
                        fields.length > 0
                          ? `${fields.map((f) => f.label || f.api_name).join(',')}\n${fields.map((f) => (f.field_type === 'NUMBER' ? '100' : 'Sample Value')).join(',')}`
                          : 'header1,header2,header3\nval1,val2,val3'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background font-mono text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                      value={importCsvText}
                      onChange={(e) => handleCsvTextChange(e.target.value)}
                    />
                  </div>

                  {/* Parsed CSV Preview Table */}
                  {parsedRows.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">Preview (First 3 rows)</span>
                        <span>Showing {Math.min(3, parsedRows.length)} of {parsedRows.length} rows</span>
                      </div>
                      <div className="rounded-xl border border-border overflow-x-auto max-h-40">
                        <table className="w-full text-[11px] text-left border-collapse">
                          <thead className="bg-muted text-muted-foreground uppercase text-[10px] font-semibold sticky top-0">
                            <tr>
                              <th className="px-2.5 py-1.5 border-b border-border">#</th>
                              {Object.keys(parsedRows[0] || {}).map((col) => (
                                <th key={col} className="px-2.5 py-1.5 border-b border-border whitespace-nowrap">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {parsedRows.slice(0, 3).map((row, idx) => (
                              <tr key={idx} className="hover:bg-muted/30">
                                <td className="px-2.5 py-1.5 text-muted-foreground font-mono">{idx + 1}</td>
                                {Object.keys(parsedRows[0] || {}).map((col) => (
                                  <td key={col} className="px-2.5 py-1.5 text-foreground whitespace-nowrap max-w-[160px] truncate">
                                    {String(row[col] ?? '')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* JSON Format View */
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-foreground">Paste JSON Rows Array</label>
                    <button
                      type="button"
                      onClick={() => {
                        const sample: Record<string, any> = {};
                        fields.forEach((f) => {
                          sample[f.api_name] = f.field_type === 'NUMBER' ? 100 : `Sample ${f.label}`;
                        });
                        setImportJson(JSON.stringify([sample], null, 2));
                      }}
                      className="text-[11px] text-primary hover:underline"
                    >
                      Fill sample JSON
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background font-mono text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                    value={importJson}
                    onChange={(e) => setImportJson(e.target.value)}
                    placeholder={'[\n  {\n    "field_api": "value"\n  }\n]'}
                  />
                </div>
              )}

              {/* Dry-run validation toggle */}
              <label className="flex items-center gap-2.5 cursor-pointer p-3 rounded-xl bg-muted/40 border border-border/50 select-none">
                <input
                  type="checkbox"
                  checked={isDryRun}
                  onChange={(e) => setIsDryRun(e.target.checked)}
                  className="h-4 w-4 rounded-sm border-border text-primary"
                />
                <div>
                  <span className="text-xs font-bold text-foreground block">Dry Run Validation Only</span>
                  <span className="text-[11px] text-muted-foreground">Test schema constraints without inserting records into the database.</span>
                </div>
              </label>

              {/* Import Results Box */}
              {importResult && (
                <div className={`p-4 rounded-xl border space-y-2 text-xs animate-in fade-in ${
                  importResult.failedRows === 0 ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-amber-500/10 border-amber-500/30'
                }`}>
                  <div className="flex justify-between font-bold text-foreground">
                    <span>Total Rows: {importResult.totalRows}</span>
                    <span className="text-emerald-500">Valid: {importResult.importedRows}</span>
                    <span className="text-destructive">Failed: {importResult.failedRows}</span>
                  </div>

                  {importResult.errors && importResult.errors.length > 0 && (
                    <div className="space-y-1 pt-2 border-t border-border/40 max-h-32 overflow-y-auto">
                      <span className="text-[11px] font-bold text-destructive">Row Failures:</span>
                      {importResult.errors.map((err: any, i: number) => (
                        <div key={i} className="text-[11px] font-mono text-muted-foreground">
                          Row {err.rowNumber}: {err.errors?.map((e: any) => e.message).join(', ')}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  onClick={handleRunImport}
                  disabled={
                    importing ||
                    (importFormat === 'csv' && parsedRows.length === 0) ||
                    (importFormat === 'json' && !importJson.trim())
                  }
                  className="bg-primary text-primary-foreground font-semibold"
                >
                  {importing
                    ? 'Processing...'
                    : isDryRun
                    ? 'Validate Rows (Dry Run)'
                    : `Execute Import (${importFormat === 'csv' ? parsedRows.length : 'Rows'})`}
                </Button>
                <Button variant="outline" onClick={() => setShowImportModal(false)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedRecordIds.size}
        entityLabel={activeModule?.label_plural?.toLowerCase() || 'records'}
        onClearSelection={() => setSelectedRecordIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = records.filter((r) => selectedRecordIds.has(r.id));
            openQuickReminder({
              targets: selected.map((r) => ({
                sourceType: 'CUSTOM_RECORD',
                sourceId: r.id,
                moduleId: activeModule?.id || null,
                recordLabel: r.record_number || `${activeModule?.label_singular || 'Record'} ${r.id.slice(0, 6)}`,
              })),
            });
          }}
          disabled={bulkProcessing}
        >
          Add Reminder
        </BulkActionButton>
        <BulkActionButton
          variant="destructive"
          icon={<Trash2 className="h-3.5 w-3.5" />}
          onClick={() => setShowBulkDeleteConfirm(true)}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Deleting...' : 'Delete Selected'}
        </BulkActionButton>
        <BulkActionButton
          variant="default"
          icon={<Download className="h-3.5 w-3.5" />}
          onClick={handleBulkExportCSV}
          disabled={bulkProcessing}
        >
          Export CSV
        </BulkActionButton>
      </BulkActionBar>

      <ConfirmDialog
        open={showBulkDeleteConfirm}
        onOpenChange={setShowBulkDeleteConfirm}
        title="Delete Selected Records?"
        description={`Move ${selectedRecordIds.size} selected record(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDelete}
      />

      {/* Document Settings Slide-over Drawer */}
      <DocumentSettingsModal
        isOpen={isDocumentSettingsOpen}
        onClose={() => setIsDocumentSettingsOpen(false)}
        token={token}
        companyId={companyId}
        moduleKey={selectedModuleApi ? selectedModuleApi.toUpperCase() : 'DELIVERY_CHALLANS'}
      />

      {/* Full-Width Free-Flow Canvas View Overlay for Record */}
      {canvasPreviewRecord && canvasViews.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold text-foreground">
                  {canvasPreviewRecord.record_number || 'Record Canvas View'}
                </span>
                <select
                  value={activeCanvasViewId}
                  onChange={(e) => setActiveCanvasViewId(e.target.value)}
                  className="h-7 rounded-md border border-border bg-background px-2 text-xs font-medium"
                >
                  {canvasViews.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setCanvasPreviewRecord(null)}
                className="h-7 w-7 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-muted/20">
              <FreeFlowCanvasRenderer
                view={canvasViews.find((v) => v.id === activeCanvasViewId) || canvasViews[0]}
                recordData={canvasPreviewRecord.data}
                recordTitle={String(canvasPreviewRecord.record_number || '')}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
