import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatAppDateTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  RECURRENCE_OPTIONS,
  formatRecurrenceLabel,
  type RecurrenceRule,
} from '@/lib/quickReminder';

export type ReminderSourceType =
  | 'INVOICE'
  | 'CUSTOMER'
  | 'VENDOR'
  | 'QUOTATION'
  | 'ORDER'
  | 'PAYMENT'
  | 'PRODUCT'
  | 'EXPENSE'
  | 'TASK'
  | 'CUSTOM_RECORD'
  | 'GENERAL';

export interface RecordFieldChip {
  key: string;
  label: string;
  sampleValue: string;
}

export interface RecordReminderItem {
  id: string;
  company_id: string;
  source_type: string;
  source_id: string | null;
  module_id: string | null;
  record_label: string | null;
  title: string;
  message_template: string;
  rendered_message: string;
  remind_at: string;
  recurrence_rule?: RecurrenceRule | string;
  status: 'PENDING' | 'TRIGGERED' | 'COMPLETED' | 'DISMISSED';
  notified_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface RecordRemindersPanelProps {
  token: string;
  companyId: string;
  sourceType?: ReminderSourceType;
  sourceId?: string;
  moduleId?: string | null;
  recordLabel?: string;
  allowRecordPicker?: boolean;
  defaultOpenComposer?: boolean;
  compact?: boolean;
  onReminderCreated?: (rem: RecordReminderItem) => void;
  onReminderChanged?: () => void;
}

export const SOURCE_TYPE_OPTIONS: { value: ReminderSourceType; label: string }[] = [
  { value: 'GENERAL', label: 'General Reminder' },
  { value: 'INVOICE', label: 'Invoice' },
  { value: 'CUSTOMER', label: 'Customer' },
  { value: 'QUOTATION', label: 'Quotation' },
  { value: 'ORDER', label: 'Order' },
  { value: 'PAYMENT', label: 'Payment' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'VENDOR', label: 'Vendor' },
  { value: 'PRODUCT', label: 'Product' },
  { value: 'TASK', label: 'Task' },
  { value: 'CUSTOM_RECORD', label: 'Custom Record' },
];
const SOURCE_OPTIONS = SOURCE_TYPE_OPTIONS;

function toLocalDatetimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function interpolateClientPreview(template: string, values: Record<string, string>): string {
  if (!template) return '';
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(values)) {
    map.set(k.toLowerCase(), v);
  }
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (m, key) => {
    const val = map.get(String(key).trim().toLowerCase());
    return val ? val : m;
  });
}

