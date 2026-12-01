import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Upload,
  Download,
  ShieldCheck,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Wand2,
  Sparkles,
  FileUp,
  Search,
  Check,
  Database,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { notifySuccess, notifyError } from '@/lib/notify';
import { RecycleBinPanel } from './RecycleBinPanel';
import type { CustomModuleSummary } from '@/lib/modulesConfig';
import {
  SYSTEM_IMPORT_TARGETS,
  SYSTEM_IMPORT_FIELDS,
  parseSpreadsheetBuffer,
  parseSpreadsheetFile,
  isExcelFileName,
  autoMapCsvColumns,
  buildCustomModuleImportFields,
  buildSampleCsvForModule,
  buildSampleXlsxForModule,
  type ImportFieldSpec,
  type ImportTargetModuleOption,
} from '@/lib/csvImport';

export type DataAdminTab = 'import' | 'export' | 'audit' | 'recycle_bin';

interface DataAdministrationSectionProps {
  token: string;
  activeCompany: any;
  activeTab: DataAdminTab;
  onChangeTab: (tab: DataAdminTab) => void;
  customModules?: CustomModuleSummary[];
  auditEvents?: any[];
  onRefreshAudit?: () => void;
  showToast?: (msg: string, isError?: boolean) => void;
}

export function DataAdministrationSection({
  token,
  activeCompany,
  activeTab,
  onChangeTab,
  customModules = [],
  auditEvents = [],
  onRefreshAudit,
  showToast,
}: DataAdministrationSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Combine System Form Modules + Active Custom Modules as Import Targets
  const targetOptions: ImportTargetModuleOption[] = useMemo(() => {
    const customTargets: ImportTargetModuleOption[] = customModules
      .filter((m) => !m.status || String(m.status).toUpperCase() === 'ACTIVE')
      .map((m) => ({
        id: `custom:${m.api_name}`,
        label: m.label_plural || m.label_singular || m.api_name,
        isSystem: false,
        customApiName: m.api_name,
        description: m.description || `Custom module (${m.api_name})`,
      }));
    return [...SYSTEM_IMPORT_TARGETS, ...customTargets];
  }, [customModules]);

  // CSV Import Wizard State
  const [selectedTargetId, setSelectedTargetId] = useState<string>('CUSTOMERS');
  const [targetFields, setTargetFields] = useState<ImportFieldSpec[]>(SYSTEM_IMPORT_FIELDS.CUSTOMERS);
  const [loadingFields, setLoadingFields] = useState(false);

  const [step, setStep] = useState<'upload' | 'mapping' | 'result'>('upload');
  const [fileName, setFileName] = useState<string>('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [workbookBuffer, setWorkbookBuffer] = useState<ArrayBuffer | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({});
  const [dragOverFile, setDragOverFile] = useState(false);

  const [validating, setValidating] = useState(false);
  const [dryRunSummary, setDryRunSummary] = useState<{
    isValid: boolean;
    totalRows: number;
    validRowsCount: number;
    errorRowsCount: number;
    errors: any[];
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    successCount: number;
    errorCount: number;
    errors: any[];
    totalRows: number;
  } | null>(null);

  const [importHistory, setImportHistory] = useState<any[]>([]);
  const [loadingImportHistory, setLoadingImportHistory] = useState(false);

  // Export State
  const [exportType, setExportType] = useState<string>('CUSTOMERS_CSV');
  const [exportFormat, setExportFormat] = useState<'CSV' | 'XLSX' | 'JSON'>('CSV');
  const [exportStartDate, setExportStartDate] = useState<string>('');
  const [exportEndDate, setExportEndDate] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [exportHistory, setExportHistory] = useState<any[]>([]);
  const [loadingExportHistory, setLoadingExportHistory] = useState(false);

  // Audit Log State
  const [auditSearch, setAuditSearch] = useState('');

  const selectedTargetOption = useMemo(
    () => targetOptions.find((t) => t.id === selectedTargetId) || SYSTEM_IMPORT_TARGETS[0],
    [targetOptions, selectedTargetId]
  );

  // Load fields schema whenever target module changes
  useEffect(() => {
    let cancelled = false;
    const loadFields = async () => {
      if (!selectedTargetId.startsWith('custom:')) {
        const sysFields = SYSTEM_IMPORT_FIELDS[selectedTargetId] || [];
        setTargetFields(sysFields);
        if (csvHeaders.length > 0) {
          setFieldMapping(autoMapCsvColumns(csvHeaders, sysFields));
        }
        return;
      }

      const apiName = selectedTargetId.slice('custom:'.length);
      setLoadingFields(true);
      try {
        const res = await fetch(`/api/v1/custom-modules/${encodeURIComponent(apiName)}/metadata`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!cancelled && res.ok) {
          const customSpecs = buildCustomModuleImportFields(json?.data?.fields || []);
          setTargetFields(customSpecs);
          if (csvHeaders.length > 0) {
            setFieldMapping(autoMapCsvColumns(csvHeaders, customSpecs));
          }
        }
      } catch (e) {
        console.error('Failed to load custom module fields for import:', e);
      } finally {
        if (!cancelled) setLoadingFields(false);
      }
    };

    loadFields();
    setDryRunSummary(null);
    return () => {
      cancelled = true;
    };
  }, [selectedTargetId, token]);

  const loadImportHistory = async () => {
    if (!token) return;
    setLoadingImportHistory(true);
    try {
      const res = await fetch('/api/v1/data/import/history', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.data)) {
        setImportHistory(json.data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingImportHistory(false);
    }
  };

  const loadExportHistory = async () => {
    if (!token) return;
    setLoadingExportHistory(true);
    try {
      const res = await fetch('/api/v1/data/export/history', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.data)) {
        setExportHistory(json.data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingExportHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'import') loadImportHistory();
    if (activeTab === 'export') loadExportHistory();
    if (activeTab === 'audit') onRefreshAudit?.();
  }, [activeTab]);

  // Process uploaded CSV / XLSX File
  const handleCsvFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      let parsed;
      if (isExcelFileName(file.name)) {
        const buffer = await file.arrayBuffer();
        setWorkbookBuffer(buffer);
        parsed = parseSpreadsheetBuffer(buffer);
      } else {
        setWorkbookBuffer(null);
        parsed = await parseSpreadsheetFile(file);
      }

      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        const msg = 'No header row or data rows found in this file.';
        showToast ? showToast(msg, true) : notifyError(msg);
        return;
      }

      setFileName(file.name);
      setSheetNames(parsed.sheetNames || []);
      setActiveSheet(parsed.activeSheet || '');
      setCsvHeaders(parsed.headers);
      setCsvRows(parsed.rows);
      setFieldMapping(autoMapCsvColumns(parsed.headers, targetFields));
      setDryRunSummary(null);
      setImportResult(null);
      setStep('mapping');
    } catch (err: any) {
      const msg = err?.message || 'Unable to read spreadsheet file.';
      showToast ? showToast(msg, true) : notifyError(msg);
    }
  };

  const handleSheetChange = (nextSheet: string) => {
    if (!workbookBuffer) return;
    const parsed = parseSpreadsheetBuffer(workbookBuffer, nextSheet);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      const msg = `Sheet "${nextSheet}" has no header or data rows.`;
      showToast ? showToast(msg, true) : notifyError(msg);
      return;
    }
    setActiveSheet(parsed.activeSheet);
    setCsvHeaders(parsed.headers);
    setCsvRows(parsed.rows);
    setFieldMapping(autoMapCsvColumns(parsed.headers, targetFields));
    setDryRunSummary(null);
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildSampleCsvForModule(selectedTargetId, targetFields);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTargetOption.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_sample.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadSampleXlsx = () => {
    const bytes = buildSampleXlsxForModule(selectedTargetId, targetFields, selectedTargetOption.label);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTargetOption.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_sample.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Mandatory mapping check
  const missingMandatoryFields = useMemo(() => {
    return targetFields.filter((f) => f.required && !fieldMapping[f.key]);
  }, [targetFields, fieldMapping]);

  const mappedCount = useMemo(
    () => targetFields.filter((f) => Boolean(fieldMapping[f.key])).length,
    [targetFields, fieldMapping]
  );

  // Transform raw CSV rows into mapped module objects using user's mapping
  const buildMappedRows = (): Record<string, any>[] => {
    return csvRows.map((rawRow) => {
      const mapped: Record<string, any> = {};
      for (const field of targetFields) {
        const csvCol = fieldMapping[field.key];
        if (!csvCol) continue;
        const val = rawRow[csvCol];
        if (val !== undefined && String(val).trim() !== '') {
          if (field.fieldType === 'BOOLEAN') {
            mapped[field.key] = ['true', '1', 'yes', 'y'].includes(String(val).trim().toLowerCase());
          } else {
            mapped[field.key] = val;
          }
        }
      }
      return mapped;
    });
  };

  const handleDryRunValidate = async () => {
    if (missingMandatoryFields.length > 0) {
      const msg = `Map mandatory field(s) first: ${missingMandatoryFields.map((f) => f.label).join(', ')}`;
      showToast ? showToast(msg, true) : notifyError(msg);
      return;
    }

    const mappedRows = buildMappedRows();
    setValidating(true);
    setDryRunSummary(null);
    try {
      if (selectedTargetId.startsWith('custom:')) {
        const apiName = selectedTargetId.slice('custom:'.length);
        const res = await fetch(`/api/v1/modules/${encodeURIComponent(apiName)}/import-jobs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ rows: mappedRows, dryRun: true }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error?.message || 'Validation failed.');
        const d = json.data;
        setDryRunSummary({
          isValid: d.failedRows === 0,
          totalRows: d.totalRows,
          validRowsCount: d.importedRows,
          errorRowsCount: d.failedRows,
          errors: (d.errors || []).map((e: any) => ({
            row: e.rowNumber,
            message: Array.isArray(e.errors) ? e.errors.map((x: any) => x.message).join('; ') : e.message,
          })),
        });
      } else {
        const res = await fetch('/api/v1/data/import/dry-run', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            targetEntity: selectedTargetId,
            rows: mappedRows,
            fileName: fileName || 'import.csv',
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error?.message || 'Validation failed.');
        setDryRunSummary(json.data);
      }
    } catch (err: any) {
      const msg = err?.message || 'Validation failed.';
      showToast ? showToast(msg, true) : notifyError(msg);
    } finally {
      setValidating(false);
    }
  };

  const handleExecuteImport = async () => {
    if (missingMandatoryFields.length > 0) {
      const msg = `Map all mandatory fields before importing: ${missingMandatoryFields.map((f) => f.label).join(', ')}`;
      showToast ? showToast(msg, true) : notifyError(msg);
      return;
    }

    const mappedRows = buildMappedRows();
    setImporting(true);
    try {
      if (selectedTargetId.startsWith('custom:')) {
        const apiName = selectedTargetId.slice('custom:'.length);
        const res = await fetch(`/api/v1/modules/${encodeURIComponent(apiName)}/import-jobs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ rows: mappedRows, dryRun: false }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error?.message || 'Import failed.');
        const d = json.data;
        const resultObj = {
          successCount: d.importedRows || 0,
          errorCount: d.failedRows || 0,
          totalRows: d.totalRows || mappedRows.length,
          errors: (d.errors || []).map((e: any) => ({
            row: e.rowNumber,
            message: Array.isArray(e.errors) ? e.errors.map((x: any) => x.message).join('; ') : e.message,
          })),
        };
        setImportResult(resultObj);
        setStep('result');
        const msg = `Imported ${resultObj.successCount} record(s) into ${selectedTargetOption.label}.`;
        showToast ? showToast(msg, resultObj.successCount === 0 && resultObj.errorCount > 0) : notifySuccess(msg);
      } else {
        const res = await fetch('/api/v1/data/import/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            targetEntity: selectedTargetId,
            rows: mappedRows,
            fileName: fileName || 'import.csv',
            ignoreErrors: true,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error?.message || 'Import failed.');
        const d = json.data;
        const resultObj = {
          successCount: d.successCount || 0,
          errorCount: d.errorCount || 0,
          totalRows: mappedRows.length,
          errors: d.errors || [],
        };
        setImportResult(resultObj);
        setStep('result');
        const msg = `Imported ${resultObj.successCount} record(s) into ${selectedTargetOption.label}.`;
        showToast ? showToast(msg, resultObj.successCount === 0 && resultObj.errorCount > 0) : notifySuccess(msg);
        loadImportHistory();
      }
      onRefreshAudit?.();
    } catch (err: any) {
      const msg = err?.message || 'Failed to execute CSV import.';
      showToast ? showToast(msg, true) : notifyError(msg);
    } finally {
      setImporting(false);
    }
  };

  // Export Handler
  const handleRunExport = async () => {
    setExporting(true);
    try {
      const res = await fetch('/api/v1/data/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exportType,
          format: exportFormat,
          ...(exportStartDate ? { startDate: exportStartDate } : {}),
          ...(exportEndDate ? { endDate: exportEndDate } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Export failed.');

      const payload = json.data?.payload || '';
      const isBase64Xlsx = json.data?.encoding === 'base64' || exportFormat === 'XLSX';
      let blob: Blob;
      if (isBase64Xlsx && payload) {
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        blob = new Blob([bytes], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
      } else {
        blob = new Blob([payload], {
          type: exportFormat === 'CSV' ? 'text/csv;charset=utf-8;' : 'application/json',
        });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${exportType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}.${exportFormat.toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (json.data?.job) {
        setExportHistory((prev) => [json.data.job, ...prev]);
      } else {
        loadExportHistory();
      }
      onRefreshAudit?.();
      const msg = `Exported ${json.data?.rowCount ?? 0} row(s) as ${exportFormat}.`;
      showToast ? showToast(msg) : notifySuccess(msg);
    } catch (err: any) {
      const msg = err?.message || 'Export failed.';
      showToast ? showToast(msg, true) : notifyError(msg);
    } finally {
      setExporting(false);
    }
  };

  const filteredAuditEvents = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditEvents;
    return auditEvents.filter((evt: any) => {
      const hay = `${evt.action || ''} ${evt.actor_name || ''} ${evt.actor_email || ''} ${evt.target_type || ''} ${JSON.stringify(evt.details || {})}`.toLowerCase();
      return hay.includes(q);
    });
  }, [auditEvents, auditSearch]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Sub-Section Switcher Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-xl p-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'import' as const, label: 'Import Data', icon: Upload },
            { id: 'export' as const, label: 'Export Data', icon: Download },
            { id: 'audit' as const, label: 'Audit Log', icon: ShieldCheck },
            { id: 'recycle_bin' as const, label: 'Recycle Bin', icon: Trash2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-muted-foreground px-2 hidden sm:inline">
          Data Administration &bull; {activeCompany?.displayName}
        </span>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: CSV IMPORT & FIELD MAPPING                            */}
      {/* ============================================================ */}
      {activeTab === 'import' && (
        <div className="space-y-6">
          {/* Step Progress Indicator */}
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
            {[
              { id: 'upload', num: 1, title: 'Select Module & File (CSV / XLSX)' },
              { id: 'mapping', num: 2, title: 'Map Fields & Mandatory Checks' },
              { id: 'result', num: 3, title: 'Import Complete' },
            ].map((s, idx) => {
              const isCurrent = step === s.id;
              const isDone =
                (s.id === 'upload' && (step === 'mapping' || step === 'result')) ||
                (s.id === 'mapping' && step === 'result');
              return (
                <React.Fragment key={s.id}>
                  <button
                    type="button"
                    disabled={s.id === 'mapping' && csvHeaders.length === 0}
                    onClick={() => {
                      if (s.id === 'upload') setStep('upload');
                      else if (s.id === 'mapping' && csvHeaders.length > 0) setStep('mapping');
                    }}
                    className={`flex items-center gap-2 font-semibold transition-colors ${
                      isCurrent
                        ? 'text-primary'
                        : isDone
                        ? 'text-emerald-600 dark:text-emerald-400 cursor-pointer'
                        : 'text-muted-foreground'
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full flex items-center justify-center text-[11px] border ${
                        isCurrent
                          ? 'bg-primary text-primary-foreground border-primary'
                          : isDone
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600'
                          : 'border-border bg-muted/40'
                      }`}
                    >
                      {isDone ? <Check className="h-3 w-3" /> : s.num}
                    </span>
                    <span>{s.title}</span>
                  </button>
                  {idx < 2 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/50" />}
                </React.Fragment>
              );
            })}
          </div>

          {/* STEP 1: MODULE PICKER + CSV FILE UPLOAD */}
          {step === 'upload' && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-5 shadow-2xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div className="space-y-1.5">
                  <label htmlFor="import-target-module" className="text-xs font-semibold text-foreground block">
                    Target Module <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="import-target-module"
                    value={selectedTargetId}
                    onChange={(e) => setSelectedTargetId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                  >
                    <optgroup label="System Form Modules">
                      {targetOptions
                        .filter((t) => t.isSystem)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                    </optgroup>
                    {targetOptions.some((t) => !t.isSystem) && (
                      <optgroup label="Custom Modules">
                        {targetOptions
                          .filter((t) => !t.isSystem)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                  <p className="text-[11px] text-muted-foreground">
                    {selectedTargetOption.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center md:justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadSampleCsv}
                    className="h-9 text-xs gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Sample CSV</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadSampleXlsx}
                    className="h-9 text-xs gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Sample XLSX</span>
                  </Button>
                </div>
              </div>

              {/* Mandatory & Auto-populated Field Preview Chips */}
              <div className="rounded-lg bg-muted/30 border border-border/70 p-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>
                    Module Schema ({targetFields.length} fields
                    {loadingFields ? ' loading...' : ''}):
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {targetFields.map((f) => (
                    <span
                      key={f.key}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] border ${
                        f.required
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 font-semibold'
                          : f.autoPopulated
                          ? 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/60'
                          : 'bg-background text-muted-foreground border-border'
                      }`}
                    >
                      <span>{f.label}</span>
                      {f.required && <span className="text-rose-500">*</span>}
                      {!f.required && f.autoPopulated && (
                        <span className="text-[9px] opacity-80">(Auto)</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Dropzone / File Selector */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverFile(true);
                }}
                onDragLeave={() => setDragOverFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverFile(false);
                  const dropped = e.dataTransfer.files?.[0];
                  handleCsvFileSelected(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                  dragOverFile
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/60 hover:bg-muted/20'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={(e) => {
                    handleCsvFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div className="w-11 h-11 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3">
                  <FileUp className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-foreground">
                  Choose a CSV or Excel (.xlsx, .xls) file or drag &amp; drop here
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  We automatically read columns from CSV or XLSX workbooks, match field names, identify system pre-populated fields, and let you review mappings before importing.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-4 h-8 text-xs pointer-events-none"
                >
                  Select CSV / XLSX File
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: FIELD MAPPING PAGE */}
          {step === 'mapping' && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    <span>Field Mapping &mdash; {selectedTargetOption.label}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    File: <strong className="text-foreground">{fileName}</strong> &bull;{' '}
                    <strong>{csvRows.length}</strong> record(s) detected &bull;{' '}
                    <strong>{mappedCount}</strong> of {targetFields.length} field(s) mapped
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sheetNames.length > 1 && (
                    <select
                      aria-label="Select Excel sheet"
                      value={activeSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                    >
                      {sheetNames.map((name) => (
                        <option key={name} value={name}>
                          Sheet: {name}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setFieldMapping(autoMapCsvColumns(csvHeaders, targetFields))}
                    className="h-8 text-xs gap-1.5 cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-primary" />
                    <span>Re-Auto Map</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setStep('upload')}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Change File
                  </Button>
                </div>
              </div>

              {/* Mandatory Fields Banner */}
              {missingMandatoryFields.length > 0 ? (
                <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Mandatory field mapping required ({missingMandatoryFields.length} missing)
                    </p>
                    <p className="text-[11px] mt-0.5">
                      Please map:{' '}
                      <strong>{missingMandatoryFields.map((f) => f.label).join(', ')}</strong> before importing records.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    All mandatory fields are mapped. System pre-populated fields left unmapped will use their defaults automatically.
                  </span>
                </div>
              )}

              {/* Field Mapping Table */}
              <div className="overflow-x-auto border border-border rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border text-muted-foreground font-semibold">
                      <th className="py-2.5 px-4">Target Module Field</th>
                      <th className="py-2.5 px-4">CSV Column Mapping</th>
                      <th className="py-2.5 px-4">Sample CSV Values (Preview)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {targetFields.map((field) => {
                      const mappedHeader = fieldMapping[field.key] || '';
                      const isMissingMandatory = field.required && !mappedHeader;
                      const samples = mappedHeader
                        ? csvRows
                            .slice(0, 2)
                            .map((r) => r[mappedHeader])
                            .filter((v) => v !== undefined && String(v).trim() !== '')
                        : [];

                      return (
                        <tr
                          key={field.key}
                          className={
                            isMissingMandatory
                              ? 'bg-rose-50/30 dark:bg-rose-950/15'
                              : 'hover:bg-muted/20'
                          }
                        >
                          <td className="py-2.5 px-4 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-foreground">{field.label}</span>
                              {field.required && (
                                <Badge tone="destructive" size="sm" className="text-[9.5px]">
                                  Mandatory *
                                </Badge>
                              )}
                              {!field.required && field.autoPopulated && (
                                <Badge tone="info" size="sm" className="text-[9.5px]">
                                  System Pre-Populated
                                </Badge>
                              )}
                            </div>
                            <div className="text-[10.5px] font-mono text-muted-foreground mt-0.5">
                              {field.key}
                              {field.autoPopulatedHint && !mappedHeader && (
                                <span className="font-sans text-indigo-600 dark:text-indigo-400 ml-2">
                                  &bull; {field.autoPopulatedHint}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-2.5 px-4 align-top w-64">
                            <select
                              aria-label={`Map ${field.label}`}
                              value={mappedHeader}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFieldMapping((prev) => ({
                                  ...prev,
                                  [field.key]: val,
                                }));
                                setDryRunSummary(null);
                              }}
                              className={`w-full h-8 rounded-lg border px-2.5 text-xs bg-background text-foreground focus:outline-hidden focus:ring-1 ${
                                isMissingMandatory
                                  ? 'border-rose-400 focus:ring-rose-500'
                                  : mappedHeader
                                  ? 'border-emerald-400/70 focus:ring-primary'
                                  : 'border-border focus:ring-primary'
                              }`}
                            >
                              <option value="">-- Do Not Import --</option>
                              {csvHeaders.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-2.5 px-4 align-top text-muted-foreground">
                            {mappedHeader ? (
                              samples.length > 0 ? (
                                <div className="space-y-0.5 font-mono text-[11px]">
                                  {samples.map((s, i) => (
                                    <div key={i} className="truncate max-w-xs text-foreground/85">
                                      {s}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="italic text-[11px]">(Blank in sample rows)</span>
                              )
                            ) : (
                              <span className="text-[11px] text-muted-foreground/70">
                                {field.autoPopulated ? 'Uses system default / auto-value' : 'Skipped'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Dry Run Result Banner */}
              {dryRunSummary && (
                <div
                  className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                    dryRunSummary.isValid
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-2">
                    {dryRunSummary.isValid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    )}
                    <span>
                      Dry-Run Validation: {dryRunSummary.validRowsCount} valid, {dryRunSummary.errorRowsCount} issue(s) out of {dryRunSummary.totalRows} row(s).
                    </span>
                  </div>
                  {dryRunSummary.errors?.length > 0 && (
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5 max-h-32 overflow-y-auto">
                      {dryRunSummary.errors.slice(0, 10).map((err: any, i: number) => (
                        <li key={i}>
                          Row {err.row}: {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDryRunValidate}
                  disabled={validating || importing || missingMandatoryFields.length > 0}
                  className="h-8 text-xs cursor-pointer"
                >
                  {validating ? 'Validating...' : 'Validate Rows (Dry Run)'}
                </Button>

                <Button
                  type="button"
                  variant="save"
                  size="sm"
                  onClick={handleExecuteImport}
                  disabled={importing || missingMandatoryFields.length > 0}
                  className="btn-save h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{importing ? 'Importing Records...' : `Import ${csvRows.length} Record(s)`}</span>
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: IMPORT RESULT */}
          {step === 'result' && importResult && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2.5 rounded-xl shrink-0 ${
                    importResult.successCount > 0
                      ? 'bg-emerald-500/10 text-emerald-600'
                      : 'bg-rose-500/10 text-rose-600'
                  }`}
                >
                  {importResult.successCount > 0 ? (
                    <CheckCircle2 className="h-6 w-6" />
                  ) : (
                    <AlertCircle className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    CSV Import Finished &mdash; {selectedTargetOption.label}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    File: <strong>{fileName}</strong> &bull; {importResult.successCount} record(s) created &bull;{' '}
                    {importResult.errorCount} failed out of {importResult.totalRows} row(s).
                  </p>
                </div>
              </div>

              {importResult.errors.length > 0 && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30 p-3 space-y-1">
                  <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                    Row Errors ({importResult.errors.length})
                  </p>
                  <ul className="list-disc pl-5 text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5 max-h-40 overflow-y-auto">
                    {importResult.errors.slice(0, 20).map((e: any, idx: number) => (
                      <li key={idx}>
                        Row {e.row}: {e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="save"
                  size="sm"
                  onClick={() => {
                    setCsvHeaders([]);
                    setCsvRows([]);
                    setFileName('');
                    setFieldMapping({});
                    setImportResult(null);
                    setDryRunSummary(null);
                    setStep('upload');
                  }}
                  className="btn-save h-8 text-xs cursor-pointer"
                >
                  Import Another File
                </Button>
              </div>
            </div>
          )}

          {/* Recent Import Jobs */}
          <div className="bg-card border border-border rounded-xl overflow-hidden shadow-2xs">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-muted/20">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Database className="h-3.5 w-3.5 text-primary" />
                <span>Recent Import Jobs</span>
              </div>
              <button
                type="button"
                onClick={loadImportHistory}
                className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${loadingImportHistory ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                    <th className="py-2 px-4">Job #</th>
                    <th className="py-2 px-4">Module</th>
                    <th className="py-2 px-4">File</th>
                    <th className="py-2 px-4">Results</th>
                    <th className="py-2 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {importHistory.slice(0, 10).map((job: any) => (
                    <tr key={job.id} className="hover:bg-muted/20">
                      <td className="py-2 px-4 font-mono text-[11px]">{job.job_number}</td>
                      <td className="py-2 px-4 font-medium">{job.target_entity}</td>
                      <td className="py-2 px-4 text-muted-foreground">{job.file_name}</td>
                      <td className="py-2 px-4">
                        <span className="text-emerald-600 font-semibold">{job.success_rows} ok</span>
                        {job.error_rows > 0 && (
                          <span className="text-rose-600 ml-2">{job.error_rows} failed</span>
                        )}
                      </td>
                      <td className="py-2 px-4">
                        <Badge tone={job.status === 'FAILED' ? 'destructive' : 'success'} size="sm">
                          {job.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {importHistory.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-muted-foreground">
                        No import jobs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: EXPORT DATA                                           */}
      {/* ============================================================ */}
      {activeTab === 'export' && (
        <div className="space-y-6">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4 shadow-2xs">
            <div>
              <h3 className="text-sm font-bold text-foreground">Export Module &amp; Financial Records</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Download live module records or GST compliance datasets as CSV or JSON files.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-foreground block">Dataset / Module</label>
                <select
                  value={exportType}
                  onChange={(e) => setExportType(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                >
                  <optgroup label="Module Records">
                    <option value="CUSTOMERS_CSV">Customers</option>
                    <option value="PRODUCTS_CSV">Products</option>
                    <option value="EXPENSES_CSV">Expenses</option>
                    <option value="ACCOUNTS_CSV">Chart of Accounts</option>
                    <option value="GSTR1_SALES_REGISTER">Invoices / Sales Register</option>
                  </optgroup>
                  {customModules.length > 0 && (
                    <optgroup label="Custom Modules">
                      {customModules.map((m) => (
                        <option key={m.api_name} value={`CUSTOM_MODULE:${m.api_name}`}>
                          {m.label_plural}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="GST & Compliance">
                    <option value="GSTR1_GSTN_JSON">GSTR-1 GSTN JSON</option>
                    <option value="GSTR3B_SUMMARY">GSTR-3B Summary</option>
                    <option value="HSN_SUMMARY">HSN Table 12 Summary</option>
                    <option value="ONE_CLICK_FILING_PACK">One-Click GST Filing Pack</option>
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-foreground block">Format</label>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as 'CSV' | 'XLSX' | 'JSON')}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                >
                  <option value="CSV">CSV (.csv)</option>
                  <option value="XLSX">Excel (.xlsx)</option>
                  <option value="JSON">JSON (.json)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-foreground block">From Date (Optional)</label>
                <input
                  type="date"
                  value={exportStartDate}
                  onChange={(e) => setExportStartDate(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-foreground block">To Date (Optional)</label>
                <input
                  type="date"
                  value={exportEndDate}
                  onChange={(e) => setExportEndDate(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="save"
                size="sm"
                onClick={handleRunExport}
                disabled={exporting}
                className="btn-save h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? 'Generating Export...' : 'Export & Download'}</span>
              </Button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl overflow-hidden shadow-2xs">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-muted/20">
              <span className="text-xs font-semibold text-foreground">Recent Export Jobs</span>
              <button
                type="button"
                onClick={loadExportHistory}
                className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${loadingExportHistory ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                    <th className="py-2 px-4">Job #</th>
                    <th className="py-2 px-4">Dataset</th>
                    <th className="py-2 px-4">Format</th>
                    <th className="py-2 px-4">Rows</th>
                    <th className="py-2 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {exportHistory.slice(0, 10).map((job: any) => (
                    <tr key={job.id} className="hover:bg-muted/20">
                      <td className="py-2 px-4 font-mono text-[11px]">{job.job_number}</td>
                      <td className="py-2 px-4 font-medium">{job.export_type}</td>
                      <td className="py-2 px-4 font-mono text-[11px]">{job.format}</td>
                      <td className="py-2 px-4">{job.row_count}</td>
                      <td className="py-2 px-4">
                        <Badge tone="success" size="sm">{job.status}</Badge>
                      </td>
                    </tr>
                  ))}
                  {exportHistory.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-muted-foreground">
                        No export jobs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: AUDIT LOG                                             */}
      {/* ============================================================ */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-xl p-3 shadow-2xs">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter audit log by action, actor, module..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary text-foreground placeholder:text-muted-foreground"
              />
            </div>

            {onRefreshAudit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRefreshAudit}
                className="h-8 text-xs gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Audit Log</span>
              </Button>
            )}
          </div>

          <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-muted-foreground font-semibold">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-4">Actor</th>
                    <th className="py-2.5 px-4">Target</th>
                    <th className="py-2.5 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredAuditEvents.map((evt: any) => (
                    <tr key={evt.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        {new Date(evt.occurred_at || Date.now()).toLocaleString([], {
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-semibold text-primary font-mono text-[11px] bg-primary/10 px-1.5 py-0.5 rounded">
                          {evt.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-foreground font-medium">
                        {evt.actor_name || evt.actor_email || 'System Admin'}
                      </td>
                      <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px]">
                        {evt.target_type}:{evt.target_id ? String(evt.target_id).slice(0, 8) : 'company'}
                      </td>
                      <td
                        className="py-2.5 px-4 text-muted-foreground font-mono text-[11px] max-w-xs truncate"
                        title={JSON.stringify(evt.details || {})}
                      >
                        {JSON.stringify(evt.details || {})}
                      </td>
                    </tr>
                  ))}
                  {filteredAuditEvents.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-muted-foreground">
                        No audit events matched for this company.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: RECYCLE BIN                                           */}
      {/* ============================================================ */}
      {activeTab === 'recycle_bin' && (
        <RecycleBinPanel
          token={token}
          activeCompany={activeCompany}
          onRefreshAudit={onRefreshAudit}
          showToast={showToast}
        />
      )}
    </div>
  );
}
