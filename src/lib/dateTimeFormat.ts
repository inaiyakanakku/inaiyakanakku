import { useSyncExternalStore } from 'react';

export type UserDateFormat =
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'YYYY-MM-DD'
  | 'DD-MM-YYYY'
  | 'DD MMM YYYY';

export type UserTimeFormat = '12h' | '24h';

export interface UserDateTimePreferences {
  dateFormat: UserDateFormat;
  timeFormat: UserTimeFormat;
}

export const DEFAULT_USER_DATE_FORMAT: UserDateFormat = 'DD/MM/YYYY';
export const DEFAULT_USER_TIME_FORMAT: UserTimeFormat = '12h';

const STORAGE_DATE_KEY = 'billing_user_date_format';
const STORAGE_TIME_KEY = 'billing_user_time_format';
const CHANGE_EVENT = 'user-datetime-prefs-changed';

export const USER_DATE_FORMAT_OPTIONS: Array<{
  value: UserDateFormat;
  label: string;
  example: string;
}> = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY', example: '25/12/2026' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY', example: '12/25/2026' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD', example: '2026-12-25' },
  { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY', example: '25-12-2026' },
  { value: 'DD MMM YYYY', label: 'DD MMM YYYY', example: '25 Dec 2026' },
];

export const USER_TIME_FORMAT_OPTIONS: Array<{
  value: UserTimeFormat;
  label: string;
  example: string;
}> = [
  { value: '12h', label: '12-Hour (AM/PM)', example: '02:30 PM' },
  { value: '24h', label: '24-Hour', example: '14:30' },
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isValidUserDateFormat(val: unknown): val is UserDateFormat {
  return USER_DATE_FORMAT_OPTIONS.some((o) => o.value === val);
}

export function isValidUserTimeFormat(val: unknown): val is UserTimeFormat {
  return val === '12h' || val === '24h';
}

function readStoredPrefs(): UserDateTimePreferences {
  let dateFormat: UserDateFormat = DEFAULT_USER_DATE_FORMAT;
  let timeFormat: UserTimeFormat = DEFAULT_USER_TIME_FORMAT;
  if (typeof window !== 'undefined') {
    try {
      const df = window.localStorage.getItem(STORAGE_DATE_KEY);
      const tf = window.localStorage.getItem(STORAGE_TIME_KEY);
      if (isValidUserDateFormat(df)) dateFormat = df;
      if (isValidUserTimeFormat(tf)) timeFormat = tf;
    } catch {
      // Ignore storage access restrictions
    }
  }
  return { dateFormat, timeFormat };
}

let cachedSnapshot: UserDateTimePreferences = readStoredPrefs();
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getUserDateFormat(): UserDateFormat {
  return cachedSnapshot.dateFormat;
}

export function getUserTimeFormat(): UserTimeFormat {
  return cachedSnapshot.timeFormat;
}

export function getUserDateTimePreferences(): UserDateTimePreferences {
  return cachedSnapshot;
}

export function setUserDateTimePreferences(next: Partial<UserDateTimePreferences>): void {
  const nextDateFormat = isValidUserDateFormat(next.dateFormat)
    ? next.dateFormat
    : cachedSnapshot.dateFormat;
  const nextTimeFormat = isValidUserTimeFormat(next.timeFormat)
    ? next.timeFormat
    : cachedSnapshot.timeFormat;

  if (
    nextDateFormat === cachedSnapshot.dateFormat &&
    nextTimeFormat === cachedSnapshot.timeFormat
  ) {
    return;
  }

  cachedSnapshot = {
    dateFormat: nextDateFormat,
    timeFormat: nextTimeFormat,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_DATE_KEY, nextDateFormat);
      window.localStorage.setItem(STORAGE_TIME_KEY, nextTimeFormat);
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: cachedSnapshot }));
    } catch {
      // Ignore storage failures
    }
  }
  notifyListeners();
}

export function resetUserDateTimePreferences(): void {
  cachedSnapshot = {
    dateFormat: DEFAULT_USER_DATE_FORMAT,
    timeFormat: DEFAULT_USER_TIME_FORMAT,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_DATE_KEY);
      window.localStorage.removeItem(STORAGE_TIME_KEY);
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: cachedSnapshot }));
    } catch {
      // Ignore
    }
  }
  notifyListeners();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== 'undefined') {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_DATE_KEY || e.key === STORAGE_TIME_KEY) {
        const refreshed = readStoredPrefs();
        if (
          refreshed.dateFormat !== cachedSnapshot.dateFormat ||
          refreshed.timeFormat !== cachedSnapshot.timeFormat
        ) {
          cachedSnapshot = refreshed;
          listener();
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useUserDateTimePreferences(): UserDateTimePreferences {
  return useSyncExternalStore(
    subscribe,
    getUserDateTimePreferences,
    () => cachedSnapshot
  );
}

export function parseAppDateInput(input: string | Date | number | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    // Pure calendar date YYYY-MM-DD: parse in local time to prevent UTC day-shift
    const ymdOnly = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (ymdOnly) {
      return new Date(Number(ymdOnly[1]), Number(ymdOnly[2]) - 1, Number(ymdOnly[3]));
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatAppDate(
  input: string | Date | number | null | undefined,
  dateFormat?: UserDateFormat
): string {
  const d = parseAppDateInput(input);
  if (!d) return '';
  const fmt = dateFormat || getUserDateFormat();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const mmm = SHORT_MONTHS[d.getMonth()] || mm;

  switch (fmt) {
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'DD-MM-YYYY':
      return `${dd}-${mm}-${yyyy}`;
    case 'DD MMM YYYY':
      return `${dd} ${mmm} ${yyyy}`;
    case 'DD/MM/YYYY':
    default:
      return `${dd}/${mm}/${yyyy}`;
  }
}

export function formatAppTime(
  input: string | Date | number | null | undefined,
  options?: { includeSeconds?: boolean; timeFormat?: UserTimeFormat }
): string {
  const d = parseAppDateInput(input);
  if (!d) return '';
  const tf = options?.timeFormat || getUserTimeFormat();
  const includeSeconds = Boolean(options?.includeSeconds);

  if (tf === '24h') {
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    if (includeSeconds) {
      const sec = String(d.getSeconds()).padStart(2, '0');
      return `${hh}:${min}:${sec}`;
    }
    return `${hh}:${min}`;
  }

  const rawHours = d.getHours();
  const period = rawHours >= 12 ? 'PM' : 'AM';
  const h12 = rawHours % 12 || 12;
  const hh = String(h12).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  if (includeSeconds) {
    const sec = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${min}:${sec} ${period}`;
  }
  return `${hh}:${min} ${period}`;
}

export function formatAppDateTime(
  input: string | Date | number | null | undefined,
  options?: { includeSeconds?: boolean; dateFormat?: UserDateFormat; timeFormat?: UserTimeFormat }
): string {
  const d = parseAppDateInput(input);
  if (!d) return '';
  return `${formatAppDate(d, options?.dateFormat)}, ${formatAppTime(d, {
    includeSeconds: options?.includeSeconds,
    timeFormat: options?.timeFormat,
  })}`;
}