export const RecordRemindersPanel: React.FC<RecordRemindersPanelProps> = ({
  token,
  companyId,
  sourceType: propSourceType = 'GENERAL',
  sourceId: propSourceId = '',
  moduleId: propModuleId = null,
  recordLabel: propRecordLabel = '',
  allowRecordPicker = false,
  defaultOpenComposer = false,
  compact = false,
  onReminderCreated,
  onReminderChanged,
}) => {
  useUserDateTimePreferences();
  const [selectedSourceType, setSelectedSourceType] = useState<ReminderSourceType>(propSourceType);
  const [selectedSourceId, setSelectedSourceId] = useState<string>(propSourceId);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(propModuleId);
  const [selectedRecordLabel, setSelectedRecordLabel] = useState<string>(propRecordLabel);

  const [recordQuery, setRecordQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ id: string; label: string; moduleId?: string }[]>([]);
  const [searchingRecords, setSearchingRecords] = useState(false);

  const [fields, setFields] = useState<RecordFieldChip[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [reminders, setReminders] = useState<RecordReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(defaultOpenComposer);
  const [saving, setSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('');
  const [schedulePreset, setSchedulePreset] = useState<'NOW' | '1H' | 'TOMORROW' | 'CUSTOM'>('NOW');
  const [customRemindAt, setCustomRemindAt] = useState(() => toLocalDatetimeInput(new Date()));
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('NONE');
  const [notifyEmail, setNotifyEmail] = useState(false);
  const [notifyEmailTo, setNotifyEmailTo] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!allowRecordPicker) {
      setSelectedSourceType(propSourceType);
      setSelectedSourceId(propSourceId);
      setSelectedModuleId(propModuleId);
      setSelectedRecordLabel(propRecordLabel);
    }
  }, [allowRecordPicker, propSourceType, propSourceId, propModuleId, propRecordLabel]);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Company-Id': companyId,
    }),
    [token, companyId]
  );

  const fetchReminders = useCallback(async () => {
    if (!token || !companyId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (!allowRecordPicker && selectedSourceType && selectedSourceId) {
        qs.set('sourceType', selectedSourceType);
        qs.set('sourceId', selectedSourceId);
      }
      const res = await fetch(`/api/v1/notifications/reminders${qs.toString() ? `?${qs.toString()}` : ''}`, {
        headers,
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setReminders(json.data);
      }
    } catch {
      // Soft fallback
    } finally {
      setLoading(false);
    }
  }, [token, companyId, allowRecordPicker, selectedSourceType, selectedSourceId, headers]);

  const fetchFields = useCallback(async () => {
    if (!token || !companyId) return;
    try {
      const qs = new URLSearchParams({ sourceType: selectedSourceType });
      if (selectedSourceId) qs.set('sourceId', selectedSourceId);
      if (selectedModuleId) qs.set('moduleId', selectedModuleId);
      const res = await fetch(`/api/v1/notifications/record-fields?${qs.toString()}`, { headers });
      const json = await res.json();
      if (res.ok && json.data) {
        setFields(json.data.fields || []);
        setFieldValues(json.data.values || {});
        if (json.data.recordLabel) {
          setSelectedRecordLabel((prev) => prev || json.data.recordLabel);
        }
      }
    } catch {
      // Soft fallback
    }
  }, [token, companyId, selectedSourceType, selectedSourceId, selectedModuleId, headers]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  useEffect(() => {
    const onUpdated = () => {
      void fetchReminders();
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdated);
  }, [fetchReminders]);

  useEffect(() => {
    fetchFields();
  }, [fetchFields]);

  useEffect(() => {
    if (!allowRecordPicker || selectedSourceType === 'GENERAL' || !token || !companyId) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setSearchingRecords(true);
    const qs = new URLSearchParams({
      sourceType: selectedSourceType,
      q: recordQuery,
    });
    if (selectedModuleId) qs.set('moduleId', selectedModuleId);

    fetch(`/api/v1/notifications/records-search?${qs.toString()}`, { headers })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && Array.isArray(json.data)) {
          setSearchResults(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSearchingRecords(false);
      });

    return () => {
      cancelled = true;
    };
  }, [allowRecordPicker, selectedSourceType, recordQuery, selectedModuleId, token, companyId, headers]);

  const insertFieldToken = (fieldKey: string) => {
    const tokenText = `{{${fieldKey}}}`;
    const el = textareaRef.current;
    if (!el) {
      setMessageTemplate((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${tokenText}`);
      return;
    }
    const start = el.selectionStart ?? messageTemplate.length;
    const end = el.selectionEnd ?? messageTemplate.length;
    const next = messageTemplate.slice(0, start) + tokenText + messageTemplate.slice(end);
    setMessageTemplate(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tokenText.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const resolveRemindAtIso = (): string => {
    const now = new Date();
    if (schedulePreset === 'NOW') return now.toISOString();
    if (schedulePreset === '1H') return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    if (schedulePreset === 'TOMORROW') {
      const t = new Date(now);
      t.setDate(t.getDate() + 1);
      t.setHours(9, 0, 0, 0);
      return t.toISOString();
    }
    const parsed = new Date(customRemindAt);
    return Number.isNaN(parsed.getTime()) ? now.toISOString() : parsed.toISOString();
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageTemplate.trim()) {
      setStatusError('Please enter a reminder message.');
      return;
    }
    setSaving(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/v1/notifications/reminders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sourceType: selectedSourceType,
          sourceId: selectedSourceId || null,
          moduleId: selectedModuleId || null,
          recordLabel: selectedRecordLabel || null,
          title:
            title.trim() ||
            (selectedRecordLabel ? `Follow up: ${selectedRecordLabel}` : 'Custom Record Reminder'),
          messageTemplate: messageTemplate.trim(),
          remindAt: resolveRemindAtIso(),
          recurrenceRule,
          recordFields: fieldValues,
          notifyEmail,
          notifyEmailTo: notifyEmailTo.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to save reminder.');

      setTitle('');
      setMessageTemplate('');
      setRecurrenceRule('NONE');
      setNotifyEmail(false);
      setNotifyEmailTo('');
      if (!allowRecordPicker) setComposerOpen(false);
      await fetchReminders();
      onReminderCreated?.(json.data);
      onReminderChanged?.();
    } catch (err: any) {
      setStatusError(err.message || 'Could not save reminder.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateReminderStatus = async (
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
        await fetchReminders();
        onReminderChanged?.();
      }
    } catch {
      // Soft fail
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/notifications/reminders/${id}`, {
        method: 'DELETE',
        headers,
      });
      if (res.ok) {
        setReminders((prev) => prev.filter((r) => r.id !== id));
        onReminderChanged?.();
      }
    } catch {
      // Soft fail
    }
  };

  const livePreview = useMemo(
    () => interpolateClientPreview(messageTemplate, fieldValues),
    [messageTemplate, fieldValues]
  );

  const activeCount = reminders.filter((r) => r.status === 'PENDING' || r.status === 'TRIGGERED').length;

  return (
    <div
      className={cn(
        'bg-card border border-border rounded-2xl shadow-2xs space-y-3',
        compact ? 'p-4' : 'p-5'
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <BellRing className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
              <span>{allowRecordPicker ? 'Record Reminder Composer' : 'Record Reminders'}</span>
              {activeCount > 0 && (
                <Badge tone="warning" className="text-[10px]">
                  {activeCount} Active
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {selectedRecordLabel && !allowRecordPicker
                ? `Custom reminders & follow-ups for ${selectedRecordLabel}`
                : 'Attach custom reminder messages using live record fields.'}
            </p>
          </div>
        </div>

        {!allowRecordPicker && (
          <Button
            type="button"
            size="sm"
            variant={composerOpen ? 'outline' : 'primary'}
            onClick={() => setComposerOpen((v) => !v)}
            className="h-7 text-[11px] gap-1"
          >
            {composerOpen ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {composerOpen ? 'Close' : 'Add Reminder'}
          </Button>
        )}
      </div>

      {/* Composer Form */}
      {composerOpen && (
        <form
          onSubmit={handleSaveReminder}
          className="rounded-xl border border-primary/25 bg-muted/25 p-3.5 space-y-3 text-xs"
        >
          {allowRecordPicker && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-foreground block mb-1">Record Type</label>
                <select
                  value={selectedSourceType}
                  onChange={(e) => {
                    const nextType = e.target.value as ReminderSourceType;
                    setSelectedSourceType(nextType);
                    setSelectedSourceId('');
                    setSelectedModuleId(null);
                    setSelectedRecordLabel('');
                    setRecordQuery('');
                  }}
                  className="w-full h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  {SOURCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSourceType !== 'GENERAL' && (
                <div>
                  <label className="text-[11px] font-semibold text-foreground block mb-1">
                    Select {SOURCE_OPTIONS.find((o) => o.value === selectedSourceType)?.label || 'Record'}
                  </label>
                  <div className="relative mb-1.5">
                    <Search className="h-3 w-3 text-muted-foreground absolute left-2.5 top-2.5" />
                    <Input
                      value={recordQuery}
                      onChange={(e) => setRecordQuery(e.target.value)}
                      placeholder="Filter records..."
                      className="h-8 pl-7 text-xs bg-background"
                    />
                  </div>
                  <select
                    value={selectedSourceId}
                    onChange={(e) => {
                      const pickedId = e.target.value;
                      setSelectedSourceId(pickedId);
                      const picked = searchResults.find((x) => x.id === pickedId);
                      setSelectedRecordLabel(picked?.label || '');
                      setSelectedModuleId(picked?.moduleId || null);
                    }}
                    className="w-full h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                  >
                    <option value="">
                      {searchingRecords
                        ? 'Loading records...'
                        : searchResults.length === 0
                        ? 'No matching records (optional)'
                        : '-- Pick a record --'}
                    </option>
                    {searchResults.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold text-foreground block mb-1">Reminder Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  selectedRecordLabel ? `Follow up: ${selectedRecordLabel}` : 'Payment follow-up reminder'
                }
                className="h-8 text-xs bg-background"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-foreground block mb-1">When to Remind</label>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'NOW', label: 'Now' },
                    { id: '1H', label: '+1 Hr' },
                    { id: 'TOMORROW', label: 'Tomorrow 9AM' },
                    { id: 'CUSTOM', label: 'Pick Time' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSchedulePreset(p.id)}
                    className={cn(
                      'px-2 py-1 rounded-md border text-[11px] font-medium transition-colors',
                      schedulePreset === p.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {schedulePreset === 'CUSTOM' && (
                <Input
                  type="datetime-local"
                  value={customRemindAt}
                  onChange={(e) => setCustomRemindAt(e.target.value)}
                  className="h-8 text-xs font-mono bg-background mt-1.5"
                />
              )}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-foreground flex items-center gap-1 mb-1">
              <Repeat className="h-3 w-3 text-muted-foreground" />
              Repeat
            </label>
            <select
              value={recurrenceRule}
              onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
              className="w-full sm:w-56 h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
            >
              {RECURRENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Clickable Record Fields Toolbar */}
          {fields.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-primary" />
                Click any record field to insert into your reminder message:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {fields.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => insertFieldToken(f.key)}
                    title={f.sampleValue ? `Value: ${f.sampleValue}` : `Insert {{${f.key}}}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-background hover:border-primary hover:bg-primary/8 text-[11px] text-foreground transition-colors cursor-pointer"
                  >
                    <span className="text-primary font-bold">+</span>
                    <span>{f.label}</span>
                    {f.sampleValue && (
                      <span className="text-[10px] text-muted-foreground font-mono max-w-[110px] truncate">
                        ({f.sampleValue})
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Customized Reminder Message Textarea */}
          <div>
            <label className="text-[11px] font-semibold text-foreground block mb-1">
              Reminder Message (supports custom text &amp; record fields like{' '}
              <code className="font-mono text-primary">{'{{customer_name}}'}</code>)
            </label>
            <textarea
              ref={textareaRef}
              rows={3}
              required
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              placeholder="Example: Follow up with {{customer_name}} regarding {{invoice_number}} (Balance: {{balance_due}})."
              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
            />
          </div>

          {/* Live Rendered Preview */}
          {messageTemplate.trim() && (
            <div className="rounded-lg border border-border/80 bg-background/80 p-2.5 space-y-0.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Live Reminder Preview
              </div>
              <div className="text-xs text-foreground whitespace-pre-wrap">{livePreview}</div>
            </div>
          )}

          {statusError && (
            <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-400">
              {statusError}
            </div>
          )}

          {/* Optional Email Alert Toggle when Reminder becomes Due */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="rounded border-border"
              />
              Also send email alert in background when due
            </label>
            {notifyEmail && (
              <Input
                type="email"
                value={notifyEmailTo}
                onChange={(e) => setNotifyEmailTo(e.target.value)}
                placeholder="Optional recipient email (defaults to your account email)"
                className="h-7 text-[11px] font-mono bg-background sm:max-w-xs"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button type="submit" size="sm" variant="save" disabled={saving} className="h-8 text-xs gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              {saving ? 'Saving Reminder...' : 'Save Reminder'}
            </Button>
          </div>
        </form>
      )}

      {/* Existing Reminders List (shown in embedded mode cleanly when reminders exist) */}
      {!allowRecordPicker && (
        loading ? (
          <div className="text-[11px] text-muted-foreground py-2">Loading reminders...</div>
        ) : reminders.length > 0 ? (
          <div className="space-y-2">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className={cn(
                  'p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-2',
                  rem.status === 'TRIGGERED'
                    ? 'border-amber-500/40 bg-amber-500/8'
                    : rem.status === 'COMPLETED'
                    ? 'border-border/60 bg-muted/20 opacity-75'
                    : 'border-border bg-background/70'
                )}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-foreground">{rem.title}</span>
                    <Badge
                      tone={
                        rem.status === 'TRIGGERED'
                          ? 'warning'
                          : rem.status === 'COMPLETED'
                          ? 'success'
                          : 'info'
                      }
                      className="text-[10px]"
                    >
                      {rem.status === 'TRIGGERED' ? 'DUE NOW' : rem.status}
                    </Badge>
                    {formatRecurrenceLabel(rem.recurrence_rule) && (
                      <Badge tone="outline" className="text-[10px] gap-1">
                        <Repeat className="h-2.5 w-2.5" />
                        {formatRecurrenceLabel(rem.recurrence_rule)}
                      </Badge>
                    )}
                    <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1">
                      <Clock className="h-2.5 w-2.5" />
                      {formatAppDateTime(rem.remind_at)}
                    </span>
                  </div>
                  <p className="text-foreground/90 whitespace-pre-wrap leading-relaxed">
                    {rem.rendered_message}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {rem.status !== 'COMPLETED' && rem.status !== 'DISMISSED' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleUpdateReminderStatus(rem.id, {
                            status: 'PENDING',
                            remindAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                          })
                        }
                        className="h-7 px-2 text-[11px]"
                        title="Snooze +1 hour"
                      >
                        Snooze +1h
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleUpdateReminderStatus(rem.id, { status: 'DISMISSED' })}
                        className="h-7 px-2 text-[11px]"
                      >
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleUpdateReminderStatus(rem.id, { status: 'COMPLETED' })}
                        className="h-7 px-2 text-[11px] gap-1"
                      >
                        <Check className="h-3 w-3 text-emerald-600" />
                        Done
                      </Button>
                    </>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDeleteReminder(rem.id)}
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600"
                    title="Delete reminder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          !composerOpen && (
            <div className="text-[11px] text-muted-foreground">
              No reminders attached yet. Click <strong>Add Reminder</strong> to schedule one using record fields.
            </div>
          )
        )
      )}
    </div>
  );
};
