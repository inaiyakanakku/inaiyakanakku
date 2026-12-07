export type ApiEnv = 'production' | 'localhost';

export interface ExtensionUser {
  id: string;
  email: string;
  displayName: string;
  imageUrl?: string | null;
  status?: string;
}

export interface ExtensionCompany {
  id: string;
  legalName: string;
  displayName: string;
  countryCode?: string;
  baseCurrency: string;
  role?: string;
}

export interface PendingContextAction {
  action: 'quick-bill' | 'lookup';
  text: string;
  createdAt: number;
}

export const STORAGE_KEYS = {
  TOKEN: 'inaiya_token',
  COMPANY_ID: 'inaiya_company_id',
  USER: 'inaiya_user',
  COMPANIES: 'inaiya_companies',
  API_ENV: 'inaiya_api_env',
  THEME_PRESET: 'inaiya_theme_preset',
  DISPLAY_MODE: 'inaiya_display_mode',
  PENDING_CONTEXT: 'inaiya_pending_context',
} as const;

export function getApiBaseUrl(env: ApiEnv): string {
  return env === 'localhost'
    ? 'http://localhost:3000/api/v1'
    : 'https://www.inaiyakanakku.com/api/v1';
}

export function getWebBaseUrl(env: ApiEnv): string {
  return env === 'localhost'
    ? 'http://localhost:5173'
    : 'https://www.inaiyakanakku.com';
}

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export async function storageGet<T = unknown>(keys: string[]): Promise<Record<string, T>> {
  if (hasChromeStorage()) {
    return (await chrome.storage.local.get(keys)) as Record<string, T>;
  }
  const result: Record<string, T> = {};
  for (const key of keys) {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      try {
        result[key] = JSON.parse(raw) as T;
      } catch {
        result[key] = raw as unknown as T;
      }
    }
  }
  return result;
}

export async function storageSet(values: Record<string, unknown>): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set(values);
    return;
  }
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined || v === null) {
      window.localStorage.removeItem(k);
    } else {
      window.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }
}

export async function storageRemove(keys: string[]): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.remove(keys);
    return;
  }
  for (const k of keys) {
    window.localStorage.removeItem(k);
  }
}
