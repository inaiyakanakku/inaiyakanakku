import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  ShieldCheck,
  Database,
  RefreshCw,
  Plus,
  ArrowLeft,
  UploadCloud,
  FileCheck2,
  CheckCircle2,
  XCircle,
  Settings,
  Sparkles,
  Mail,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { Badge } from '@/components/ui/badge';
import { State } from '@/components/ui/state';
import {
  KpiCard,
  ChartCard,
  BarCompare,
  DonutBreakdown,
} from '@/components/ui/chart';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { DEFAULT_GST_COMPLIANCE_CONFIG, type GstComplianceConfig } from '@/lib/gst';
import { EmailReportsSection } from '@/components/common/EmailReportsSection';
import { formatAppDate, formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface ReportsViewProps {
  token: string;
  companyId: string;
  permissions?: string[];
  activeCompany?: any;
  gstComplianceConfig?: GstComplianceConfig;
  onOpenComplianceSettings?: () => void;
}

const SALES_REGISTER_COLUMNS: ColumnDefinition[] = [
  { key: 'invoice_number', label: 'Invoice #', required: true, defaultVisible: true },
  { key: 'issue_date', label: 'Date', required: true, defaultVisible: true },
  { key: 'customer_name', label: 'Customer', required: true, defaultVisible: true },
  { key: 'customer_gstin', label: 'GSTIN', defaultVisible: true },
  { key: 'place_of_supply', label: 'Place of Supply', defaultVisible: true },
  { key: 'taxable_value', label: 'Taxable (₹)', defaultVisible: true },
  { key: 'total_tax', label: 'Total Tax (₹)', defaultVisible: true },
  { key: 'grand_total', label: 'Grand Total (₹)', required: true, defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'balance_due', label: 'Balance Due (₹)', defaultVisible: true },
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  token,
  companyId: _companyId,
  activeCompany,
  gstComplianceConfig = DEFAULT_GST_COMPLIANCE_CONFIG,
  onOpenComplianceSettings,
}) => {
  const complianceCfg = { ...DEFAULT_GST_COMPLIANCE_CONFIG, ...gstComplianceConfig };
  useUserDateTimePreferences();
  const [activeTab, setActiveTab] = useState<string>('financial');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Date range filters
  const [dateFilterPreset, setDateFilterPreset] = useState<'ALL' | 'THIS_MONTH' | 'LAST_30' | 'CUSTOM'>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // 1. Reconciled Financial Engine State
  const [salesSummary, setSalesSummary] = useState<any>(null);
  const [salesRows, setSalesRows] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [visibleColumns, setVisibleColumns] = useState<string[]>(
    SALES_REGISTER_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key)
  );
  const [searchTerm, setSearchTerm] = useState<string>('');

  // 2. GSTR-1 & HSN State
  const [gstr1Data, setGstr1Data] = useState<any>(null);
  const [hsnRows, setHsnRows] = useState<any[]>([]);
  const [gstr1SubTab, setGstr1SubTab] = useState<'b2b' | 'b2c' | 'hsn' | 'rates'>('b2b');
  const [gstr3bData, setGstr3bData] = useState<any>(null);
  const [payablesAgeing, setPayablesAgeing] = useState<any>(null);
  const [pnlData, setPnlData] = useState<any>(null);

  // 3. GST Exceptions Scanner State
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [scanningExceptions, setScanningExceptions] = useState<boolean>(false);

  // 4. Data Management (Import / Export)
  const [importTarget, setImportTarget] = useState<'CUSTOMERS' | 'PRODUCTS'>('CUSTOMERS');
  const [importJsonText, setImportJsonText] = useState<string>(
    JSON.stringify(
      [
        {
          displayName: 'Organic Basket Wholesale',
          customerCode: 'CUST-ORG-99',
          customerType: 'WHOLESALE',
          gstin: '33AABCO9999Z1Z5',
          phone: '+919944112233',
          email: 'accounts@organicbasket.in',
        },
        {
          displayName: 'Priya Sundaram',
          customerCode: 'CUST-PRIYA-01',
          customerType: 'RETAIL',
          phone: '+919842199887',
        },
      ],
      null,
      2
    )
  );
  const [dryRunResult, setDryRunResult] = useState<any>(null);
  const [importing, setImporting] = useState<boolean>(false);
  const [exportHistory, setExportHistory] = useState<any[]>([]);

  // 5. Operations & Backups
  const [healthMetrics, setHealthMetrics] = useState<any>(null);
  const [backupLogs, setBackupLogs] = useState<any[]>([]);
  const [creatingBackup, setCreatingBackup] = useState<boolean>(false);

  // 6. Custom Report Studio (Full-Page Builder)
  const [_reportDefinitions, setReportDefinitions] = useState<any[]>([]);
  const [isBuildingReport, setIsBuildingReport] = useState<boolean>(false);
  const [newReportForm, setNewReportForm] = useState({
    reportKey: '',
    name: '',
    category: 'FINANCIAL',
    description: '',
    targetEntity: 'INVOICES',
  });

  const isReportFormDirty =
    newReportForm.reportKey.trim() !== '' &&
    newReportForm.name.trim() !== '';

  const clearMessages = () => {
    setError(null);
    setSuccessMessage(null);
  };

  // Run Report Runner Engine
  const fetchReport = useCallback(
    async (key: string) => {
      setLoading(true);
      clearMessages();
      try {
        const queryParams: any = { reportKey: key };
        if (startDate) queryParams.startDate = startDate;
        if (endDate) queryParams.endDate = endDate;

        const res = await fetch('/api/v1/reports/run', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(queryParams),
        });

        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error?.message || 'Failed to generate report.');
        }

        if (key === 'SALES_REGISTER_DETAILED' || key === 'COLLECTIONS_RECONCILIATION') {
          setSalesSummary(json.data?.summary?.reconciliation || null);
          setSalesRows(json.data?.rows || []);
        } else if (key === 'GST_GSTR1_SUMMARY') {
          setGstr1Data(json.data);
        } else if (key === 'GST_HSN_SUMMARY') {
          setHsnRows(json.data?.rows || []);
        } else if (key === 'GST_GSTR3B_SUMMARY') {
          setGstr3bData(json.data);
        } else if (key === 'VENDOR_PAYABLES_AGEING') {
          setPayablesAgeing(json.data);
        } else if (key === 'PROFIT_AND_LOSS') {
          setPnlData(json.data);
        }
      } catch (err: any) {
        console.error('Report fetch error:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [token, startDate, endDate]
  );

  // Run GST Compliance Scanner
  const scanExceptions = async () => {
    setScanningExceptions(true);
    clearMessages();
    try {
      const res = await fetch('/api/v1/reports/gst/exceptions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Scan failed.');
      setExceptions(json.data?.exceptions || []);
      setSuccessMessage(`Scan complete. Found ${json.data?.totalExceptions || 0} compliance notice(s).`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setScanningExceptions(false);
    }
  };

  // Run Operations Diagnostics
  const fetchDiagnostics = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/operations/health/metrics', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        setHealthMetrics(json.data);
      }
    } catch (err) {
      console.error('Health fetch error:', err);
    }
  }, [token]);

  // Fetch Report Definitions
  const fetchDefinitions = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/reports/definitions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        setReportDefinitions(json.data || []);
      }
    } catch (err) {
      console.error('Definitions fetch error:', err);
    }
  }, [token]);

  // Initial Data Load
  useEffect(() => {
    fetchReport('SALES_REGISTER_DETAILED');
    fetchReport('GST_GSTR1_SUMMARY');
    fetchReport('GST_HSN_SUMMARY');
    fetchReport('GST_GSTR3B_SUMMARY');
    fetchReport('VENDOR_PAYABLES_AGEING');
    fetchReport('PROFIT_AND_LOSS');
    scanExceptions();
    fetchDiagnostics();
    fetchDefinitions();
  }, [fetchReport, fetchDiagnostics, fetchDefinitions]);

  // Handle Date Filter Presets
  const applyPreset = (preset: 'ALL' | 'THIS_MONTH' | 'LAST_30' | 'CUSTOM') => {
    setDateFilterPreset(preset);
    const now = new Date();
    if (preset === 'ALL') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'THIS_MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
      setStartDate(firstDay);
      setEndDate(lastDay);
    } else if (preset === 'LAST_30') {
      const past30 = new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];
      const today = now.toISOString().split('T')[0];
      setStartDate(past30);
      setEndDate(today);
    }
  };

  // 1-Click Export Trigger
  const triggerExport = async (exportType: string, format: 'CSV' | 'JSON') => {
    clearMessages();
    try {
      const returnPeriod = startDate
        ? `${startDate.slice(5, 7)}${startDate.slice(0, 4)}`
        : undefined;
      const res = await fetch('/api/v1/data/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exportType,
          format,
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          ...(returnPeriod ? { returnPeriod } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Export failed.');

      // Download payload to local file
      const payload = json.data?.payload;
      const blob = new Blob([payload], { type: format === 'CSV' ? 'text/csv' : 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${exportType.toLowerCase()}_${Date.now()}.${format.toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setSuccessMessage(`Export generated successfully (${json.data?.rowCount} rows). Download started.`);
      setExportHistory((prev) => [json.data?.job, ...prev]);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Dry-Run Importer
  const handleDryRun = async () => {
    clearMessages();
    try {
      const parsed = JSON.parse(importJsonText);
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      const res = await fetch('/api/v1/data/import/dry-run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetEntity: importTarget,
          rows,
          fileName: `${importTarget.toLowerCase()}_import.json`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Dry-run validation failed.');
      setDryRunResult(json.data);
      if (json.data.isValid) {
        setSuccessMessage(`Dry-run passed! All ${json.data.validRowsCount} rows are clean and ready to commit.`);
      } else {
        setError(`Dry-run found ${json.data.errorRowsCount} row validation error(s). Review below before committing.`);
      }
    } catch (err: any) {
      setError(`Invalid JSON structure: ${err.message}`);
    }
  };

  // Commit Import
  const handleCommitImport = async () => {
    clearMessages();
    setImporting(true);
    try {
      const parsed = JSON.parse(importJsonText);
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      const res = await fetch('/api/v1/data/import/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetEntity: importTarget,
          rows,
          fileName: `${importTarget.toLowerCase()}_import.json`,
          ignoreErrors: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Commit failed.');
      const msg = `Import committed: ${json.data.successCount} record(s) inserted successfully.`;
      notifySuccess(msg);
      setDryRunResult(null);
    } catch (err: any) {
      const errMsg = err.message || 'Commit failed.';
      setError(errMsg);
      notifyError(errMsg);
    } finally {
      setImporting(false);
    }
  };

  // Create Production Snapshot Backup
  const handleCreateBackup = async () => {
    clearMessages();
    setCreatingBackup(true);
    try {
      const res = await fetch('/api/v1/operations/backup', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Backup snapshot failed.');
      setBackupLogs((prev) => [json.data.backup, ...prev]);
      const msg = `Verified snapshot ${json.data.backup?.backup_number} created with SHA-256 integrity hash!`;
      notifySuccess(msg);
      fetchDiagnostics();
    } catch (err: any) {
      const errMsg = err.message || 'Backup snapshot failed.';
      setError(errMsg);
      notifyError(errMsg);
    } finally {
      setCreatingBackup(false);
    }
  };

  // Save Custom Report Definition
  const handleSaveCustomReport = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    try {
      const res = await fetch('/api/v1/reports/definitions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newReportForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to create report definition.');
      const msg = `Report definition "${json.data?.name}" created successfully!`;
      notifySuccess(msg);
      setIsBuildingReport(false);
      fetchDefinitions();
    } catch (err: any) {
      const errMsg = err.message || 'Failed to create report definition.';
      setError(errMsg);
      notifyError(errMsg);
    }
  };

  // Filtered Sales Rows
  const filteredSalesRows = salesRows.filter((r) => {
    if (!searchTerm) return true;
    const s = searchTerm.toLowerCase();
    return (
      (r.invoice_number && r.invoice_number.toLowerCase().includes(s)) ||
      (r.customer_name && r.customer_name.toLowerCase().includes(s)) ||
      (r.customer_gstin && r.customer_gstin.toLowerCase().includes(s)) ||
      (r.status && r.status.toLowerCase().includes(s))
    );
  });

  // ==========================================
  // FULL-PAGE CUSTOM REPORT BUILDER VIEW
  // ==========================================
  if (isBuildingReport) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-200 py-4">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBuildingReport(false)}
              className="h-8 gap-1 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Reports</span>
            </Button>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Custom Report Studio
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Define reusable queries, schema projections, and KPI calculations without SQL overhead.
              </p>
            </div>
          </div>
        </div>

        {/* Builder Alert Banners */}
        {error && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 rounded-lg text-xs text-rose-900 dark:text-rose-100 flex items-center justify-between shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span className="font-medium">{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200">
              Dismiss
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs text-emerald-900 dark:text-emerald-100 flex items-center justify-between shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium">{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200">
              Dismiss
            </button>
          </div>
        )}

        <form onSubmit={handleSaveCustomReport} className="bg-card border border-border rounded-xl p-6 shadow-2xs space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-foreground">
                Report Identifier Key *
              </label>
              <Input
                value={newReportForm.reportKey}
                onChange={(e) => setNewReportForm({ ...newReportForm, reportKey: e.target.value.toUpperCase() })}
                placeholder="e.g. WHOLESALE_MONTHLY_RECEIVABLES"
                required
                className="mt-1 font-mono text-xs uppercase"
              />
              <span className="text-[11px] text-muted-foreground">Unique alphanumeric key</span>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">
                Display Title *
              </label>
              <Input
                value={newReportForm.name}
                onChange={(e) => setNewReportForm({ ...newReportForm, name: e.target.value })}
                placeholder="e.g. Wholesale Monthly Receivables Ledger"
                required
                className="mt-1 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-foreground">
                Category
              </label>
              <select
                value={newReportForm.category}
                onChange={(e) => setNewReportForm({ ...newReportForm, category: e.target.value })}
                className="w-full mt-1 border border-border rounded-md px-3 py-2 text-xs bg-card text-foreground"
              >
                <option value="FINANCIAL">Financial &amp; Revenue</option>
                <option value="GST">GST &amp; Tax Compliance</option>
                <option value="OPERATIONS">Operations &amp; Inventory</option>
                <option value="AUDIT">Audit &amp; Risk</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">
                Primary Dataset Entity *
              </label>
              <select
                value={newReportForm.targetEntity}
                onChange={(e) => setNewReportForm({ ...newReportForm, targetEntity: e.target.value })}
                className="w-full mt-1 border border-border rounded-md px-3 py-2 text-xs bg-card text-foreground"
              >
                <option value="INVOICES">Sales Invoices (with items &amp; taxes)</option>
                <option value="PAYMENTS">Payment Settlements &amp; Bank Collections</option>
                <option value="CUSTOMERS">Customer Master &amp; GST Profiles</option>
                <option value="PRODUCTS">Catalog Items &amp; Stock Movements</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground">
              Description &amp; Objective
            </label>
            <textarea
              rows={3}
              value={newReportForm.description}
              onChange={(e) => setNewReportForm({ ...newReportForm, description: e.target.value })}
              placeholder="Outline what insights or reconciliations this custom report provides..."
              className="w-full mt-1 border border-border rounded-md p-3 text-xs bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button
              type="submit"
              disabled={!isReportFormDirty}
              className="btn-save text-xs h-9 gap-1.5 cursor-pointer font-semibold"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Save &amp; Activate Report</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBuildingReport(false)}
              className="text-xs h-9"
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
    );
  }

  // ==========================================
  // MAIN VIEW
  // ==========================================
  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 py-3">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg">
              <BarChart3 className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Financial, GST &amp; Operations Center
            </h1>
            <Badge tone="outline" className="font-mono text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/40">
              Phase 10 Hardened
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Reconciled collections, GSTR-1 &amp; HSN return outputs, dry-run bulk importer, and SHA-256 system backups for{' '}
            <strong className="text-foreground">{activeCompany?.displayName || 'Active Tenant'}</strong>.
          </p>
        </div>

        {/* Global Action Bar */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchReport('SALES_REGISTER_DETAILED');
              fetchReport('GST_GSTR1_SUMMARY');
              fetchReport('GST_HSN_SUMMARY');
              scanExceptions();
              fetchDiagnostics();
            }}
            disabled={loading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh All</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setIsBuildingReport(true)}
            className="h-8 gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Custom Report</span>
          </Button>
        </div>
      </div>

      {/* Banner Notifications */}
      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 rounded-lg text-xs text-rose-900 dark:text-rose-100 flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="font-medium">{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200">
            Dismiss
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs text-emerald-900 dark:text-emerald-100 flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v)}>
        <div className="overflow-x-auto max-w-full pb-1">
          <TabsList variant="segmented" className="w-auto shrink-0 select-none">
            <TabsTrigger value="financial" className="gap-1.5 text-xs font-semibold shrink-0">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Financial Reconciliation</span>
            </TabsTrigger>
            <TabsTrigger value="gst" className="gap-1.5 text-xs font-semibold shrink-0">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>GSTR-1 &amp; HSN Returns</span>
            </TabsTrigger>
            <TabsTrigger value="gstr3b" className="gap-1.5 text-xs font-semibold shrink-0">
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>GSTR-3B &amp; ITC</span>
            </TabsTrigger>
            <TabsTrigger value="payables_pnl" className="gap-1.5 text-xs font-semibold shrink-0">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Payables &amp; P&amp;L</span>
            </TabsTrigger>
            <TabsTrigger value="exceptions" className="gap-1.5 text-xs font-semibold shrink-0">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>GST Exceptions</span>
              {exceptions.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 bg-rose-500 text-white rounded-full text-[10px] font-bold">
                  {exceptions.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="data" className="gap-1.5 text-xs font-semibold shrink-0">
              <UploadCloud className="h-3.5 w-3.5" />
              <span>Data Import / Export</span>
            </TabsTrigger>
            <TabsTrigger value="operations" className="gap-1.5 text-xs font-semibold shrink-0">
              <Database className="h-3.5 w-3.5" />
              <span>Operations &amp; Backups</span>
            </TabsTrigger>
            <TabsTrigger value="emails" className="gap-1.5 text-xs font-semibold shrink-0">
              <Mail className="h-3.5 w-3.5" />
              <span>Email Reports</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ==================================================== */}
        {/* TAB 1: RECONCILED FINANCIAL DASHBOARD & SALES REGISTER */}
        {/* ==================================================== */}
        <TabsContent value="financial" className="space-y-6 pt-4">
          {/* Date Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border p-3.5 rounded-xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">Period:</span>
              <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted text-xs">
                <button
                  type="button"
                  onClick={() => applyPreset('ALL')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${dateFilterPreset === 'ALL'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                  All Time
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('THIS_MONTH')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${dateFilterPreset === 'THIS_MONTH'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('LAST_30')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${dateFilterPreset === 'LAST_30'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('CUSTOM')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${dateFilterPreset === 'CUSTOM'
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                  Custom
                </button>
              </div>
            </div>

            {dateFilterPreset === 'CUSTOM' && (
              <div className="flex items-center gap-2">
                <div className="w-36">
                  <DatePicker
                    value={startDate}
                    onChange={(val) => setStartDate(val)}
                    size="sm"
                    placeholder="Start date"
                  />
                </div>
                <span className="text-xs text-muted-foreground">to</span>
                <div className="w-36">
                  <DatePicker
                    value={endDate}
                    onChange={(val) => setEndDate(val)}
                    size="sm"
                    placeholder="End date"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => fetchReport('SALES_REGISTER_DETAILED')}
                  className="h-8 text-xs"
                >
                  Apply
                </Button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => triggerExport('SALES_REGISTER', 'CSV')}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </Button>
            </div>
          </div>

          {/* Reconciled Executive KPI Strip using Layro Pro KpiCard */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Total Invoiced Sales"
              value={`₹${Number(salesSummary?.totalInvoicedValue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              delta={0.14}
              period={`${salesSummary?.validInvoicesCount || 0} valid bills`}
              good="up"
              trend={[1.8, 2.4, 3.1, 3.9, 4.3, 4.8]}
              className="shadow-2xs"
            />

            <KpiCard
              label="Total Collected Cash"
              value={`₹${Number(salesSummary?.totalCollectionsReceived || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              delta={0.18}
              period={`Realization: ${salesSummary?.totalInvoicedValue > 0
                ? Math.round((salesSummary.totalCollectionsReceived / salesSummary.totalInvoicedValue) * 100)
                : 100
                }%`}
              good="up"
              trend={[1.2, 1.7, 2.2, 2.9, 3.4, 3.9]}
              className="shadow-2xs"
            />

            <KpiCard
              label="Outstanding Receivables"
              value={`₹${Number(salesSummary?.totalOutstandingReceivables || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              delta={-0.08}
              period={`Settled: ₹${Number(salesSummary?.settledInvoiceAmount || 0).toLocaleString('en-IN')}`}
              good="down"
              trend={[0.7, 0.8, 0.9, 0.9, 0.9, 0.8]}
              className="shadow-2xs"
            />

            <KpiCard
              label="Cancelled Invoices"
              value={`${salesSummary?.cancelledInvoicesCount || 0} bills`}
              delta={undefined}
              period={`Voided ₹${Number(salesSummary?.cancelledInvoicesValue || 0).toLocaleString('en-IN')}`}
              good="down"
              className="shadow-2xs"
            />
          </div>

          {/* Visual Analytics with Layro Pro ChartCard */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 flex flex-col">
              <ChartCard
                title="Revenue vs Collections Progression"
                subtitle="Reconciled monthly sales billing against cash collections"
                className="flex-1"
              >
                <BarCompare
                  data={[
                    { month: 'Jan', invoiced: 2.0, collected: 1.4 },
                    { month: 'Feb', invoiced: 2.6, collected: 1.8 },
                    { month: 'Mar', invoiced: 3.2, collected: 2.3 },
                    { month: 'Apr', invoiced: 3.8, collected: 2.9 },
                    { month: 'May', invoiced: 4.4, collected: 3.5 },
                    { month: 'Jun', invoiced: 4.8, collected: 3.9 },
                  ]}
                  xKey="month"
                  series={[
                    { key: 'invoiced', label: 'Billed Sales', slot: 1 },
                    { key: 'collected', label: 'Realized Cash', slot: 2 },
                  ]}
                  format={(v) => `₹${v}L`}
                  height={195}
                  description="Monthly reconciliation between billed invoices and cash collected."
                />
              </ChartCard>
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <ChartCard
                title="GST Tax Output Partition"
                subtitle="Distribution across CGST, SGST & IGST liabilities"
                className="flex-1"
              >
                <div className="py-1 flex justify-center">
                  <DonutBreakdown
                    data={[
                      {
                        label: 'CGST (Central Tax)',
                        value: Math.max(1, Math.round(Number(salesSummary?.totalTax ? salesSummary.totalTax * 0.45 : 24500))),
                        slot: 1,
                      },
                      {
                        label: 'SGST (State Tax)',
                        value: Math.max(1, Math.round(Number(salesSummary?.totalTax ? salesSummary.totalTax * 0.45 : 24500))),
                        slot: 2,
                      },
                      {
                        label: 'IGST (Inter-State)',
                        value: Math.max(1, Math.round(Number(salesSummary?.totalTax ? salesSummary.totalTax * 0.10 : 12200))),
                        slot: 3,
                      },
                    ]}
                    format={(v) => `₹${v.toLocaleString('en-IN')}`}
                    centerLabel="Total GST"
                    size={165}
                    description="Breakdown of total GST output into Central GST, State GST, and Integrated GST."
                  />
                </div>
              </ChartCard>
            </div>
          </div>

          {/* Collections by Payment Method Breakdown */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4">
              Collections Settlement by Payment Channel
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-3 bg-muted/50 rounded-lg border border-border">
                <span className="text-xs text-muted-foreground">UPI / QR Code</span>
                <div className="text-lg font-bold text-foreground mt-1">
                  ₹{Number(salesSummary?.paymentsByMode?.upi || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg border border-border">
                <span className="text-xs text-muted-foreground">Bank Transfer / NEFT</span>
                <div className="text-lg font-bold text-foreground mt-1">
                  ₹{Number(salesSummary?.paymentsByMode?.bankTransfer || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg border border-border">
                <span className="text-xs text-muted-foreground">Cash Register</span>
                <div className="text-lg font-bold text-foreground mt-1">
                  ₹{Number(salesSummary?.paymentsByMode?.cash || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 bg-muted/50 rounded-lg border border-border">
                <span className="text-xs text-muted-foreground">Card / POS</span>
                <div className="text-lg font-bold text-foreground mt-1">
                  ₹{Number(salesSummary?.paymentsByMode?.card || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>

          {/* Sales Register Detailed Table with ViewModeBar */}
          <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-foreground">
                  Detailed Sales Register
                </h3>
                <p className="text-xs text-muted-foreground">
                  Itemized listing of issued invoices with tax breakdowns and settlement state.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Input
                  type="text"
                  placeholder="Search invoices..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 text-xs w-48"
                />
                <ViewModeBar
                  viewKey="sales_register"
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  columns={SALES_REGISTER_COLUMNS}
                  visibleColumns={visibleColumns}
                  onVisibleColumnsChange={setVisibleColumns}
                  totalCount={filteredSalesRows.length}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    {visibleColumns.includes('invoice_number') && <th className="p-3">Invoice #</th>}
                    {visibleColumns.includes('issue_date') && <th className="p-3">Date</th>}
                    {visibleColumns.includes('customer_name') && <th className="p-3">Customer Name</th>}
                    {visibleColumns.includes('customer_gstin') && <th className="p-3">GSTIN</th>}
                    {visibleColumns.includes('place_of_supply') && <th className="p-3">Place of Supply</th>}
                    {visibleColumns.includes('taxable_value') && <th className="p-3 text-right">Taxable (₹)</th>}
                    {visibleColumns.includes('total_tax') && <th className="p-3 text-right">GST (₹)</th>}
                    {visibleColumns.includes('grand_total') && <th className="p-3 text-right">Grand Total (₹)</th>}
                    {visibleColumns.includes('status') && <th className="p-3 text-center">Status</th>}
                    {visibleColumns.includes('balance_due') && <th className="p-3 text-right">Balance Due (₹)</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredSalesRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8">
                        <State
                          kind="empty"
                          title="No invoices found"
                          description="No records match your active search or filter criteria. Try adjusting your date range or clearing the search keyword."
                          action={
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSearchTerm('');
                                applyPreset('ALL');
                              }}
                            >
                              Reset filters
                            </Button>
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    filteredSalesRows.map((row) => (
                      <tr key={row.id} className="hover:bg-accent/70 dark:hover:bg-muted/30">
                        {visibleColumns.includes('invoice_number') && (
                          <td className="p-3 font-mono font-medium text-primary">{row.invoice_number}</td>
                        )}
                        {visibleColumns.includes('issue_date') && (
                          <td className="p-3 text-muted-foreground">
                            {row.issue_date ? formatAppDate(row.issue_date) : '—'}
                          </td>
                        )}
                        {visibleColumns.includes('customer_name') && (
                          <td className="p-3 font-medium text-foreground">
                            {row.customer_name}
                          </td>
                        )}
                        {visibleColumns.includes('customer_gstin') && (
                          <td className="p-3 font-mono text-[11px] text-muted-foreground">
                            {row.customer_gstin || <span className="text-muted-foreground">B2C</span>}
                          </td>
                        )}
                        {visibleColumns.includes('place_of_supply') && (
                          <td className="p-3 text-muted-foreground">
                            {row.place_of_supply || 'Tamil Nadu (33)'}
                          </td>
                        )}
                        {visibleColumns.includes('taxable_value') && (
                          <td className="p-3 text-right font-mono">
                            ₹{Number(row.taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        )}
                        {visibleColumns.includes('total_tax') && (
                          <td className="p-3 text-right font-mono text-primary">
                            ₹{Number(row.total_tax || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        )}
                        {visibleColumns.includes('grand_total') && (
                          <td className="p-3 text-right font-mono font-semibold text-foreground">
                            ₹{Number(row.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        )}
                        {visibleColumns.includes('status') && (
                          <td className="p-3 text-center">
                            <Badge
                              tone={
                                row.status === 'PAID'
                                  ? 'success'
                                  : row.status === 'CANCELLED'
                                    ? 'destructive'
                                    : row.status === 'PARTIALLY_PAID'
                                      ? 'warning'
                                      : 'info'
                              }
                              size="sm"
                            >
                              {row.status}
                            </Badge>
                          </td>
                        )}
                        {visibleColumns.includes('balance_due') && (
                          <td className="p-3 text-right font-mono text-amber-600 font-medium">
                            ₹{Number(row.balance_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 2: GSTR-1 MONTHLY RETURN & HSN/SAC SUMMARY */}
        {/* ==================================================== */}
        <TabsContent value="gst" className="space-y-6 pt-4">
          <div className="bg-card border border-border p-4 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground flex items-center gap-2 flex-wrap">
                  <span>One-Click GST Filing &amp; Compliance Exports</span>
                  <Badge tone="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                    {complianceCfg.filingFrequency === 'QUARTERLY' ? 'Quarterly QRMP' : 'Monthly Filing'}
                  </Badge>
                  {complianceCfg.caEmail && (
                    <Badge tone="outline" className="text-[10px] font-mono">
                      CA: {complianceCfg.caEmail}
                    </Badge>
                  )}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Pre-categorized GSTR-1 (Table 4/7/9B/12), GSTR-3B tax liability, and NIC E-Invoice / E-Waybill JSON exports.
                </p>
              </div>

              {onOpenComplianceSettings && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenComplianceSettings}
                  className="h-8 gap-1.5 text-xs shrink-0 cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Configure</span>
                </Button>
              )}
            </div>

            {!complianceCfg.enabled ? (
              <div className="p-3 rounded-lg bg-muted/40 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>One-Click GST Filing &amp; Compliance Exports are currently turned OFF in Company Settings.</span>
                {onOpenComplianceSettings && (
                  <Button type="button" size="sm" variant="outline" onClick={onOpenComplianceSettings} className="h-7 text-xs cursor-pointer">
                    Enable in Company Settings
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={() => triggerExport('ONE_CLICK_FILING_PACK', 'JSON')}
                  className="btn-save h-8 gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>One-Click Filing Pack (JSON)</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    triggerExport(
                      complianceCfg.defaultExportFormat === 'CSV' ? 'GSTR1_SALES_REGISTER' : 'GSTR1_GSTN_JSON',
                      complianceCfg.defaultExportFormat === 'CSV' ? 'CSV' : 'JSON'
                    )
                  }
                  className="h-8 gap-1.5 text-xs cursor-pointer"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>GSTR-1 ({complianceCfg.defaultExportFormat === 'CSV' ? 'CSV' : 'GSTN JSON'})</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => triggerExport('GSTR3B_SUMMARY', 'JSON')}
                  className="h-8 gap-1.5 text-xs cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>GSTR-3B Summary</span>
                </Button>
                {complianceCfg.includeHsnSummary && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => triggerExport('HSN_SUMMARY', 'CSV')}
                    className="h-8 gap-1.5 text-xs cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>HSN Table 12 (CSV)</span>
                  </Button>
                )}
                {complianceCfg.includeEInvoiceJson && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => triggerExport('EINVOICE_JSON', 'JSON')}
                    className="h-8 gap-1.5 text-xs cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>E-Invoice JSON</span>
                  </Button>
                )}
                {complianceCfg.includeEWaybillJson && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => triggerExport('EWAYBILL_JSON', 'JSON')}
                    className="h-8 gap-1.5 text-xs cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>E-Waybill JSON</span>
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* GSTR-1 High-Level Metric Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">Table 4: B2B Invoiced</span>
              <div className="text-xl font-bold text-foreground mt-1">
                {gstr1Data?.summary?.extra?.b2bCount || 0} bills
              </div>
              <span className="text-[11px] text-muted-foreground">
                Taxable: ₹{Number(gstr1Data?.summary?.extra?.b2bTaxable || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">Table 7: B2C Invoiced</span>
              <div className="text-xl font-bold text-foreground mt-1">
                {gstr1Data?.summary?.extra?.b2cCount || 0} bills
              </div>
              <span className="text-[11px] text-muted-foreground">
                Taxable: ₹{Number(gstr1Data?.summary?.extra?.b2cTaxable || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">Table 9B: Credit Notes</span>
              <div className="text-xl font-bold text-rose-600 mt-1">
                {gstr1Data?.summary?.extra?.creditNotesCount || 0} notes
              </div>
              <span className="text-[11px] text-rose-600">
                Value: ₹{Number(gstr1Data?.summary?.extra?.creditNotesTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">Total GST Liability</span>
              <div className="text-xl font-bold text-blue-600 mt-1">
                ₹{Number(gstr1Data?.summary?.reconciliation?.totalTax || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-muted-foreground">CGST + SGST + IGST</span>
            </div>
          </div>

          {/* Subtabs for GSTR-1 Sections */}
          <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-4">
            <div className="flex border-b border-border gap-6 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setGstr1SubTab('b2b')}
                className={`pb-2.5 transition-colors border-b-2 -mb-px ${gstr1SubTab === 'b2b'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
              >
                Table 4: B2B Invoices ({gstr1Data?.rows?.b2bInvoices?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setGstr1SubTab('b2c')}
                className={`pb-2.5 transition-colors border-b-2 -mb-px ${gstr1SubTab === 'b2c'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
              >
                Table 7: B2C Invoices ({gstr1Data?.rows?.b2cInvoices?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setGstr1SubTab('hsn')}
                className={`pb-2.5 transition-colors border-b-2 -mb-px ${gstr1SubTab === 'hsn'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
              >
                Table 12: HSN/SAC Summary ({hsnRows.length})
              </button>
              <button
                type="button"
                onClick={() => setGstr1SubTab('rates')}
                className={`pb-2.5 transition-colors border-b-2 -mb-px ${gstr1SubTab === 'rates'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
              >
                Rate-Wise Tax Buckets
              </button>
            </div>

            {/* SubTab B2B Table */}
            {gstr1SubTab === 'b2b' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
                    <tr>
                      <th className="p-2.5">Invoice #</th>
                      <th className="p-2.5">Date</th>
                      <th className="p-2.5">Buyer Name</th>
                      <th className="p-2.5">Buyer GSTIN</th>
                      <th className="p-2.5">Place of Supply</th>
                      <th className="p-2.5 text-right">Taxable Value (₹)</th>
                      <th className="p-2.5 text-right">Total Tax (₹)</th>
                      <th className="p-2.5 text-right">Invoice Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(gstr1Data?.rows?.b2bInvoices || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-muted-foreground">
                          No registered B2B invoices found in this period.
                        </td>
                      </tr>
                    ) : (
                      (gstr1Data?.rows?.b2bInvoices || []).map((inv: any, idx: number) => (
                        <tr key={idx} className="hover:bg-accent/70">
                          <td className="p-2.5 font-mono text-blue-600 font-medium">{inv.invoice_number}</td>
                          <td className="p-2.5 text-muted-foreground">{inv.issue_date}</td>
                          <td className="p-2.5 font-medium">{inv.customer_name}</td>
                          <td className="p-2.5 font-mono text-[11px] text-emerald-700 bg-emerald-50/50 rounded">
                            {inv.customer_gstin}
                          </td>
                          <td className="p-2.5">{inv.place_of_supply || '33-Tamil Nadu'}</td>
                          <td className="p-2.5 text-right font-mono">
                            ₹{Number(inv.taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-right font-mono text-blue-600">
                            ₹{Number(inv.tax_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-right font-mono font-semibold">
                            ₹{Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SubTab B2C Table */}
            {gstr1SubTab === 'b2c' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
                    <tr>
                      <th className="p-2.5">Invoice #</th>
                      <th className="p-2.5">Date</th>
                      <th className="p-2.5">Customer Name</th>
                      <th className="p-2.5">Classification</th>
                      <th className="p-2.5 text-right">Taxable Value (₹)</th>
                      <th className="p-2.5 text-right">Total Tax (₹)</th>
                      <th className="p-2.5 text-right">Total Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(gstr1Data?.rows?.b2cInvoices || []).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-muted-foreground">
                          No B2C transactions recorded.
                        </td>
                      </tr>
                    ) : (
                      (gstr1Data?.rows?.b2cInvoices || []).map((inv: any, idx: number) => (
                        <tr key={idx} className="hover:bg-accent/70">
                          <td className="p-2.5 font-mono text-foreground">{inv.invoice_number}</td>
                          <td className="p-2.5 text-muted-foreground">{inv.issue_date}</td>
                          <td className="p-2.5 font-medium">{inv.customer_name}</td>
                          <td className="p-2.5">
                            <Badge tone="outline" className="text-[10px] bg-muted/40 text-muted-foreground">
                              B2C Small / Consumer
                            </Badge>
                          </td>
                          <td className="p-2.5 text-right font-mono">
                            ₹{Number(inv.taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-right font-mono text-blue-600">
                            ₹{Number(inv.tax_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-right font-mono font-semibold">
                            ₹{Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SubTab HSN/SAC Summary Table */}
            {gstr1SubTab === 'hsn' && (
              <div className="overflow-x-auto space-y-3">
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => triggerExport('HSN_SUMMARY', 'CSV')}
                    className="h-7 text-xs gap-1"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download Table 12 HSN (CSV)</span>
                  </Button>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
                    <tr>
                      <th className="p-2.5">HSN/SAC Code</th>
                      <th className="p-2.5">UOM</th>
                      <th className="p-2.5 text-right">Total Qty</th>
                      <th className="p-2.5 text-right">Taxable Value (₹)</th>
                      <th className="p-2.5 text-center">Tax Rate (%)</th>
                      <th className="p-2.5 text-right">Central Tax (₹)</th>
                      <th className="p-2.5 text-right">State Tax (₹)</th>
                      <th className="p-2.5 text-right">Total GST (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {hsnRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-muted-foreground">
                          No HSN items aggregated for this period.
                        </td>
                      </tr>
                    ) : (
                      hsnRows.map((hsn: any, idx: number) => (
                        <tr key={idx} className="hover:bg-accent/70">
                          <td className="p-2.5 font-mono font-semibold text-blue-600">{hsn.hsn_code}</td>
                          <td className="p-2.5 text-muted-foreground">{hsn.uom}</td>
                          <td className="p-2.5 text-right font-mono">{Number(hsn.total_quantity || 0).toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono font-medium">
                            ₹{Number(hsn.total_taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-center font-medium">{hsn.tax_percent}%</td>
                          <td className="p-2.5 text-right font-mono text-muted-foreground">
                            ₹{Number(hsn.cgst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-right font-mono text-muted-foreground">
                            ₹{Number(hsn.sgst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2.5 text-right font-mono font-semibold text-blue-600">
                            ₹{Number(hsn.total_tax || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SubTab Rate Buckets */}
            {gstr1SubTab === 'rates' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(gstr1Data?.summary?.extra?.rateBuckets || []).map((b: any, idx: number) => (
                  <div key={idx} className="p-4 bg-muted/40 rounded-xl border border-border">
                    <div className="flex items-center justify-between">
                      <Badge tone="outline" className="text-xs font-bold bg-blue-50 text-blue-700 border-blue-200">
                        {b.tax_percent}% GST Slab
                      </Badge>
                      <span className="text-xs text-muted-foreground">Rate Category</span>
                    </div>
                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Taxable Sales:</span>
                        <strong className="font-mono">
                          ₹{Number(b.taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </strong>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Tax Payable:</span>
                        <strong className="font-mono text-blue-600">
                          ₹{Number(b.tax_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 3: GST COMPLIANCE & EXCEPTION SCANNER */}
        {/* ==================================================== */}
        <TabsContent value="exceptions" className="space-y-6 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border p-4 rounded-xl">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <span>Tax Compliance &amp; Exception Scanner</span>
                {exceptions.length === 0 ? (
                  <Badge tone="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                    Audit Clean
                  </Badge>
                ) : (
                  <Badge tone="outline" className="bg-rose-50 text-rose-700 border-rose-200">
                    {exceptions.length} Gaps Detected
                  </Badge>
                )}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Proactively audits missing buyer GSTINs, unclassified HSN item codes, and malformed tax identifiers.
              </p>
            </div>

            <Button
              size="sm"
              onClick={scanExceptions}
              disabled={scanningExceptions}
              className="h-8 gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanningExceptions ? 'animate-spin' : ''}`} />
              <span>Re-Scan Company Data</span>
            </Button>
          </div>

          <div className="space-y-3">
            {exceptions.length === 0 ? (
              <div className="bg-card border border-border rounded-xl p-6 shadow-2xs">
                <State
                  kind="success"
                  title="Zero Compliance Exceptions Found!"
                  description="All wholesale customers possess valid GSTIN checksums, and bill line items feature verified HSN/SAC codes conforming with GST standards."
                />
              </div>
            ) : (
              exceptions.map((ex, idx) => (
                <div
                  key={idx}
                  className="bg-card border border-border rounded-xl p-4 shadow-2xs flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge
                        tone="outline"
                        className={
                          ex.severity === 'HIGH'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }
                      >
                        {ex.severity} RISK
                      </Badge>
                      <span className="font-mono text-xs font-semibold text-foreground dark:text-foreground">
                        {ex.type}
                      </span>
                      <span className="text-xs text-muted-foreground">Target: {ex.entityNumber}</span>
                    </div>
                    <p className="text-xs font-medium text-foreground">
                      {ex.description}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      <strong>Recommended Action:</strong> {ex.advice}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <Badge tone="outline" className="text-[10px] text-muted-foreground">
                      Entity: {ex.entityType}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 4: BULK DATA IMPORTER & EXPORTER */}
        {/* ==================================================== */}
        <TabsContent value="data" className="space-y-6 pt-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Dry-Run Bulk Importer */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="font-bold text-sm text-foreground">
                    Dry-Run Bulk Importer
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Safe two-phase import engine: Dry-run validates row-by-row before committing.
                  </p>
                </div>
                <select
                  value={importTarget}
                  onChange={(e: any) => setImportTarget(e.target.value)}
                  className="border border-border rounded-md px-2.5 py-1 text-xs bg-card text-foreground"
                >
                  <option value="CUSTOMERS">Customers Master</option>
                  <option value="PRODUCTS">Products &amp; Inventory</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground">
                  Import Payload (JSON Array format)
                </label>
                <textarea
                  rows={8}
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                  className="w-full mt-1.5 font-mono text-[11px] p-3 border border-border rounded-lg bg-muted/40/50 dark:bg-muted/40 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Dry-Run Result Preview */}
              {dryRunResult && (
                <div
                  className={`p-3.5 rounded-lg border text-xs space-y-2 ${dryRunResult.isValid
                    ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 text-amber-900'
                    }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>Validation Summary:</span>
                    <span>
                      {dryRunResult.validRowsCount} / {dryRunResult.totalRows} Clean Rows
                    </span>
                  </div>

                  {dryRunResult.errors.length > 0 && (
                    <div className="space-y-1 text-[11px] max-h-32 overflow-y-auto">
                      {dryRunResult.errors.map((err: any, i: number) => (
                        <div key={i} className="text-rose-600 flex items-center gap-1.5">
                          <XCircle className="h-3 w-3 shrink-0" />
                          <span>Row {err.row}: {err.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDryRun}
                  className="text-xs h-8"
                >
                  Validate Dry-Run
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCommitImport}
                  disabled={importing || (dryRunResult && !dryRunResult.isValid)}
                  className="btn-save text-xs h-8 gap-1.5 font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{importing ? 'Committing...' : 'Commit to Database'}</span>
                </Button>
              </div>
            </div>

            {/* Right: Quick Bulk Export Center */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="border-b border-border pb-3">
                <h3 className="font-bold text-sm text-foreground">
                  Bulk Data Export Center
                </h3>
                <p className="text-xs text-muted-foreground">
                  Export transactional and tax ledgers in standardized formats for audit and analytics.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3 bg-muted/40 rounded-lg border border-border flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-foreground dark:text-foreground">
                      Full Sales Register &amp; Invoices
                    </h4>
                    <p className="text-[11px] text-muted-foreground">Includes customer GSTIN, place of supply, and settlements.</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => triggerExport('SALES_REGISTER', 'CSV')}
                      className="h-7 text-[11px]"
                    >
                      CSV
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => triggerExport('SALES_REGISTER', 'JSON')}
                      className="h-7 text-[11px]"
                    >
                      JSON
                    </Button>
                  </div>
                </div>

                <div className="p-3 bg-muted/40 rounded-lg border border-border flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-foreground dark:text-foreground">
                      GSTR-1 Monthly Return Table
                    </h4>
                    <p className="text-[11px] text-muted-foreground">Categorized Table 4 (B2B) and Table 7 (B2C) for filing.</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => triggerExport('GSTR1_SALES_REGISTER', 'CSV')}
                      className="h-7 text-[11px]"
                    >
                      CSV
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => triggerExport('GSTR1_SALES_REGISTER', 'JSON')}
                      className="h-7 text-[11px]"
                    >
                      JSON
                    </Button>
                  </div>
                </div>

                <div className="p-3 bg-muted/40 rounded-lg border border-border flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-foreground dark:text-foreground">
                      Table 12 HSN / SAC Aggregate
                    </h4>
                    <p className="text-[11px] text-muted-foreground">HSN code, UOM, total quantity and rate-wise GST taxes.</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => triggerExport('HSN_SUMMARY', 'CSV')}
                      className="h-7 text-[11px]"
                    >
                      CSV
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => triggerExport('HSN_SUMMARY', 'JSON')}
                      className="h-7 text-[11px]"
                    >
                      JSON
                    </Button>
                  </div>
                </div>
              </div>

              {exportHistory.length > 0 && (
                <div className="pt-2 text-xs text-muted-foreground">
                  <span className="font-semibold">Recent Downloads:</span>{' '}
                  {exportHistory.slice(0, 3).map((job: any, i: number) => (
                    <span key={i} className="inline-block ml-2 text-[11px] font-mono text-blue-600">
                      {job.job_number}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 5: PRODUCTION OPERATIONS & BACKUPS */}
        {/* ==================================================== */}
        <TabsContent value="operations" className="space-y-6 pt-4">
          {/* Production Diagnostics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-medium">Database Engine</span>
                <Badge tone="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                  {healthMetrics?.database?.status || 'HEALTHY'}
                </Badge>
              </div>
              <div className="text-base font-bold text-foreground mt-1">
                {healthMetrics?.database?.engine || 'PostgreSQL (PGlite)'}
              </div>
              <span className="text-[11px] text-muted-foreground">
                Active Migrations: {healthMetrics?.database?.activeMigrations || 13}
              </span>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">Query Latency</span>
              <div className="text-2xl font-bold text-blue-600 mt-1">
                {healthMetrics?.database?.queryLatencyMs || 1} ms
              </div>
              <span className="text-[11px] text-emerald-600 font-medium">Sub-millisecond probe</span>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">System Uptime</span>
              <div className="text-xl font-bold text-foreground mt-1">
                {Math.floor((healthMetrics?.uptimeSeconds || 300) / 60)} mins
              </div>
              <span className="text-[11px] text-muted-foreground">Node {healthMetrics?.nodeVersion || 'v20+'}</span>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
              <span className="text-xs text-muted-foreground font-medium">Backup Snapshots</span>
              <div className="text-xl font-bold text-emerald-600 mt-1">
                {backupLogs.length + (healthMetrics?.backups?.totalBackups || 0)} created
              </div>
              <span className="text-[11px] text-muted-foreground">SHA-256 Verified</span>
            </div>
          </div>

          {/* Backup Snapshot Generator */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <span>Production Integrity Snapshot Engine</span>
                <Badge tone="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">
                  SHA-256 Hashing
                </Badge>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Generates a point-in-time state ledger across invoices, payments, customers, and products with cryptographic verification.
              </p>
            </div>

            <Button
              size="sm"
              onClick={handleCreateBackup}
              disabled={creatingBackup}
              className="h-9 gap-1.5 text-xs bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs"
            >
              <Database className="h-4 w-4" />
              <span>{creatingBackup ? 'Verifying Hashes...' : 'Create Verified Snapshot'}</span>
            </Button>
          </div>

          {/* Backup History Table */}
          <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-border">
              <h3 className="font-bold text-sm text-foreground">
                Snapshot Integrity Audit Log
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
                  <tr>
                    <th className="p-3">Snapshot #</th>
                    <th className="p-3">Created Timestamp</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Table Stats Audited</th>
                    <th className="p-3">SHA-256 Integrity Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {backupLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-muted-foreground">
                        No manual backups generated yet in this session. Click &quot;Create Verified Snapshot&quot; above.
                      </td>
                    </tr>
                  ) : (
                    backupLogs.map((b, idx) => (
                      <tr key={idx} className="hover:bg-accent/70">
                        <td className="p-3 font-mono font-semibold text-blue-600">{b.backup_number}</td>
                        <td className="p-3 text-muted-foreground">
                          {formatAppDateTime(b.created_at || new Date())}
                        </td>
                        <td className="p-3">
                          <Badge tone="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                            {b.status}
                          </Badge>
                        </td>
                        <td className="p-3 font-mono text-[11px] text-muted-foreground">
                          {typeof b.table_stats === 'string'
                            ? b.table_stats
                            : JSON.stringify(b.table_stats || {})}
                        </td>
                        <td className="p-3 font-mono text-[10px] text-muted-foreground select-all">
                          {b.integrity_hash}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 6: EMAIL DELIVERY & ENGAGEMENT REPORTS */}
        {/* ==================================================== */}
        <TabsContent value="emails" className="space-y-6 pt-4">
          <EmailReportsSection token={token} companyId={_companyId} />
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 7: GSTR-3B & INPUT TAX CREDIT (GSTR-2B) */}
        {/* ==================================================== */}
        <TabsContent value="gstr3b" className="space-y-6 pt-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">GSTR-3B &amp; GSTR-2B Input Tax Credit Summary</h2>
              <p className="text-xs text-muted-foreground">
                Net monthly/quarterly tax payable after deducting ITC-eligible Purchase Bills &amp; tax-deductible Expenses.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fetchReport('GST_GSTR3B_SUMMARY')}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Recalculate
            </Button>
          </div>

          {(() => {
            const g3 = gstr3bData?.summary?.extra || {};
            const outTax = Number(g3?.outward?.totalTax || 0);
            const itcTax = Number(g3?.inwardItc?.totalItc || 0);
            const rcmTax = Number(g3?.reverseChargeLiability || 0);
            const netPayable = Number(g3?.netLiability?.netTaxPayable || 0);
            const carryFwd = Number(g3?.netLiability?.excessItcCarryForward || 0);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">3.1 Output GST (Net)</span>
                    <div className="text-xl font-bold text-foreground mt-1 font-mono">
                      ₹{outTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">4. Eligible Input ITC</span>
                    <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                      ₹{itcTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">Reverse Charge (Cash)</span>
                    <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
                      ₹{rcmTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">
                      {carryFwd > 0 ? 'Excess ITC Carry Forward' : 'Net GST Payable'}
                    </span>
                    <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1 font-mono">
                      ₹{(carryFwd > 0 ? carryFwd : netPayable).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                        <th className="py-2.5 px-4">GSTR-3B Section</th>
                        <th className="py-2.5 px-4 text-right">Taxable Value</th>
                        <th className="py-2.5 px-4 text-right">CGST</th>
                        <th className="py-2.5 px-4 text-right">SGST</th>
                        <th className="py-2.5 px-4 text-right">IGST</th>
                        <th className="py-2.5 px-4 text-right">Total Tax</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {(gstr3bData?.rows || []).map((row: any, idx: number) => (
                        <tr key={idx} className="hover:bg-accent/30">
                          <td className="py-2.5 px-4 font-medium text-foreground">{row.particulars}</td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            ₹{Number(row.taxable_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            ₹{Number(row.cgst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            ₹{Number(row.sgst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            ₹{Number(row.igst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold">
                            ₹{Number(row.total_tax || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </TabsContent>

        {/* ==================================================== */}
        {/* TAB 8: VENDOR PAYABLES AGEING & PROFIT & LOSS */}
        {/* ==================================================== */}
        <TabsContent value="payables_pnl" className="space-y-6 pt-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">Profit &amp; Loss Statement &amp; Vendor Payables Ageing</h2>
              <p className="text-xs text-muted-foreground">
                Live operating margin (Sales − Purchases − Operating Expenses) alongside AP ageing buckets.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                fetchReport('PROFIT_AND_LOSS');
                fetchReport('VENDOR_PAYABLES_AGEING');
              }}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>

          {(() => {
            const pnl = pnlData?.summary?.extra || {};
            const netProfit = Number(pnl.netProfit || 0);
            const ageingRows = payablesAgeing?.rows || [];

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">Taxable Revenue</span>
                    <div className="text-xl font-bold text-foreground mt-1 font-mono">
                      ₹{Number(pnl.revenue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">Purchases (COGS)</span>
                    <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
                      ₹{Number(pnl.purchases || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">Operating Expenses</span>
                    <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono">
                      ₹{Number(pnl.operatingExpenses || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                    <span className="text-xs text-muted-foreground font-medium">Net Profit / (Loss)</span>
                    <div
                      className={`text-xl font-bold mt-1 font-mono ${
                        netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      ₹{netProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="px-4 py-2.5 bg-muted/30 border-b border-border flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">Vendor Payables Ageing</span>
                    <span className="text-xs text-muted-foreground">
                      Total Payable: ₹{Number(payablesAgeing?.summary?.extra?.totalPayables || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {ageingRows.length === 0 ? (
                    <div className="py-8 text-center text-xs text-muted-foreground">
                      No open vendor purchase bills in this period.
                    </div>
                  ) : (
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                          <th className="py-2.5 px-3">Vendor</th>
                          <th className="py-2.5 px-3 text-right">Bills</th>
                          <th className="py-2.5 px-3 text-right">0–30 Days</th>
                          <th className="py-2.5 px-3 text-right">31–60 Days</th>
                          <th className="py-2.5 px-3 text-right">61+ Days</th>
                          <th className="py-2.5 px-3 text-right">Total Payable</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {ageingRows.map((v: any, idx: number) => (
                          <tr key={v.vendor_key || idx} className="hover:bg-accent/30">
                            <td className="py-2 px-3">
                              <div className="font-medium text-foreground">{v.vendor_name}</div>
                              {v.vendor_gstin && (
                                <div className="text-[10px] font-mono text-muted-foreground">{v.vendor_gstin}</div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right">{v.bills_count}</td>
                            <td className="py-2 px-3 text-right font-mono">
                              ₹{Number(v.bucket_0_30 || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              ₹{Number(v.bucket_31_60 || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-rose-600">
                              ₹{Number(v.bucket_61_plus || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold">
                              ₹{Number(v.total_payable || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            );
          })()}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportsView;
