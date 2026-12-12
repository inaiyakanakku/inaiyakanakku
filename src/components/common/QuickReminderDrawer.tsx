import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellPlus, CalendarClock, Repeat, Sparkles } from 'lucide-react';
import { Drawer, DrawerContent, DrawerFooter } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import {
  RECURRENCE_OPTIONS,
  notifyNotificationsUpdated,
  type OpenQuickReminderOptions,
  type QuickReminderTarget,
  type RecurrenceRule,
} from '@/lib/quickReminder';
import {
  SOURCE_TYPE_OPTIONS,
  type RecordFieldChip,
  type ReminderSourceType,
} from '@/components/common/RecordRemindersPanel';
import { cn } from '@/lib/utils';

interface QuickReminderDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  companyId: string;
  initialContext?: OpenQuickReminderOptions | null;
  onCreated?: (count: number) => void;
}

function getLocalIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getLocalHm(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const QuickReminderDrawer: React.FC<QuickReminderDrawerProps> = ({
  open,
  onOpenChange,
  token,
  companyId,
  initialContext,
  onCreated,
}) => {
  const [sourceType, setSourceType] = useState<ReminderSourceType>('GENERAL');
  const [sourceId, setSourceId] = useState('');
  const [moduleId, setModuleId] = useState<string | null>(null);
  const [recordLabel, setRecordLabel] = useState('');
  const [batchTargets, setBatchTargets] = useState<QuickReminderTarget[]>([]);

  const [title, setTitle] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('');
  const [schedulePreset, setSchedulePreset] = useState<'NOW' | '15M' | '1H' | 'TOMORROW' | 'CUSTOM'>('TOMORROW');
  const [customDate, setCustomDate] = useState(() => getLocalIsoDate(new Date()));
  const [customTime, setCustomTime] = useState(() => getLocalHm(new Date()));
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('NONE');
  const [notifyEmail, setNotifyEmail] = useState(false);
  const [notifyEmailTo, setNotifyEmailTo] = useState('');

  const [fields, setFields] = useState<RecordFieldChip[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Company-Id': companyId,
    }),
    [token, companyId]
  );

  // Reset form cleanly whenever drawer opens with a new target context
  useEffect(() => {
    if (!open) return;
    const targets =
      Array.isArray(initialContext?.targets) && initialContext!.targets.length > 0
        ? initialContext!.targets
        : [];
    setBatchTargets(targets);

    const first = targets[0];
    const resolvedType = (first?.sourceType || initialContext?.sourceType || 'GENERAL') as ReminderSourceType;
    const resolvedId = first?.sourceId || initialContext?.sourceId || '';
    const resolvedModuleId = first?.moduleId || initialContext?.moduleId || null;
    const resolvedLabel = first?.recordLabel || initialContext?.recordLabel || '';

    setSourceType(resolvedType);
    setSourceId(resolvedId || '');
    setModuleId(resolvedModuleId);
    setRecordLabel(resolvedLabel);
    setTitle(
      initialContext?.title ||
        (targets.length > 1
          ? `Follow up (${targets.length} ${resolvedType.toLowerCase()}s)`
          : resolvedLabel
          ? `Follow up: ${resolvedLabel}`
          : '')
    );
    setMessageTemplate('');
    setSchedulePreset('TOMORROW');
    const now = new Date();
    setCustomDate(getLocalIsoDate(now));
    setCustomTime(getLocalHm(now));
    setRecurrenceRule('NONE');
    setNotifyEmail(false);
    setNotifyEmailTo('');
    setErrorMsg(null);
  }, [open, initialContext]);

  // Fetch merge-field tags when attached to a single record
  useEffect(() => {
    if (!open || !token || !companyId || sourceType === 'GENERAL') {
      setFields([]);
      setFieldValues({});
      return;
    }
    let cancelled = false;
    const qs = new URLSearchParams({ sourceType });
    if (sourceId && batchTargets.length <= 1) qs.set('sourceId', sourceId);
    if (moduleId) qs.set('moduleId', moduleId);

    fetch(`/api/v1/notifications/record-fields?${qs.toString()}`, { headers })
      .then((r) => r.json())
      .then((json) => {
        if (cancelled || !json?.data) return;
        setFields(Array.isArray(json.data.fields) ? json.data.fields : []);
        setFieldValues(json.data.values || {});
        if (json.data.recordLabel && batchTargets.length <= 1) {
          setRecordLabel((prev) => prev || json.data.recordLabel);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [open, token, companyId, sourceType, sourceId, moduleId, batchTargets.length, headers]);

  const insertFieldToken = (key: string) => {
    const tokenText = `{{${key}}}`;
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
    if (schedulePreset === '15M') return new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    if (schedulePreset === '1H') return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    if (schedulePreset === 'TOMORROW') {
      const t = new Date(now);
      t.setDate(t.getDate() + 1);
      t.setHours(9, 0, 0, 0);
      return t.toISOString();
    }
    const [hh = '09', min = '00'] = (customTime || '09:00').split(':');
    const [yy, mm, dd] = (customDate || getLocalIsoDate(now)).split('-').map(Number);
    if (!yy || !mm || !dd) return now.toISOString();
    return new Date(yy, mm - 1, dd, Number(hh), Number(min), 0, 0).toISOString();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageTemplate.trim()) {
      setErrorMsg('Please enter a reminder note.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, any> = {
        title: title.trim() || (recordLabel ? `Follow up: ${recordLabel}` : 'General Reminder'),
        messageTemplate: messageTemplate.trim(),
        remindAt: resolveRemindAtIso(),
        recurrenceRule,
        notifyEmail,
        notifyEmailTo: notifyEmailTo.trim() || null,
      };

      if (batchTargets.length > 0) {
        payload.targets = batchTargets.map((t) => ({
          sourceType: t.sourceType,
          sourceId: t.sourceId || null,
          moduleId: t.moduleId || null,
          recordLabel: t.recordLabel || null,
        }));
      } else {
        payload.sourceType = sourceType;
        payload.sourceId = sourceId || null;
        payload.moduleId = moduleId || null;
        payload.recordLabel = recordLabel || null;
        payload.recordFields = fieldValues;
      }

      const res = await fetch('/api/v1/notifications/reminders', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Could not save reminder.');

      notifyNotificationsUpdated();
      onCreated?.(Number(json.createdCount || 1));
      onOpenChange(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save reminder.');
    } finally {
      setSaving(false);
    }
  };

  const isMultiSelect = batchTargets.length > 1;
  const drawerTitle = isMultiSelect
    ? `Add Reminder (${batchTargets.length} selected)`
    : recordLabel
    ? `Add Reminder · ${recordLabel}`
    : sourceType === 'GENERAL'
    ? 'Add General Reminder'
    : `Add ${SOURCE_TYPE_OPTIONS.find((s) => s.value === sourceType)?.label || ''} Reminder`;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="right"
        title={
          <span className="flex items-center gap-2">
            <BellPlus className="h-4 w-4 text-primary" />
            <span>{drawerTitle}</span>
          </span>
        }
        description={
          isMultiSelect
            ? `Creates a reminder for each of the ${batchTargets.length} selected records.`
            : sourceType === 'GENERAL'
            ? 'Schedule a one-time or recurring reminder right from your workspace.'
            : 'Attach a timed or recurring reminder to this record.'
        }
      >
        <form id="quick-reminder-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="text-[11px] font-semibold text-foreground block mb-1">
              Reminder Title
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                sourceType === 'GENERAL'
                  ? 'e.g. Monthly GST filing check or Bank reconciliation'
                  : 'Follow-up title'
              }
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-foreground block mb-1.5">
              When to Remind
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'NOW', label: 'Now' },
                  { id: '15M', label: '+15m' },
                  { id: '1H', label: '+1 Hr' },
                  { id: 'TOMORROW', label: 'Tomorrow 9AM' },
                  { id: 'CUSTOM', label: 'Pick Date & Time' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSchedulePreset(preset.id)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer',
                    schedulePreset === preset.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {schedulePreset === 'CUSTOM' && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                <DatePicker
                  value={customDate}
                  onChange={(iso) => setCustomDate(iso)}
                  aria-label="Reminder date"
                />
                <Input
                  type="time"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            )}
          </div>

          <div>
            <label className="text-[11px] font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
              <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
              Repeat
            </label>
            <select
              value={recurrenceRule}
              onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
              className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
            >
              {RECURRENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {fields.length > 0 && !isMultiSelect && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-primary" />
                Insert record fields:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {fields.slice(0, 8).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => insertFieldToken(f.key)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-background hover:border-primary text-[11px] text-foreground cursor-pointer"
                  >
                    <span className="text-primary font-bold">+</span>
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-semibold text-foreground block mb-1">
              Reminder Note
            </label>
            <textarea
              ref={textareaRef}
              rows={3}
              required
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              placeholder={
                sourceType === 'GENERAL'
                  ? 'Write what you want to be reminded about...'
                  : 'Example: Follow up regarding {{invoice_number}}...'
              }
              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
            />
          </div>

          <details className="rounded-xl border border-border/70 bg-muted/20 p-3">
            <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground">
              Optional: Also notify via email when due
            </summary>
            <div className="pt-2.5 space-y-2">
              <label className="inline-flex items-center gap-2 text-[11px] text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.checked)}
                  className="rounded border-border"
                />
                Send background email alert
              </label>
              {notifyEmail && (
                <Input
                  type="email"
                  value={notifyEmailTo}
                  onChange={(e) => setNotifyEmailTo(e.target.value)}
                  placeholder="Optional email (defaults to your account email)"
                  className="h-8 text-xs font-mono"
                />
              )}
            </div>
          </details>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          )}
        </form>

        <DrawerFooter className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="quick-reminder-form"
            variant="save"
            size="sm"
            disabled={saving}
            className="gap-1.5"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : isMultiSelect ? `Save (${batchTargets.length})` : 'Save Reminder'}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
};
