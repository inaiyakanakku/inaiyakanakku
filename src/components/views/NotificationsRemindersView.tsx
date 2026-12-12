import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Gauge,
  MailOpen,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  ServerCog,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  RecordRemindersPanel,
  type RecordReminderItem,
} from '@/components/common/RecordRemindersPanel';
import { cn } from '@/lib/utils';
import { formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { formatRecurrenceLabel } from '@/lib/quickReminder';

interface UsageMetricSummary {
  key: string;
  label: string;
  current: number;
  limit: number | null;
  percent: number;
  thresholdsCrossed: number[];
  highestThreshold: number | null;
  actionUrl: string;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  type?: string;
  action_url?: string | null;
  link_url?: string | null;
  source_type?: string | null;
  source_id?: string | null;
  reminder_id?: string | null;
  metadata_json?: {
    threshold?: number;
    resourceType?: string;
    percent?: number;
  } | null;
  is_read: boolean;
  created_at: string;
}

interface NotificationsRemindersViewProps {
  token: string;
  companyId: string;
  initialSubView?: 'reminders' | 'notifications';
  onNotificationsSynced?: () => void;
  showToast?: (msg: string, isError?: boolean) => void;
}

function resolveRecordRoute(rem: RecordReminderItem): string | null {
  switch (String(rem.source_type || '').toUpperCase()) {
    case 'INVOICE':
      return rem.source_id ? `#invoices/${rem.source_id}` : '#invoices';
    case 'CUSTOMER':
      return '#customers';
    case 'VENDOR':
      return '#vendors';
    case 'QUOTATION':
      return '#quotations';
    case 'ORDER':
      return '#orders';
    case 'PAYMENT':
      return '#payments';
    case 'PRODUCT':
      return '#products';
    case 'CUSTOM_RECORD':
      return rem.module_id ? `#custom/${rem.module_id}` : '#dashboard';
    case 'EXPENSE':
      return '#expenses';
    case 'TASK':
      return '#tasks';
    default:
      return null;
  }
}

export function NotificationsRemindersView({
  token,
  companyId,
  initialSubView = 'reminders',
  onNotificationsSynced,
  showToast,
}: NotificationsRemindersViewProps) {
  useUserDateTimePreferences();
  const [activeSubTab, setActiveSubTab] = useState<'reminders' | 'notifications' | 'scheduler'>(initialSubView);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'USAGE_ALERT' | 'REMINDER' | 'SYSTEM'>('ALL');
  const [readFilter, setReadFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [reminders, setReminders] = useState<RecordReminderItem[]>([]);
  const [usageSummary, setUsageSummary] = useState<UsageMetricSummary[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [checkingUsage, setCheckingUsage] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [schedulerStatus, setSchedulerStatus] = useState<any>(null);
  const [loadingScheduler, setLoadingScheduler] = useState(false);
  const [runningJobs, setRunningJobs] = useState(false);

  // Store callback props in refs so parent inline re-renders never re-trigger data fetches
  const onNotificationsSyncedRef = useRef(onNotificationsSynced);
  onNotificationsSyncedRef.current = onNotificationsSynced;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const hasLoadedRef = useRef(false);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Company-Id': companyId,
    }),
    [token, companyId]
  );

  const loadAll = useCallback(
    async (silent = false) => {
      if (!token || !companyId) return;
      if (!silent && !hasLoadedRef.current) {
        setLoading(true);
      }
      try {
        const [notifRes, remRes] = await Promise.all([
          fetch('/api/v1/notifications', { headers }),
          fetch('/api/v1/notifications/reminders', { headers }),
        ]);
        const [notifJson, remJson] = await Promise.all([notifRes.json(), remRes.json()]);
        if (notifRes.ok && notifJson.data) {
          setNotifications(notifJson.data.notifications || []);
          setUnreadCount(notifJson.data.unreadCount || 0);
          setUsageSummary(notifJson.data.usageSummary || []);
        }
        if (remRes.ok && Array.isArray(remJson.data)) {
          setReminders(remJson.data);
        }
        hasLoadedRef.current = true;
      } catch (err) {
        console.error('Failed to load notifications & reminders:', err);
      } finally {
        setLoading(false);
      }
    },
    [token, companyId, headers]
  );

  useEffect(() => {
    hasLoadedRef.current = false;
    loadAll();
  }, [loadAll]);

  const loadSchedulerStatus = useCallback(async () => {
    if (!token || !companyId) return;
    setLoadingScheduler(true);
    try {
      const res = await fetch('/api/v1/scheduler/status', { headers });
      const json = await res.json();
      if (res.ok && json.data) {
        setSchedulerStatus(json.data);
      }
    } catch {
      // Optional
    } finally {
      setLoadingScheduler(false);
    }
  }, [token, companyId, headers]);

  useEffect(() => {
    if (activeSubTab === 'scheduler') {
      loadSchedulerStatus();
    }
  }, [activeSubTab, loadSchedulerStatus]);

  const handleRunSchedulerNow = async () => {
    setRunningJobs(true);
    try {
      const res = await fetch('/api/v1/scheduler/run', { method: 'POST', headers });
      const json = await res.json();
      if (res.ok) {
        await Promise.all([loadAll(true), loadSchedulerStatus()]);
        onNotificationsSyncedRef.current?.();
        const s = json.data?.summary || {};
        showToastRef.current?.(
          `Jobs complete: ${s.dueRemindersTriggered || 0} reminders, ${s.overdueInvoicesMarked || 0} overdue invoices, ${s.scheduledWorkflowsRun || 0} workflows.`
        );
      } else {
        showToastRef.current?.(json.error?.message || 'Failed to run scheduled jobs.', true);
      }
    } catch {
      showToastRef.current?.('Failed to run scheduled jobs.', true);
    } finally {
      setRunningJobs(false);
    }
  };

  const handleCheckUsageNow = async () => {
    setCheckingUsage(true);
    try {
      const res = await fetch('/api/v1/notifications/check-usage', { method: 'POST', headers });
      const json = await res.json();
      if (res.ok) {
        await loadAll(true);
        onNotificationsSyncedRef.current?.();
        const alertsCreated = json.data?.insertedAlerts?.length || 0;
        const dueCreated = json.data?.triggeredReminders?.length || 0;
        showToastRef.current?.(
          alertsCreated || dueCreated
            ? `Synced ${alertsCreated} usage alert(s) and ${dueCreated} due reminder(s).`
            : 'Usage thresholds (80% / 90% / 95% / 100%) & reminders are up to date.'
        );
      }
    } catch {
      showToastRef.current?.('Could not refresh usage alerts.', true);
    } finally {
      setCheckingUsage(false);
    }
  };

  const handleToggleNotificationRead = async (notif: NotificationItem) => {
    const endpoint = notif.is_read ? 'unread' : 'read';
    try {
      const res = await fetch(`/api/v1/notifications/${notif.id}/${endpoint}`, {
        method: 'PATCH',
        headers,
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: !notif.is_read } : n))
        );
        setUnreadCount((c) => (notif.is_read ? c + 1 : Math.max(0, c - 1)));
        onNotificationsSyncedRef.current?.();
      }
    } catch {
      // ignore
    }
  };

  const handleDismissNotification = async (notif: NotificationItem) => {
    try {
      const res = await fetch(`/api/v1/notifications/${notif.id}/dismiss`, {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.id !== notif.id));
        if (!notif.is_read) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        onNotificationsSyncedRef.current?.();
        showToastRef.current?.('Notification dismissed.');
      }
    } catch {
      showToastRef.current?.('Failed to dismiss notification.', true);
    }
  };

  const handleSnoozeNotification = async (notif: NotificationItem, minutes: number) => {
    try {
      const res = await fetch(`/api/v1/notifications/${notif.id}/snooze`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ minutes }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.id !== notif.id));
        if (!notif.is_read) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        await loadAll(true);
        onNotificationsSyncedRef.current?.();
        const label = minutes >= 1440 ? '1 day' : minutes >= 60 ? '1 hour' : `${minutes}m`;
        showToastRef.current?.(`Reminder snoozed for ${label}.`);
      }
    } catch {
      showToastRef.current?.('Failed to snooze reminder.', true);
    }
  };

  const handleClearReadNotifications = async () => {
    try {
      const res = await fetch('/api/v1/notifications/clear-read', { method: 'POST', headers });
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => !n.is_read));
        onNotificationsSyncedRef.current?.();
        showToastRef.current?.('Cleared read notifications.');
      }
    } catch {
      showToastRef.current?.('Failed to clear read notifications.', true);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await fetch(`/api/v1/notifications/${id}/read`, { method: 'PATCH', headers });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      onNotificationsSyncedRef.current?.();
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch('/api/v1/notifications/mark-all-read', { method: 'POST', headers });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      onNotificationsSyncedRef.current?.();
      showToastRef.current?.('All notifications marked as read.');
    } catch {
      showToastRef.current?.('Failed to mark all as read.', true);
    }
  };

  const handleReminderStatus = async (
    id: string,
    payload: { status?: 'COMPLETED' | 'DISMISSED' | 'PENDING'; remindAt?: string }
  ) => {
    try {
      const res = await fetch(`/api/v1/notifications/reminders/${id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await loadAll(true);
        onNotificationsSyncedRef.current?.();
        showToastRef.current?.(payload.status === 'COMPLETED' ? 'Reminder completed.' : 'Reminder updated.');
      }
    } catch {
      showToastRef.current?.('Failed to update reminder.', true);
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/notifications/reminders/${id}`, { method: 'DELETE', headers });
      if (res.ok) {
        setReminders((prev) => prev.filter((r) => r.id !== id));
        onNotificationsSyncedRef.current?.();
        showToastRef.current?.('Reminder deleted.');
      }
    } catch {
      showToastRef.current?.('Failed to delete reminder.', true);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (readFilter === 'UNREAD' && n.is_read) return false;
    if (readFilter === 'READ' && !n.is_read) return false;
    const cat = String(n.category || n.type || 'SYSTEM').toUpperCase();
    if (categoryFilter === 'ALL') return true;
    if (categoryFilter === 'SYSTEM') return cat !== 'USAGE_ALERT' && cat !== 'REMINDER';
    return cat === categoryFilter;
  });

  const readCount = notifications.filter((n) => n.is_read).length;
  const unreadTabCount = notifications.filter((n) => !n.is_read).length;

  const dueOrPendingReminders = reminders.filter(
    (r) => r.status === 'TRIGGERED' || r.status === 'PENDING'
  );
  const completedReminders = reminders.filter(
    (r) => r.status === 'COMPLETED' || r.status === 'DISMISSED'
  );
  const meteredSummary = usageSummary.filter((u) => u.limit !== null);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-2xl p-5 shadow-2xs">
        <div>
          <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            Notifications &amp; Record Reminders
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Automatic plan threshold alerts at <strong>80% · 90% · 95% · 100%</strong> usage plus custom record reminders with live field tags.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={checkingUsage}
            onClick={handleCheckUsageNow}
            className="h-8 text-xs gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', checkingUsage && 'animate-spin')} />
            Refresh Alerts
          </Button>
          {unreadCount > 0 && (
            <Button type="button" size="sm" variant="outline" onClick={handleMarkAllRead} className="h-8 text-xs gap-1.5">
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read ({unreadCount})
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={() => {
              setActiveSubTab('reminders');
              setShowComposer((v) => !v);
            }}
            className="h-8 text-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            {showComposer ? 'Hide Composer' : 'Add Record Reminder'}
          </Button>
        </div>
      </div>

      {/* Live Usage Threshold Tracker (80% / 90% / 95% / 100%) */}
      {meteredSummary.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <Gauge className="h-4 w-4 text-primary" />
              Plan Usage Alert Thresholds (80% · 90% · 95% · 100%)
            </div>
            <span className="text-[11px] text-muted-foreground">
              Notifications are sent automatically whenever any resource reaches these milestones.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {meteredSummary.map((item) => {
              const barColor =
                item.percent >= 95
                  ? 'bg-rose-500'
                  : item.percent >= 90
                  ? 'bg-orange-500'
                  : item.percent >= 80
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              return (
                <a
                  key={item.key}
                  href={item.actionUrl}
                  className="rounded-xl border border-border/80 bg-muted/20 hover:bg-muted/35 p-3.5 space-y-2 transition-colors block"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">{item.label}</span>
                    <span className="font-mono font-bold text-foreground">{item.percent}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn('h-full transition-all', barColor)}
                      style={{ width: `${Math.max(item.current > 0 ? 3 : 0, item.percent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="font-mono text-muted-foreground">
                      {item.current} / {item.limit}
                    </span>
                    <div className="flex items-center gap-1">
                      {[80, 90, 95, 100].map((t) => (
                        <span
                          key={t}
                          className={cn(
                            'px-1 py-0.2 rounded font-mono',
                            item.percent >= t
                              ? t === 100
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold'
                              : 'text-muted-foreground/60'
                          )}
                        >
                          {t}%
                        </span>
                      ))}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <Tabs
        value={activeSubTab}
        onValueChange={(v) => setActiveSubTab(v as 'reminders' | 'notifications' | 'scheduler')}
      >
        <TabsList>
          <TabsTrigger value="reminders" className="gap-1.5 text-xs">
            <BellRing className="h-3.5 w-3.5" />
            Record Reminders ({dueOrPendingReminders.length})
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5 text-xs">
            <Bell className="h-3.5 w-3.5" />
            All Notifications ({notifications.length})
          </TabsTrigger>
          <TabsTrigger value="scheduler" className="gap-1.5 text-xs">
            <ServerCog className="h-3.5 w-3.5" />
            Background Scheduler
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {activeSubTab === 'reminders' ? (
        <div className="space-y-5">
          {showComposer && (
            <RecordRemindersPanel
              token={token}
              companyId={companyId}
              allowRecordPicker
              defaultOpenComposer
              onReminderCreated={() => {
                setShowComposer(false);
                loadAll(true);
                onNotificationsSyncedRef.current?.();
                showToastRef.current?.('Record reminder saved!');
              }}
            />
          )}

          {loading ? (
            <div className="p-8 text-center text-xs text-muted-foreground">Loading reminders...</div>
          ) : dueOrPendingReminders.length === 0 && !showComposer ? (
            <div className="bg-card border border-border rounded-2xl p-8 text-center space-y-3">
              <BellRing className="h-8 w-8 text-primary/60 mx-auto" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-foreground">No active reminders yet</div>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Create custom reminders tied to any Invoice, Customer, Order, Quotation, or Custom Record — insert live record fields right inside your reminder text.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => setShowComposer(true)}
                className="text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Create First Record Reminder
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {dueOrPendingReminders.map((rem) => {
                const recordHref = resolveRecordRoute(rem);
                return (
                  <div
                    key={rem.id}
                    className={cn(
                      'bg-card rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 shadow-2xs',
                      rem.status === 'TRIGGERED'
                        ? 'border-amber-500/45 bg-amber-500/5'
                        : 'border-border'
                    )}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-foreground">{rem.title}</span>
                        <Badge tone={rem.status === 'TRIGGERED' ? 'warning' : 'info'} className="text-[10px]">
                          {rem.status === 'TRIGGERED' ? 'DUE / ALERTED' : 'SCHEDULED'}
                        </Badge>
                        {formatRecurrenceLabel(rem.recurrence_rule) && (
                          <Badge tone="outline" className="text-[10px] gap-1">
                            <Repeat className="h-2.5 w-2.5" />
                            {formatRecurrenceLabel(rem.recurrence_rule)}
                          </Badge>
                        )}
                        {rem.record_label && (
                          <Badge tone="outline" className="text-[10px] font-mono">
                            {rem.source_type}: {rem.record_label}
                          </Badge>
                        )}
                      </div>

                      {/* Customized reminder message with record fields already interpolated */}
                      <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap bg-muted/25 border border-border/60 rounded-xl p-3">
                        {rem.rendered_message}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" />
                          {formatAppDateTime(rem.remind_at)}
                        </span>
                        {recordHref && (
                          <a
                            href={recordHref}
                            className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                          >
                            Open {rem.source_type}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleReminderStatus(rem.id, { status: 'COMPLETED' })}
                        className="h-8 text-xs gap-1"
                      >
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Done
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const later = new Date(Date.now() + 60 * 60 * 1000).toISOString();
                          handleReminderStatus(rem.id, { status: 'PENDING', remindAt: later });
                        }}
                        className="h-8 text-xs"
                      >
                        Snooze +1h
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
                          handleReminderStatus(rem.id, { status: 'PENDING', remindAt: tomorrow });
                        }}
                        className="h-8 text-xs"
                      >
                        Snooze +1d
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleReminderStatus(rem.id, { status: 'DISMISSED' })}
                        className="h-8 text-xs"
                      >
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteReminder(rem.id)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600"
                        title="Delete reminder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}

              {completedReminders.length > 0 && (
                <details className="bg-card border border-border rounded-2xl p-4">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground">
                    Completed / Dismissed Reminders ({completedReminders.length})
                  </summary>
                  <div className="mt-3 space-y-2">
                    {completedReminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="p-3 rounded-xl border border-border/60 bg-muted/20 flex items-start justify-between gap-2 text-xs opacity-80"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground line-through">{rem.title}</span>
                            <Badge tone="success" className="text-[10px]">
                              {rem.status}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground whitespace-pre-wrap">
                            {rem.rendered_message}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteReminder(rem.id)}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Read/Unread Filter + Category Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `All (${notifications.length})` },
                  { id: 'UNREAD', label: `Unread (${unreadTabCount})` },
                  { id: 'READ', label: `Read (${readCount})` },
                ] as const
              ).map((rf) => (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => setReadFilter(rf.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer',
                    readFilter === rf.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  )}
                >
                  {rf.label}
                </button>
              ))}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as any)}
                className="h-8 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                aria-label="Filter notifications by category"
              >
                <option value="ALL">All Categories</option>
                <option value="REMINDER">Reminders</option>
                <option value="USAGE_ALERT">Usage Alerts</option>
                <option value="SYSTEM">System &amp; Workflows</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              {readCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleClearReadNotifications}
                  className="h-8 text-xs text-muted-foreground hover:text-rose-600"
                >
                  Clear Read
                </Button>
              )}
              <span className="text-[11px] text-muted-foreground">
                Auto-clears 7 days after notified
              </span>
            </div>
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="bg-card border border-border rounded-2xl p-8 text-center text-xs text-muted-foreground">
              No notifications in this category yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNotifications.map((notif) => {
                const cat = String(notif.category || notif.type || 'SYSTEM').toUpperCase();
                const threshold = notif.metadata_json?.threshold;
                const targetUrl = notif.action_url || notif.link_url;
                return (
                  <div
                    key={notif.id}
                    onClick={() => {
                      if (!notif.is_read) handleMarkRead(notif.id);
                      if (targetUrl) window.location.hash = targetUrl;
                    }}
                    className={cn(
                      'rounded-2xl border p-4 transition-all cursor-pointer flex items-start justify-between gap-3',
                      notif.is_read
                        ? 'bg-card border-border opacity-80 hover:opacity-100'
                        : 'bg-primary/5 border-primary/30 shadow-2xs'
                    )}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {cat === 'USAGE_ALERT' ? (
                          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                        ) : cat === 'REMINDER' ? (
                          <BellRing className="h-4 w-4 text-primary shrink-0" />
                        ) : (
                          <Bell className="h-4 w-4 text-muted-foreground shrink-0" />
                        )}
                        <span className="text-xs font-bold text-foreground">{notif.title}</span>
                        <Badge
                          tone={
                            cat === 'USAGE_ALERT'
                              ? threshold && threshold >= 95
                                ? 'destructive'
                                : 'warning'
                              : cat === 'REMINDER'
                              ? 'primary'
                              : 'neutral'
                          }
                          className="text-[10px]"
                        >
                          {cat === 'USAGE_ALERT' && threshold ? `${threshold}% USAGE` : cat}
                        </Badge>
                        {!notif.is_read && <span className="w-2 h-2 rounded-full bg-primary" />}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                        {notif.message}
                      </p>
                      <div className="flex items-center gap-3 text-[10px] text-muted-foreground font-mono">
                        <span>
                          {formatAppDateTime(notif.created_at)}
                        </span>
                        {targetUrl && (
                          <span className="inline-flex items-center gap-0.5 text-primary font-sans font-semibold">
                            View <ArrowUpRight className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      className="flex flex-wrap items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {cat === 'REMINDER' && notif.reminder_id && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleSnoozeNotification(notif, 15)}
                            className="h-7 px-2 text-[11px]"
                            title="Snooze reminder 15 minutes"
                          >
                            Snooze 15m
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleSnoozeNotification(notif, 60)}
                            className="h-7 px-2 text-[11px]"
                            title="Snooze reminder 1 hour"
                          >
                            +1h
                          </Button>
                        </>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleToggleNotificationRead(notif)}
                        className="h-7 px-2 text-[11px] gap-1"
                      >
                        <MailOpen className="h-3 w-3" />
                        {notif.is_read ? 'Mark unread' : 'Mark read'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDismissNotification(notif)}
                        className="h-7 px-2 text-[11px] text-muted-foreground hover:text-rose-600 gap-1"
                        title="Dismiss notification"
                      >
                        <X className="h-3 w-3" />
                        Dismiss
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'scheduler' && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <ServerCog className="h-4 w-4 text-primary" />
                Scheduled Background Execution
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automatically processes due record reminders (in-app &amp; email), 80–100% usage alerts, overdue invoice flags, scheduled cron workflows, queued emails, and outbox jobs.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge tone={schedulerStatus?.stats?.workerRunning ? 'success' : 'info'} className="text-[10px]">
                {schedulerStatus?.stats?.workerRunning ? 'In-Process Worker Active' : 'Vercel Cron + API Ready'}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={runningJobs}
                onClick={handleRunSchedulerNow}
                className="h-8 text-xs gap-1.5"
              >
                <Play className="h-3.5 w-3.5" />
                {runningJobs ? 'Running...' : 'Run Jobs Now'}
              </Button>
            </div>
          </div>

          {loadingScheduler && !schedulerStatus ? (
            <div className="text-xs text-muted-foreground py-4">Loading scheduler status...</div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                {[
                  { label: 'Cron Workflows', val: schedulerStatus?.counts?.activeScheduledWorkflows ?? 0 },
                  { label: 'Pending Reminders', val: schedulerStatus?.counts?.pendingReminders ?? 0 },
                  { label: 'Due Reminders', val: schedulerStatus?.counts?.triggeredReminders ?? 0 },
                  { label: 'Overdue Candidates', val: schedulerStatus?.counts?.overdueInvoicesPendingMark ?? 0 },
                  { label: 'Queued Emails', val: schedulerStatus?.counts?.queuedEmails ?? 0 },
                  { label: 'Outbox Backlog', val: schedulerStatus?.counts?.pendingOutboxEvents ?? 0 },
                ].map((c) => (
                  <div key={c.label} className="rounded-xl border border-border/70 bg-muted/20 p-3">
                    <div className="text-[11px] text-muted-foreground">{c.label}</div>
                    <div className="text-base font-bold font-mono text-foreground mt-0.5">{c.val}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-foreground">Recent Execution Runs</div>
                {Array.isArray(schedulerStatus?.recentRuns) && schedulerStatus.recentRuns.length > 0 ? (
                  <div className="divide-y divide-border/70 border border-border rounded-xl overflow-hidden text-xs">
                    {schedulerStatus.recentRuns.map((run: any) => (
                      <div key={run.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground">{run.trigger_source}</span>
                            <Badge
                              tone={run.status === 'COMPLETED' ? 'success' : run.status === 'FAILED' ? 'destructive' : 'warning'}
                              className="text-[10px]"
                            >
                              {run.status}
                            </Badge>
                            {run.duration_ms != null && (
                              <span className="text-[10px] font-mono text-muted-foreground">{run.duration_ms}ms</span>
                            )}
                          </div>
                          {run.summary_json && (
                            <div className="text-[11px] text-muted-foreground font-mono">
                              reminders: {run.summary_json.dueRemindersTriggered ?? 0} · emails:{' '}
                              {run.summary_json.reminderEmailsSent ?? 0} · overdue:{' '}
                              {run.summary_json.overdueInvoicesMarked ?? 0} · workflows:{' '}
                              {run.summary_json.scheduledWorkflowsRun ?? 0} · alerts:{' '}
                              {run.summary_json.usageAlertsCreated ?? 0}
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                          {formatAppDateTime(run.started_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">No scheduled runs recorded yet. Click Run Jobs Now to test immediately.</div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
