import React, { useState, useEffect } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Filter,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Send,
  User,
  RefreshCw,
  X,
  Flag,
  CheckCircle,
  Download,
  Play,
  Trash2,
  ArrowLeft,
  BellPlus,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { exportToCSV, cn } from '@/lib/utils';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { formatAppDate, formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { QuickEditField } from '@/components/common/QuickEditField';
import { quickEditRecord } from '@/lib/quickEditApi';

export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  due_date?: string;
  reminder_at?: string;
  completed_at?: string;
  created_at: string;
  creator_name?: string;
  assignee_id?: string;
  assignee_name?: string;
  assignee_email?: string;
}

export interface TaskComment {
  id: string;
  author_name?: string;
  author_email?: string;
  comment_text: string;
  created_at: string;
}

interface TasksViewProps {
  token: string;
  companyId: string;
  members: any[];
  permissions: string[];
  initialTaskId?: string;
}

export function TasksView({ token, companyId, members, initialTaskId }: TasksViewProps) {
  useUserDateTimePreferences();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED'>('OPEN');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // New Task Modal
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'MEDIUM' as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT',
    assignedTo: '',
    dueDate: '',
  });

  const isFormDirty = form.title.trim() !== '' || form.description.trim() !== '';

  // Comments State
  const [selectedTaskForComments, setSelectedTaskForComments] = useState<TaskItem | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [commentsLoading, setCommentsLoading] = useState(false);

  const handleQuickEditTask = async (taskId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<TaskItem>(
      `/api/v1/tasks/${taskId}`,
      token,
      companyId,
      patch
    );
    const enrichedAssignee =
      patch.assignedTo !== undefined
        ? patch.assignedTo
          ? members.find((m) => String(m.user_id || m.id) === String(patch.assignedTo))?.name ||
            members.find((m) => String(m.user_id || m.id) === String(patch.assignedTo))?.email ||
            updated.assignee_name
          : undefined
        : undefined;
    const merged: TaskItem = {
      ...updated,
      ...(patch.assignedTo !== undefined ? { assignee_name: enrichedAssignee } : {}),
    };
    setSelectedTaskForComments((prev) => (prev && prev.id === taskId ? { ...prev, ...merged } : prev));
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...merged } : t)));
    notifySuccess('Task updated.');
  };

  const loadComments = async (taskId: string) => {
    setCommentsLoading(true);
    try {
      const res = await fetch(`/api/v1/tasks/${taskId}/comments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setComments(data.data || []);
      }
    } catch {
      // ignore
    } finally {
      setCommentsLoading(false);
    }
  };

  const openTaskDetail = (task: TaskItem, replaceHistory = false) => {
    setSelectedTaskForComments(task);
    loadComments(task.id);
    if (typeof window !== 'undefined') {
      const targetId = (task as any).org_record_id || (task as any).public_id || task.id;
      const targetHash = `#/tasks/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'tasks', taskId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'tasks', taskId: targetId }, '', targetHash);
      }
    }
  };

  const closeTaskDetail = () => {
    setSelectedTaskForComments(null);
    setShowModal(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'tasks' }, '', '#/tasks');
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
      if (first !== 'tasks' && first !== 'task') return;

      if (parts[1] && parts[1] !== 'create' && parts[1] !== 'new') {
        const id = parts[1];
        const found = tasks.find(
          (t) =>
            String(t.id) === String(id) ||
            String((t as any).org_record_id) === String(id) ||
            String((t as any).public_id) === String(id)
        );
        if (found) {
          setSelectedTaskForComments(found);
          loadComments(found.id);
        } else {
          fetch(`/api/v1/tasks/${id}`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => r.json())
            .then((d) => {
              if (d.data) {
                setSelectedTaskForComments(d.data);
                loadComments(d.data.id);
              }
            })
            .catch(() => {});
        }
      } else {
        setShowModal(false);
        setSelectedTaskForComments(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    syncFromLocation();
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [tasks, token]);

  useEffect(() => {
    if (initialTaskId && tasks.length > 0) {
      const found = tasks.find((t) => t.id === initialTaskId);
      if (found) {
        setSelectedTaskForComments(found);
        loadComments(found.id);
      }
    }
  }, [initialTaskId, tasks]);

  const loadTasks = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams();
      params.append('limit', '1000');
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (priorityFilter !== 'ALL') params.append('priority', priorityFilter);

      const res = await fetch(`/api/v1/tasks?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to load tasks');
      setTasks(data.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [statusFilter, priorityFilter]);

  const handleCompleteTask = async (taskId: string, title: string) => {
    try {
      const res = await fetch(`/api/v1/tasks/${taskId}/complete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to complete task');

      notifySuccess(`Task '${title}' marked as completed.`);
      if (selectedTaskForComments?.id === taskId) {
        setSelectedTaskForComments({ ...selectedTaskForComments, status: 'COMPLETED' });
      }
      loadTasks();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    }
  };

  const handleDeleteTask = async (task: TaskItem) => {
    try {
      const res = await fetch(`/api/v1/tasks/${task.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete task');
      notifySuccess(`Task '${task.title}' deleted successfully.`);
      if (selectedTaskForComments?.id === task.id) {
        setSelectedTaskForComments(null);
      }
      loadTasks();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete task');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      const msg = 'Task title is required.';
      setErrorMessage(msg);
      notifyError(msg);
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/v1/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          priority: form.priority,
          assignedTo: form.assignedTo || undefined,
          dueDate: form.dueDate || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create task');

      setShowModal(false);
      if (data?.data) {
        openTaskDetail(data.data, true);
      } else {
        closeTaskDetail();
      }
      setForm({
        title: '',
        description: '',
        priority: 'MEDIUM',
        assignedTo: '',
        dueDate: '',
      });
      const msg = `Task '${data.data.title}' created.`;
      notifySuccess(msg);
      loadTasks();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openComments = async (task: TaskItem) => {
    openTaskDetail(task);
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskForComments || !newComment.trim()) return;

    try {
      const res = await fetch(`/api/v1/tasks/${selectedTaskForComments.id}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ commentText: newComment.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to post comment');

      setComments([...comments, data.data]);
      setNewComment('');
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  const getPriorityTone = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return 'destructive';
      case 'HIGH':
        return 'warning';
      case 'MEDIUM':
        return 'info';
      default:
        return 'neutral';
    }
  };

  const filteredTasks = tasks.filter((t) => {
    return (
      search === '' ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(search.toLowerCase())) ||
      (t.assignee_name && t.assignee_name.toLowerCase().includes(search.toLowerCase()))
    );
  });

  const {
    page: taskPage,
    setPage: setTaskPage,
    pageSize: taskPageSize,
    setPageSize: setTaskPageSize,
    pageCount: taskPageCount,
    total: taskTotal,
    paginatedItems: paginatedTasks,
  } = usePagination(filteredTasks, 'tasks');

  // Multi-select & Bulk operations
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);

  useEffect(() => {
    setSelectedTaskIds(new Set());
  }, [statusFilter, priorityFilter]);

  const toggleSelectTask = (id: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedTasks.map((t) => t.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedTaskIds.has(id));
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkComplete = async () => {
    if (selectedTaskIds.size === 0) return;
    const ids = Array.from(selectedTaskIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/tasks/${id}/complete`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          })
        )
      );
      notifySuccess(`Completed ${ids.length} tasks.`);
      setSelectedTaskIds(new Set());
      loadTasks();
    } catch (err: any) {
      notifyError(err.message || 'Bulk complete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkStart = async () => {
    if (selectedTaskIds.size === 0) return;
    const ids = Array.from(selectedTaskIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/tasks/${id}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ status: 'IN_PROGRESS' }),
          })
        )
      );
      notifySuccess(`Set ${ids.length} tasks to In Progress.`);
      setSelectedTaskIds(new Set());
      loadTasks();
    } catch (err: any) {
      notifyError(err.message || 'Bulk status update failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeleteTasks = async () => {
    if (selectedTaskIds.size === 0) return;
    const ids = Array.from(selectedTaskIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/tasks/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} task(s) to Recycle Bin.`);
      setSelectedTaskIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadTasks();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedTaskIds.size === 0) return;
    const selected = filteredTasks.filter((t) => selectedTaskIds.has(t.id));
    const rows = selected.map((t) => ({
      Title: t.title,
      Priority: t.priority,
      Status: t.status,
      Assignee: t.assignee_name || 'Unassigned',
      'Due Date': t.due_date ? formatAppDate(t.due_date) : '',
      Description: t.description || '',
      Created: t.created_at,
    }));
    exportToCSV(`tasks_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} tasks to CSV.`);
  };

  // -------------------------------------------------------------
  // FULL PAGE TASK DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedTaskForComments && !showModal) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeTaskDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Tasks</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <CheckSquare className="h-4 w-4 text-primary shrink-0" />
                <h1 className="text-base font-bold text-foreground truncate">{selectedTaskForComments.title}</h1>
                <QuickEditField
                  label="Task Status"
                  type="select"
                  value={selectedTaskForComments.status}
                  options={[
                    { value: 'OPEN', label: 'OPEN' },
                    { value: 'IN_PROGRESS', label: 'IN_PROGRESS' },
                    { value: 'COMPLETED', label: 'COMPLETED' },
                    { value: 'CANCELLED', label: 'CANCELLED' },
                  ]}
                  onSave={(nextStatus) => handleQuickEditTask(selectedTaskForComments.id, { status: nextStatus })}
                  displayValue={
                    <Badge tone={selectedTaskForComments.status === 'COMPLETED' ? 'success' : 'neutral'} size="sm">
                      {selectedTaskForComments.status}
                    </Badge>
                  }
                />
                <QuickEditField
                  label="Task Priority"
                  type="select"
                  value={selectedTaskForComments.priority}
                  options={[
                    { value: 'LOW', label: 'LOW' },
                    { value: 'MEDIUM', label: 'MEDIUM' },
                    { value: 'HIGH', label: 'HIGH' },
                    { value: 'URGENT', label: 'URGENT' },
                  ]}
                  onSave={(nextPriority) => handleQuickEditTask(selectedTaskForComments.id, { priority: nextPriority })}
                  displayValue={
                    <Badge tone={getPriorityTone(selectedTaskForComments.priority)} size="sm">
                      {selectedTaskForComments.priority}
                    </Badge>
                  }
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Task', message: `Are you sure you want to delete task '${selectedTaskForComments.title}'?`, confirmLabel: 'Delete Task' })) {
                    const toDelete = selectedTaskForComments;
                    closeTaskDetail();
                    handleDeleteTask(toDelete);
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Task</span>
              </Button>
              {selectedTaskForComments.status !== 'COMPLETED' && (
                <Button
                  size="sm"
                  onClick={async () => {
                    await handleCompleteTask(selectedTaskForComments.id, selectedTaskForComments.title);
                    setSelectedTaskForComments({ ...selectedTaskForComments, status: 'COMPLETED' });
                  }}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Mark Complete</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs space-y-3">
            <QuickEditField
              label="Task Title"
              value={selectedTaskForComments.title}
              displayClassName="text-xl font-bold text-foreground"
              validate={(v) => (!v.trim() ? 'Task title is required' : null)}
              onSave={(nextTitle) => handleQuickEditTask(selectedTaskForComments.id, { title: nextTitle.trim() })}
            />
            <div className="text-sm">
              <QuickEditField
                label="Task Description"
                type="textarea"
                value={selectedTaskForComments.description || ''}
                emptyText="Click to add task description or notes"
                displayClassName="text-muted-foreground whitespace-pre-wrap leading-relaxed"
                onSave={(nextDesc) => handleQuickEditTask(selectedTaskForComments.id, { description: nextDesc })}
                className="w-full"
              />
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t border-border/60 flex-wrap">
              <span className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-primary" />
                <span>Assigned:</span>
                <QuickEditField
                  label="Assignee"
                  type="select"
                  value={selectedTaskForComments.assignee_id || ''}
                  displayValue={selectedTaskForComments.assignee_name || 'Unassigned'}
                  options={[
                    { value: '', label: 'Unassigned' },
                    ...members.map((m) => ({
                      value: String(m.user_id || m.id),
                      label: m.name || m.email || 'Team Member',
                    })),
                  ]}
                  displayClassName="font-semibold text-foreground"
                  onSave={(nextAssignee) => handleQuickEditTask(selectedTaskForComments.id, { assignedTo: nextAssignee || null })}
                />
              </span>
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-amber-600" />
                <span>Due:</span>
                <QuickEditField
                  label="Due Date"
                  type="date"
                  value={selectedTaskForComments.due_date || ''}
                  displayValue={selectedTaskForComments.due_date ? formatAppDate(selectedTaskForComments.due_date) : 'No due date'}
                  displayClassName="font-medium text-foreground"
                  onSave={(nextDue) => handleQuickEditTask(selectedTaskForComments.id, { dueDate: nextDue || null })}
                />
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Created: {formatAppDate(selectedTaskForComments.created_at)}</span>
              </span>
            </div>
          </div>

          {/* Comments & Discussion */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" /> Activity &amp; Discussion ({comments.length})
            </h3>

            {commentsLoading ? (
              <div className="py-6 text-center text-xs text-muted-foreground">Loading comments...</div>
            ) : comments.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-border">
                No notes or remarks posted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {comments.map((c) => (
                  <div key={c.id} className="p-3.5 bg-muted/20 border border-border rounded-xl space-y-1 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-semibold text-foreground">{c.author_name || 'Staff Member'}</span>
                      <span>{formatAppDateTime(c.created_at)}</span>
                    </div>
                    <p className="text-foreground leading-relaxed">{c.comment_text}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Post comment input */}
            <form onSubmit={handleSendComment} className="pt-2 flex items-center gap-2">
              <Input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add a remark or update to this task..."
                className="text-xs h-9"
              />
              <Button type="submit" size="sm" disabled={!newComment.trim()} className="btn-save h-9 text-xs gap-1.5 cursor-pointer shrink-0">
                <Send className="h-3.5 w-3.5" />
                <span>Post</span>
              </Button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Tasks & Operations</h1>
            <Badge tone="primary">{tasks.length}</Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Store inventory restock triggers, procurement reviews, daily audit routines, and team assignments.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={loadTasks}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button
            size="sm"
            onClick={() => setShowModal(true)}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            New Task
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

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-card border border-border p-3 rounded-2xl shadow-xs">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks, descriptions, or assignees..."
            className="pl-9 bg-background h-10 w-full text-xs"
          />
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {/* Status Tabs */}
          <div className="flex items-center gap-1">
            {(['OPEN', 'IN_PROGRESS', 'COMPLETED', 'ALL'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  statusFilter === st
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Priority Filter */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Flag className="h-3.5 w-3.5" />
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground font-medium"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Select All Bar */}
      {filteredTasks.length > 0 && (
        <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground bg-muted/30 border border-border/60 rounded-xl">
          <div className="flex items-center gap-2">
            <Checkbox
              checked={
                paginatedTasks.length > 0 && paginatedTasks.every((t) => selectedTaskIds.has(t.id))
                  ? true
                  : paginatedTasks.some((t) => selectedTaskIds.has(t.id))
                  ? 'indeterminate'
                  : false
              }
              onCheckedChange={toggleSelectAll}
              aria-label="Select all tasks"
            />
            <span className="font-medium text-foreground">Select Page ({paginatedTasks.length} of {filteredTasks.length} tasks)</span>
          </div>
          {selectedTaskIds.size > 0 && (
            <span className="font-semibold text-primary">{selectedTaskIds.size} selected</span>
          )}
        </div>
      )}

      {/* Task Cards List */}
      {loading && tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card border border-border rounded-2xl">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mb-3" />
          <p className="text-sm text-muted-foreground">Loading tasks...</p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card border border-dashed border-border rounded-2xl text-center">
          <CheckSquare className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <h3 className="font-semibold text-foreground">No tasks in this view</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            Everything is up to date or no tasks match your active filters.
          </p>
          <Button
            size="sm"
            onClick={() => setShowModal(true)}
            className="mt-4 gap-2"
          >
            <Plus className="h-4 w-4" />
            Create Task
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {paginatedTasks.map((task) => {
            const isSelected = selectedTaskIds.has(task.id);
            return (
            <div
              key={task.id}
              onClick={() => openComments(task)}
              className={cn(
                "p-5 rounded-2xl border transition-all duration-200 bg-card hover:shadow-sm cursor-pointer",
                task.status === 'COMPLETED'
                  ? 'border-border/60 bg-muted/20 opacity-75'
                  : 'border-border hover:border-primary/40',
                isSelected && 'border-primary ring-1 ring-primary/40 bg-primary/5 dark:bg-primary/10'
              )}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3 flex-1">
                  <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSelectTask(task.id)}
                      aria-label={`Select ${task.title}`}
                    />
                  </div>
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Badge tone={getPriorityTone(task.priority)} size="sm">
                        {task.priority}
                      </Badge>

                      <h3 className={`text-base font-semibold text-foreground ${
                        task.status === 'COMPLETED' ? 'line-through text-muted-foreground' : ''
                      }`}>
                        {task.title}
                      </h3>
                    </div>

                    {task.description && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {task.description}
                    </p>
                  )}

                  <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1 flex-wrap">
                    {task.assignee_name ? (
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <Avatar seed={task.assignee_name || task.id} name={task.assignee_name} size={22} fallback="initials" />
                        <span>{task.assignee_name}</span>
                      </div>
                    ) : (
                      <span className="italic text-muted-foreground/80">Unassigned</span>
                    )}

                    {task.due_date && (
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Due {formatAppDate(task.due_date)}</span>
                      </div>
                    )}

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openComments(task);
                      }}
                      className="flex items-center gap-1 text-primary hover:underline font-medium"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Comments
                    </button>
                  </div>
                </div>
              </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                  {task.status !== 'COMPLETED' ? (
                    <Button
                      size="sm"
                      onClick={() => handleCompleteTask(task.id, task.title)}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Complete
                    </Button>
                  ) : (
                    <Badge tone="success" dot size="md">
                      Completed
                    </Badge>
                  )}
                  <RowActionMenu
                    onView={() => openComments(task)}
                    viewLabel="View Task Details"
                    onDelete={() => handleDeleteTask(task)}
                    deleteLabel="Delete Task"
                    deleteConfirmMessage={`Are you sure you want to delete task '${task.title}'?`}
                    extraItems={
                      task.status !== 'COMPLETED'
                        ? [
                            {
                              id: 'complete',
                              label: 'Mark as Completed',
                              icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
                              onClick: () => handleCompleteTask(task.id, task.title),
                            },
                          ]
                        : []
                    }
                  />
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      <ListPaginationBar
        page={taskPage}
        pageCount={taskPageCount}
        total={taskTotal}
        pageSize={taskPageSize}
        onPageChange={setTaskPage}
        onPageSizeChange={setTaskPageSize}
        entityLabel="tasks"
      />

      {/* New Task Modal */}
      {showModal && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <CheckSquare className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Create Task</h3>
                  <p className="text-xs text-muted-foreground">Assign work or inventory reminders to team members.</p>
                </div>
              </div>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3 py-2 rounded-lg">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleCreateTask} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Task Title <span className="text-destructive">*</span>
                </label>
                <Input
                  required
                  placeholder="e.g. Prepare 50 packs of Ragi Laddu for evening counter"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Description</label>
                <textarea
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                  placeholder="Additional context, batches, or instructions..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Priority</label>
                  <select
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Assignee</label>
                  <select
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground"
                    value={form.assignedTo}
                    onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName || m.email} ({m.role?.name || 'Member'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Due Date</label>
                <DatePicker
                  value={form.dueDate}
                  onChange={(val) => setForm({ ...form, dueDate: val })}
                  size="md"
                  placeholder="Select due date"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button type="submit" disabled={saving || !isFormDirty || !form.title.trim()}>
                  {saving ? 'Creating...' : 'Create Task'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowModal(false)} disabled={saving}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedTaskIds.size}
        entityLabel="tasks"
        onClearSelection={() => setSelectedTaskIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = filteredTasks.filter((t) => selectedTaskIds.has(t.id));
            openQuickReminder({
              targets: selected.map((t) => ({
                sourceType: 'TASK',
                sourceId: t.id,
                recordLabel: t.title,
              })),
            });
          }}
          disabled={bulkProcessing}
        >
          Add Reminder
        </BulkActionButton>
        <BulkActionButton
          variant="success"
          icon={<CheckCircle className="h-3.5 w-3.5" />}
          onClick={handleBulkComplete}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Completing...' : 'Mark Completed'}
        </BulkActionButton>
        <BulkActionButton
          variant="outline"
          icon={<Play className="h-3.5 w-3.5" />}
          onClick={handleBulkStart}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Start Progress'}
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
        title="Delete Selected Tasks?"
        description={`Move ${selectedTaskIds.size} selected task(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteTasks}
      />
    </div>
  );
}
