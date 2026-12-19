import React, { useState, useEffect } from 'react';
import {
  Workflow,
  Plus,
  Search,
  RefreshCw,
  Play,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Check,
  AlertCircle,
  Eye,
  Sliders,
  Sparkles,
  Zap,
  Calendar,
  Layers,
  Send,
  Bell,
  CheckSquare,
  ShieldAlert,
  Download,
  CheckCircle,
  Ban,
  Trash2,
} from 'lucide-react';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { exportToCSV, cn } from '@/lib/utils';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { useListViewColumns } from '@/lib/listViewLayout';
import { formatAppDate, formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface WorkflowExecution {
  id: string;
  execution_number: string;
  trigger_event: string;
  source_record_id?: string;
  source_record_summary?: string;
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED' | 'RUNNING';
  actions_executed: any[];
  error_message?: string;
  executed_at: string;
}

interface WorkflowItem {
  id: string;
  name: string;
  description?: string;
  trigger_type: 'RECORD_CREATED' | 'STATUS_CHANGED' | 'SCHEDULED' | 'FORM_SUBMITTED';
  trigger_module?: string;
  schedule_cron?: string;
  conditions: any[];
  actions: any[];
  is_active: boolean;
  version: number;
  total_runs: string | number;
  last_run_at: string;
  created_at: string;
}

interface WorkflowsViewProps {
  token: string;
  companyId: string;
  initialCreate?: boolean;
  createTrigger?: number;
  initialWorkflowId?: string;
}

const WORKFLOW_COLUMNS: ColumnDefinition[] = [
  { key: 'name', label: 'Workflow Name', required: true, defaultVisible: true },
  { key: 'trigger_type', label: 'Trigger Event', required: true, defaultVisible: true },
  { key: 'trigger_module', label: 'Module / Schedule', defaultVisible: true },
  { key: 'actions_count', label: 'Actions', defaultVisible: true },
  { key: 'total_runs', label: 'Total Runs', defaultVisible: true },
  { key: 'is_active', label: 'Status', defaultVisible: true },
  { key: 'last_run_at', label: 'Last Run', defaultVisible: true },
  { key: 'actions', label: 'Controls', required: true, defaultVisible: true },
];

export function WorkflowsView({ token, companyId, initialCreate = false, createTrigger, initialWorkflowId }: WorkflowsViewProps) {
  useUserDateTimePreferences();
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [triggerFilter, setTriggerFilter] = useState('ALL');

  // Full-page Create Mode (NO POPUPS)
  const [isCreating, setIsCreating] = useState(initialCreate);
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowItem | null>(null);

  const openWorkflowDetail = (wf: WorkflowItem, replaceHistory = false) => {
    setSelectedWorkflow(wf);
    setIsCreating(false);
    fetchExecutions(wf.id);
    if (typeof window !== 'undefined') {
      const targetId = (wf as any).org_record_id || (wf as any).public_id || wf.id;
      const targetHash = `#/workflows/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'workflows', workflowId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'workflows', workflowId: targetId }, '', targetHash);
      }
    }
  };

  const closeWorkflowDetail = () => {
    setSelectedWorkflow(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'workflows' }, '', '#/workflows');
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first !== 'workflows' && first !== 'workflow') return;

      if (parts[1] && parts[1] !== 'create' && parts[1] !== 'new') {
        const id = parts[1];
        setIsCreating(false);
        const found = workflows.find(
          (w) =>
            String(w.id) === String(id) ||
            String((w as any).org_record_id) === String(id) ||
            String((w as any).public_id) === String(id)
        );
        if (found) {
          setSelectedWorkflow(found);
          fetchExecutions(found.id);
        } else {
          fetch(`/api/v1/workflows/${id}`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => r.json())
            .then((d) => {
              if (d.data) {
                setSelectedWorkflow(d.data);
                fetchExecutions(d.data.id);
              }
            })
            .catch(() => {});
        }
      } else {
        setIsCreating(false);
        setSelectedWorkflow(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    syncFromLocation();
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [workflows, token]);

  useEffect(() => {
    if (initialWorkflowId && workflows.length > 0) {
      const found = workflows.find((w) => w.id === initialWorkflowId);
      if (found) {
        setIsCreating(false);
        setSelectedWorkflow(found);
        fetchExecutions(found.id);
      }
    }
  }, [initialWorkflowId, workflows]);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setSelectedWorkflow(null);
    }
  }, [initialCreate, createTrigger]);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [executionsLoading, setExecutionsLoading] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<'RECORD_CREATED' | 'STATUS_CHANGED' | 'SCHEDULED' | 'FORM_SUBMITTED'>('RECORD_CREATED');
  const [triggerModule, setTriggerModule] = useState('invoices');
  const [scheduleCron, setScheduleCron] = useState('0 9 * * *');
  
  // Conditions Builder
  const [conditionField, setConditionField] = useState('grand_total');
  const [conditionOperator, setConditionOperator] = useState('greater_than');
  const [conditionValue, setConditionValue] = useState('5000');
  
  // Actions Builder
  const [actionType, setActionType] = useState('CREATE_TASK');
  const [taskTitle, setTaskTitle] = useState('Follow up on high-value invoice #{{invoice_number}}');
  const [taskPriority, setTaskPriority] = useState('HIGH');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isFormDirty = name.trim() !== '' || description.trim() !== '';

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_workflows') as ViewMode) || 'table';
    } catch {
      return 'table';
    }
  });

  const {
    columnOrder,
    setColumnOrder,
    visibleColumns,
    setVisibleColumns,
    orderedVisibleColumns,
  } = useListViewColumns({
    viewKey: 'workflows',
    columns: WORKFLOW_COLUMNS,
  });

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_workflows', mode);
    } catch {}
  };

  const handleColumnsChange = (cols: string[]) => {
    setVisibleColumns(cols);
    try {
      localStorage.setItem('view_cols_workflows', JSON.stringify(cols));
    } catch {}
  };

  const loadWorkflows = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/workflows?`;
      if (triggerFilter !== 'ALL') url += `triggerType=${triggerFilter}&`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setWorkflows(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load workflows:', err);
    } finally {
      setLoading(false);
    }
  };

  // Multi-select & Bulk operations
  const [selectedWorkflowIds, setSelectedWorkflowIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);

  useEffect(() => {
    setSelectedWorkflowIds(new Set());
  }, [triggerFilter]);

  const toggleSelectWorkflow = (id: string) => {
    setSelectedWorkflowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedWorkflowIds.size === workflows.length && workflows.length > 0) {
      setSelectedWorkflowIds(new Set());
    } else {
      setSelectedWorkflowIds(new Set(workflows.map((w) => w.id)));
    }
  };

  const handleBulkStatusChange = async (isActive: boolean) => {
    if (selectedWorkflowIds.size === 0) return;
    const ids = Array.from(selectedWorkflowIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/workflows/${id}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ isActive }),
          })
        )
      );
      notifySuccess(`Updated ${ids.length} workflows.`);
      setSelectedWorkflowIds(new Set());
      loadWorkflows();
    } catch (err: any) {
      notifyError(err.message || 'Bulk status update failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedWorkflowIds.size === 0) return;
    const selected = workflows.filter((w) => selectedWorkflowIds.has(w.id));
    const rows = selected.map((w) => ({
      Name: w.name,
      Description: w.description || '',
      Trigger: w.trigger_type,
      Module: w.trigger_module || w.schedule_cron || '',
      Actions: w.actions ? w.actions.length : 0,
      'Total Runs': w.total_runs || 0,
      Status: w.is_active ? 'ACTIVE' : 'PAUSED',
      'Last Run': w.last_run_at || '',
    }));
    exportToCSV(`workflows_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} workflows to CSV.`);
  };

  const workflowsKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const createdTasks: KanbanTask[] = [];
    const statusChangedTasks: KanbanTask[] = [];
    const scheduledTasks: KanbanTask[] = [];

    workflows.forEach((wf) => {
      const task: KanbanTask = {
        id: wf.id,
        title: wf.name,
        note: `${wf.description || 'Automation rule'} • ${wf.total_runs} runs`,
        priority: wf.is_active ? 'normal' : 'low',
        category: wf.trigger_type,
        icon: 'mobile',
        due: `${wf.total_runs} runs`,
        metadata: {
          workflow: wf,
        },
      };

      if (wf.trigger_type === 'RECORD_CREATED') createdTasks.push(task);
      else if (wf.trigger_type === 'STATUS_CHANGED') statusChangedTasks.push(task);
      else scheduledTasks.push(task);
    });

    return [
      {
        id: 'RECORD_CREATED',
        name: 'Record Created Triggers',
        accent: 'blue',
        tasks: createdTasks,
      },
      {
        id: 'STATUS_CHANGED',
        name: 'Status Change Triggers',
        accent: 'violet',
        tasks: statusChangedTasks,
      },
      {
        id: 'SCHEDULED',
        name: 'Scheduled Automations',
        accent: 'emerald',
        tasks: scheduledTasks,
      },
    ];
  }, [workflows]);

  const fetchExecutions = async (workflowId: string) => {
    setExecutionsLoading(true);
    try {
      const res = await fetch(`/api/v1/workflows/${workflowId}/executions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setExecutions(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load executions:', err);
    } finally {
      setExecutionsLoading(false);
    }
  };

  useEffect(() => {
    loadWorkflows();
  }, [triggerFilter, companyId]);

  const toggleWorkflowStatus = async (wf: WorkflowItem) => {
    try {
      const res = await fetch(`/api/v1/workflows/${wf.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_active: !wf.is_active }),
      });
      if (res.ok) {
        notifySuccess(`Workflow '${wf.name}' ${!wf.is_active ? 'activated' : 'deactivated'}.`);
        loadWorkflows();
      } else {
        notifyError('Failed to toggle workflow status.');
      }
    } catch (err) {
      console.error('Failed to toggle workflow status:', err);
      notifyError('Failed to toggle workflow status.');
    }
  };

  const handleManualRun = async (wf: WorkflowItem) => {
    try {
      const res = await fetch(`/api/v1/workflows/${wf.id}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          triggerEvent: 'MANUAL_TEST_RUN',
          recordData: {
            id: 'test-record-01',
            invoice_number: 'INV-TEST-9999',
            grand_total: 10000,
            customer_name: 'Test Customer',
          }
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notifySuccess(`Workflow '${wf.name}' executed! Execution #${data.data?.execution_number || ''}`);
        loadWorkflows();
        if (selectedWorkflow?.id === wf.id) {
          fetchExecutions(wf.id);
        }
      } else {
        notifyError(data.error?.message || 'Failed to execute workflow.');
      }
    } catch (err) {
      console.error('Failed to execute workflow:', err);
      notifyError('Failed to execute workflow.');
    }
  };

  const handleDeleteWorkflow = async (wf: WorkflowItem) => {
    try {
      const res = await fetch(`/api/v1/workflows/${wf.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete workflow');
      notifySuccess(`Workflow '${wf.name}' deleted successfully.`);
      if (selectedWorkflow?.id === wf.id) {
        setSelectedWorkflow(null);
      }
      loadWorkflows();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete workflow');
    }
  };

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      const msg = 'Please provide a workflow name.';
      setCreateError(msg);
      notifyError(msg);
      return;
    }

    setSubmitting(true);
    setCreateError('');

    try {
      const conditions = [];
      if (conditionField && conditionValue) {
        conditions.push({
          field: conditionField,
          operator: conditionOperator,
          value: conditionValue,
        });
      }

      const actions = [];
      if (actionType === 'CREATE_TASK') {
        actions.push({
          actionType: 'CREATE_TASK',
          config: {
            title: taskTitle,
            priority: taskPriority,
            dueInDays: 2,
          }
        });
      } else if (actionType === 'SEND_NOTIFICATION') {
        actions.push({
          actionType: 'SEND_NOTIFICATION',
          config: {
            title: `Automated: ${name}`,
            message: `Workflow ${name} triggered successfully.`,
            category: 'WORKFLOW',
          }
        });
      }

      const res = await fetch('/api/v1/workflows', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          triggerType,
          triggerModule: triggerType === 'SCHEDULED' ? null : triggerModule,
          scheduleCron: triggerType === 'SCHEDULED' ? scheduleCron : null,
          conditions,
          actions,
          isActive: true,
        }),
      });

      if (res.ok) {
        const wfJson = await res.json().catch(() => ({}));
        setIsCreating(false);
        if (wfJson?.data) {
          openWorkflowDetail(wfJson.data, true);
        } else {
          closeWorkflowDetail();
        }
        setName('');
        setDescription('');
        const msg = `Workflow '${name}' created and activated successfully!`;
        notifySuccess(msg);
        loadWorkflows();
      } else {
        const errJson = await res.json();
        const msg = errJson.error?.message || 'Failed to create workflow.';
        setCreateError(msg);
        notifyError(msg);
      }
    } catch (err: any) {
      const msg = err.message || 'Network error creating workflow.';
      setCreateError(msg);
      notifyError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const getTriggerBadge = (type: string) => {
    switch (type) {
      case 'RECORD_CREATED':
        return <Badge className="bg-blue-600 text-white font-mono text-[11px]">ON CREATE</Badge>;
      case 'STATUS_CHANGED':
        return <Badge className="bg-amber-600 text-white font-mono text-[11px]">STATUS CHANGE</Badge>;
      case 'SCHEDULED':
        return <Badge className="bg-purple-600 text-white font-mono text-[11px]">SCHEDULED (CRON)</Badge>;
      case 'FORM_SUBMITTED':
        return <Badge className="bg-teal-600 text-white font-mono text-[11px]">PUBLIC FORM</Badge>;
      default:
        return <Badge tone="outline">{type}</Badge>;
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE WORKFLOW DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedWorkflow && !isCreating) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeWorkflowDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Workflows</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <Workflow className="h-4 w-4 text-purple-600 shrink-0" />
                <h1 className="text-base font-bold text-foreground truncate">{selectedWorkflow.name}</h1>
                <Badge tone={selectedWorkflow.is_active ? 'success' : 'neutral'} size="sm" dot>
                  {selectedWorkflow.is_active ? 'Active' : 'Disabled'}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Workflow', message: `Are you sure you want to delete workflow '${selectedWorkflow.name}'?`, confirmLabel: 'Delete' })) {
                    handleDeleteWorkflow(selectedWorkflow);
                    closeWorkflowDetail();
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
              <Button
                size="sm"
                onClick={() => handleManualRun(selectedWorkflow)}
                className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Test Trigger</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div>
              <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Automation Pipeline</div>
              <h2 className="text-xl font-bold text-foreground mt-0.5">{selectedWorkflow.name}</h2>
              {selectedWorkflow.description && (
                <p className="text-xs text-muted-foreground mt-1.5 max-w-xl">{selectedWorkflow.description}</p>
              )}
              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-3 flex-wrap">
                <span>Trigger: {getTriggerBadge(selectedWorkflow.trigger_type)}</span>
                <span>•</span>
                <span>Target Module: <strong className="text-foreground capitalize">{selectedWorkflow.trigger_module || 'System'}</strong></span>
                <span>•</span>
                <span>Total Runs: <strong className="text-foreground">{selectedWorkflow.total_runs}</strong></span>
                <span>•</span>
                <span>Last Executed: {selectedWorkflow.last_run_at ? formatAppDateTime(selectedWorkflow.last_run_at) : 'Never'}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/20 text-center min-w-[130px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Status</div>
              <div className="font-bold text-sm text-foreground mt-0.5">
                {selectedWorkflow.is_active ? 'ENABLED' : 'PAUSED'}
              </div>
            </div>
          </div>

          {/* Execution History */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" /> Execution Audit &amp; Event Logs ({executions.length})
            </h3>

            {executionsLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Loading audit log...</div>
            ) : executions.length === 0 ? (
              <div className="p-4 bg-muted/20 border border-border rounded-xl text-xs text-muted-foreground text-center">
                No past executions logged for this workflow. Use &ldquo;Test Trigger&rdquo; to test execution.
              </div>
            ) : (
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-3 text-left">Status</th>
                      <th className="p-3 text-left">Trigger Event</th>
                      <th className="p-3 text-left">Run Details</th>
                      <th className="p-3 text-right">Execution Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {executions.map((x) => (
                      <tr key={x.id} className="hover:bg-muted/20 transition-colors">
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            x.status === 'SUCCESS'
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : 'bg-rose-500/10 text-rose-600'
                          }`}>
                            {x.status}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[11px] text-muted-foreground">{x.trigger_event || 'MANUAL'}</td>
                        <td className="p-3 text-muted-foreground">
                          {x.error_message ? (
                            <span className="text-rose-600">{x.error_message}</span>
                          ) : (
                            <span className="font-mono text-[11px] truncate max-w-xs block">
                              {x.actions_executed ? JSON.stringify(x.actions_executed) : 'Executed successfully'}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right text-muted-foreground whitespace-nowrap">
                          {formatAppDateTime(x.executed_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // FULL PAGE WORKFLOW CREATOR (NO POPUPS)
  // -------------------------------------------------------------
  if (isCreating) {
    return (
      <div className="space-y-6 pb-20 animate-in fade-in duration-200">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCreating(false)}
              className="h-9 w-9 p-0 rounded-lg"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
                  <Workflow className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  New Automation Workflow
                </h1>
                <Badge tone="outline" className="bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/40 font-mono text-xs">
                  Phase 9 Engine
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Construct automated event-driven rules or periodic cron schedules to orchestrate tasks, notifications, and updates.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleCreateWorkflow}
              disabled={submitting || !isFormDirty || !name.trim()}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs gap-1.5 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Activating...' : 'Activate Workflow'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCreating(false)}
              className="text-xs"
            >
              Cancel
            </Button>
          </div>
        </div>

        {createError && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{createError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Step 1: Definition */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Sliders className="h-4 w-4 text-indigo-600" /> 1. Workflow Metadata
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Workflow Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Overdue Invoice Escalation Task"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="text-xs h-9"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Description & Business Objective
                  </label>
                  <Input
                    placeholder="e.g. Generates a high-priority task for sales representative when payment is 7 days overdue"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Trigger */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Zap className="h-4 w-4 text-indigo-600" /> 2. Trigger Configuration
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Trigger Event
                  </label>
                  <select
                    value={triggerType}
                    onChange={(e) => setTriggerType(e.target.value as any)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="RECORD_CREATED">When a Record is Created</option>
                    <option value="STATUS_CHANGED">When Record Status Changes</option>
                    <option value="SCHEDULED">Periodic Cron Schedule</option>
                    <option value="FORM_SUBMITTED">Public Form Submission</option>
                  </select>
                </div>

                {triggerType !== 'SCHEDULED' ? (
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      Target Module
                    </label>
                    <select
                      value={triggerModule}
                      onChange={(e) => setTriggerModule(e.target.value)}
                      className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                    >
                      <option value="invoices">Invoices</option>
                      <option value="payments">Payments</option>
                      <option value="orders">Orders</option>
                      <option value="customers">Customers</option>
                      <option value="tasks">Tasks</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      Cron Schedule (5-field expression)
                    </label>
                    <Input
                      placeholder="e.g. 0 9 * * * (Daily at 9:00 AM)"
                      value={scheduleCron}
                      onChange={(e) => setScheduleCron(e.target.value)}
                      className="text-xs h-9 font-mono"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Step 3: Condition Filter */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" /> 3. Filter Criteria (Optional)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Field</label>
                  <Input
                    placeholder="e.g. grand_total"
                    value={conditionField}
                    onChange={(e) => setConditionField(e.target.value)}
                    className="text-xs h-9 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Operator</label>
                  <select
                    value={conditionOperator}
                    onChange={(e) => setConditionOperator(e.target.value)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="greater_than">Greater than (&gt;)</option>
                    <option value="less_than">Less than (&lt;)</option>
                    <option value="equals">Equals (==)</option>
                    <option value="not_equals">Does not equal (!=)</option>
                    <option value="contains">Contains text</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Value</label>
                  <Input
                    placeholder="e.g. 5000"
                    value={conditionValue}
                    onChange={(e) => setConditionValue(e.target.value)}
                    className="text-xs h-9 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Step 4: Actions */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-indigo-600" /> 4. Action Execution
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Action Type
                  </label>
                  <select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="CREATE_TASK">Create Follow-up Task</option>
                    <option value="SEND_NOTIFICATION">Create In-App Alert Notification</option>
                  </select>
                </div>

                {actionType === 'CREATE_TASK' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Task Subject (supports &#123;&#123;invoice_number&#125;&#125;)
                      </label>
                      <Input
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        className="text-xs h-9"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Priority
                      </label>
                      <select
                        value={taskPriority}
                        onChange={(e) => setTaskPriority(e.target.value)}
                        className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                      >
                        <option value="LOW">Low</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="HIGH">High</option>
                        <option value="URGENT">Urgent</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Zap className="h-4 w-4 text-indigo-600" /> Rule Summary
              </h2>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-muted/40 rounded-lg space-y-2">
                  <div className="font-semibold text-foreground">Trigger:</div>
                  <div className="text-muted-foreground">
                    When a record is created in <strong>{triggerModule}</strong>
                  </div>
                </div>

                <div className="p-3 bg-muted/40 rounded-lg space-y-2">
                  <div className="font-semibold text-foreground">Condition:</div>
                  <div className="font-mono text-muted-foreground text-[11px]">
                    {conditionField} {conditionOperator} {conditionValue}
                  </div>
                </div>

                <div className="p-3 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-lg space-y-2">
                  <div className="font-semibold text-indigo-900 dark:text-indigo-300">Action:</div>
                  <div className="text-indigo-700 dark:text-indigo-400">
                    Execute {actionType} with deduplication safety
                  </div>
                </div>
              </div>

              <Button
                size="sm"
                onClick={handleCreateWorkflow}
                disabled={submitting || !isFormDirty || !name.trim()}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? 'Activating...' : 'Activate Automation'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // LIST VIEW WITH TABLE, KANBAN, ICON
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <Workflow className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Workflow Automations</h1>
            <Badge tone="outline" className="font-mono text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/40">
              Phase 9 Engine
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Event-driven triggers, scheduled cron jobs, automated task assignment, and message dispatch rules.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            onClick={() => setIsCreating(true)}
            className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Workflow
          </Button>
        </div>
      </div>

      {/* Notifications (Green for Success) */}
      {successMessage && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-700 dark:text-emerald-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & ViewMode Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search workflows..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 text-xs h-8"
            />
          </div>
          <select
            value={triggerFilter}
            onChange={(e) => setTriggerFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
          >
            <option value="ALL">All Triggers</option>
            <option value="RECORD_CREATED">Record Created</option>
            <option value="STATUS_CHANGED">Status Changed</option>
            <option value="SCHEDULED">Scheduled Cron</option>
            <option value="FORM_SUBMITTED">Form Submitted</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            onClick={loadWorkflows}
            className="h-8 w-8 p-0"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        <ViewModeBar
          viewKey="workflows"
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          columns={WORKFLOW_COLUMNS}
          visibleColumns={visibleColumns}
          columnOrder={columnOrder}
          onVisibleColumnsChange={handleColumnsChange}
          onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
        />
      </div>

      {/* 1. TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                <tr>
                  <th className="p-3 w-10">
                    <Checkbox
                      checked={
                        workflows.length > 0 && selectedWorkflowIds.size === workflows.length
                          ? true
                          : selectedWorkflowIds.size > 0
                          ? 'indeterminate'
                          : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all workflows"
                    />
                  </th>
                  {orderedVisibleColumns.map((colKey) => {
                    const headerMap: Record<string, { label: string; className?: string }> = {
                      name: { label: 'Workflow Name', className: 'p-3 text-left' },
                      trigger_type: { label: 'Trigger Event', className: 'p-3 text-left' },
                      trigger_module: { label: 'Module / Schedule', className: 'p-3 text-left' },
                      actions_count: { label: 'Actions', className: 'p-3 text-center' },
                      total_runs: { label: 'Total Runs', className: 'p-3 text-right' },
                      is_active: { label: 'Status', className: 'p-3 text-left' },
                      last_run_at: { label: 'Last Run', className: 'p-3 text-left' },
                      actions: { label: 'Controls', className: 'p-3 text-right' },
                    };
                    const cfg = headerMap[colKey];
                    if (!cfg) return null;
                    return <th key={colKey} className={cfg.className}>{cfg.label}</th>;
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {workflows.length === 0 ? (
                  <tr>
                    <td colSpan={orderedVisibleColumns.length + 1} className="p-8 text-center text-muted-foreground">
                      No workflows configured. Click "New Workflow" to automate repetitive business tasks.
                    </td>
                  </tr>
                ) : (
                  workflows.map((wf) => {
                    const isSelected = selectedWorkflowIds.has(wf.id);
                    return (
                    <tr
                      key={wf.id}
                      onClick={() => {
                        setSelectedWorkflow(wf);
                        fetchExecutions(wf.id);
                      }}
                      className={cn(
                        "hover:bg-muted/30 transition-colors cursor-pointer",
                        isSelected && "bg-primary/5 dark:bg-primary/10"
                      )}
                    >
                      <td className="p-3 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectWorkflow(wf.id)}
                          aria-label={`Select workflow ${wf.name}`}
                        />
                      </td>
                      {orderedVisibleColumns.map((colKey) => {
                        switch (colKey) {
                          case 'name':
                            return (
                              <td key={colKey} className="p-3">
                                <div className="font-semibold text-foreground">{wf.name}</div>
                                {wf.description && <div className="text-[11px] text-muted-foreground truncate max-w-xs">{wf.description}</div>}
                              </td>
                            );
                          case 'trigger_type':
                            return <td key={colKey} className="p-3">{getTriggerBadge(wf.trigger_type)}</td>;
                          case 'trigger_module':
                            return (
                              <td key={colKey} className="p-3 font-mono text-muted-foreground">
                                {wf.trigger_module || wf.schedule_cron || '—'}
                              </td>
                            );
                          case 'actions_count':
                            return (
                              <td key={colKey} className="p-3 text-center font-mono font-medium">
                                {Array.isArray(wf.actions) ? wf.actions.length : 0} Actions
                              </td>
                            );
                          case 'total_runs':
                            return (
                              <td key={colKey} className="p-3 text-right font-mono font-bold text-foreground">
                                {wf.total_runs}
                              </td>
                            );
                          case 'is_active':
                            return (
                              <td key={colKey} className="p-3" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => toggleWorkflowStatus(wf)}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono transition-colors cursor-pointer ${
                                    wf.is_active
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400'
                                      : 'bg-slate-100 text-slate-600 dark:bg-muted dark:text-muted-foreground'
                                  }`}
                                >
                                  {wf.is_active ? 'ACTIVE' : 'PAUSED'}
                                </button>
                              </td>
                            );
                          case 'last_run_at':
                            return (
                              <td key={colKey} className="p-3 text-muted-foreground text-[11px]">
                                {wf.last_run_at ? formatAppDate(wf.last_run_at) : '—'}
                              </td>
                            );
                          case 'actions':
                            return (
                              <td key={colKey} className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end">
                                  <RowActionMenu
                                    onView={() => {
                                      setSelectedWorkflow(wf);
                                      fetchExecutions(wf.id);
                                    }}
                                    viewLabel="View History & Audit"
                                    onDelete={() => handleDeleteWorkflow(wf)}
                                    deleteLabel="Delete Workflow"
                                    deleteConfirmMessage={`Are you sure you want to delete workflow '${wf.name}'?`}
                                    extraItems={[
                                {
                                  id: 'run',
                                  label: 'Trigger Test Run',
                                  icon: <Play className="h-3.5 w-3.5 text-indigo-600" />,
                                  onClick: () => handleManualRun(wf),
                                },
                              ]}
                                  />
                                </div>
                              </td>
                            );
                          default:
                            return null;
                        }
                      })}
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. KANBAN VIEW (Layro Pro KanbanBoard) */}
      {viewMode === 'kanban' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span className="font-medium text-foreground">
              Event triggers and scheduled workflows • Click card to inspect execution logs
            </span>
            <span className="font-mono text-[11px] font-semibold">{workflows.length} Automations</span>
          </div>
          <KanbanBoard
            columns={workflowsKanbanColumns}
            addTaskLabel="New Workflow"
            label="Workflows Automation Board"
            onAddTask={() => setIsCreating(true)}
            onTaskClick={(task) => {
              const wf = workflows.find((w) => w.id === task.id);
              if (wf) {
                setSelectedWorkflow(wf);
                fetchExecutions(wf.id);
              }
            }}
          />
        </div>
      )}

      {/* 3. ICON GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {workflows.map((wf) => (
            <div
              key={wf.id}
              onClick={() => {
                setSelectedWorkflow(wf);
                fetchExecutions(wf.id);
              }}
              className="bg-card border border-border rounded-xl p-4 shadow-2xs hover:border-indigo-500/50 cursor-pointer transition-all space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-9 w-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Zap className="h-5 w-5" />
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${wf.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                  {wf.is_active ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>
              <div>
                <div className="text-sm font-bold text-foreground truncate">{wf.name}</div>
                <div className="text-xs text-muted-foreground truncate mt-0.5">{wf.description || 'Automation rule'}</div>
              </div>
              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{wf.trigger_module || 'Event'}</span>
                <span className="font-mono text-xs font-bold text-foreground">
                  {wf.total_runs} Runs
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Execution History Drawer */}
      {selectedWorkflow && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 bg-black/50 backdrop-blur-xs flex justify-end">
          <div className="bg-card w-full max-w-xl h-full shadow-2xl border-l border-border flex flex-col p-6 overflow-y-auto animate-in slide-in-from-right duration-200 space-y-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Workflow className="h-5 w-5 text-indigo-600" />
                  <h2 className="text-base font-bold text-foreground">{selectedWorkflow.name}</h2>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">Execution history & audit trail</p>
              </div>
              <button
                onClick={() => setSelectedWorkflow(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 flex-1">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Recent Runs ({executions.length})
                </h3>
                <Button
                  size="sm"
                  onClick={() => handleManualRun(selectedWorkflow)}
                  className="h-7 text-xs bg-indigo-600 text-white gap-1"
                >
                  <Play className="h-3 w-3" /> Trigger Now
                </Button>
              </div>

              {executionsLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground animate-pulse">
                  Loading executions...
                </div>
              ) : executions.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                  No execution runs recorded yet. Click "Trigger Now" to test.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {executions.map((e) => (
                    <div key={e.id} className="p-3 bg-muted/30 border border-border rounded-lg text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-foreground">{e.execution_number}</span>
                        <Badge className={`font-mono text-[10px] ${e.status === 'SUCCESS' ? 'bg-emerald-600 text-white' : e.status === 'SKIPPED' ? 'bg-amber-600 text-white' : 'bg-rose-600 text-white'}`}>
                          {e.status}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground">
                        Trigger: <strong>{e.trigger_event}</strong> — {e.source_record_summary}
                      </div>
                      <div className="text-[10px] text-muted-foreground flex items-center justify-between pt-1 border-t border-border/50">
                        <span>{formatAppDateTime(e.executed_at)}</span>
                        <span>{Array.isArray(e.actions_executed) ? `${e.actions_executed.length} actions executed` : ''}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Workflow', message: `Are you sure you want to delete workflow '${selectedWorkflow.name}'?`, confirmLabel: 'Delete Workflow' })) {
                    handleDeleteWorkflow(selectedWorkflow);
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900/40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1 text-rose-500" /> Delete Workflow
              </Button>
              <Button
                size="sm"
                onClick={() => setSelectedWorkflow(null)}
                className="h-8 text-xs cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedWorkflowIds.size}
        entityLabel="workflows"
        onClearSelection={() => setSelectedWorkflowIds(new Set())}
      >
        <BulkActionButton
          variant="success"
          icon={<CheckCircle className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange(true)}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Enabling...' : 'Enable Selected'}
        </BulkActionButton>
        <BulkActionButton
          variant="outline"
          icon={<Ban className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange(false)}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Pausing...' : 'Pause Selected'}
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
    </div>
  );
}
