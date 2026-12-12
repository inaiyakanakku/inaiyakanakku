import type { ReminderSourceType } from '@/components/common/RecordRemindersPanel';

export type RecurrenceRule = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export const RECURRENCE_OPTIONS: Array<{ value: RecurrenceRule; label: string; shortLabel: string }> = [
  { value: 'NONE', label: 'Does not repeat', shortLabel: 'Once' },
  { value: 'DAILY', label: 'Daily', shortLabel: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly', shortLabel: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly', shortLabel: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly', shortLabel: 'Yearly' },
];

export function formatRecurrenceLabel(rule?: string | null): string | null {
  const clean = String(rule || 'NONE').toUpperCase();
  const found = RECURRENCE_OPTIONS.find((o) => o.value === clean);
  if (!found || found.value === 'NONE') return null;
  return found.shortLabel;
}

export interface QuickReminderTarget {
  sourceType: ReminderSourceType;
  sourceId?: string | null;
  moduleId?: string | null;
  recordLabel?: string;
}

export interface OpenQuickReminderOptions {
  title?: string;
  sourceType?: ReminderSourceType;
  sourceId?: string | null;
  moduleId?: string | null;
  recordLabel?: string;
  targets?: QuickReminderTarget[];
}

export const OPEN_QUICK_REMINDER_EVENT = 'app:open-quick-reminder';
export const NOTIFICATIONS_UPDATED_EVENT = 'app:notifications-updated';

export function openQuickReminder(options: OpenQuickReminderOptions = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenQuickReminderOptions>(OPEN_QUICK_REMINDER_EVENT, { detail: options }));
}

export function notifyNotificationsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
}
