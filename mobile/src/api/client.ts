import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://www.inaiyakanakku.com/api/v1'
).replace(/\/+$/, '');

const TOKEN_KEY = 'inaiya_auth_token';
const COMPANY_KEY = 'inaiya_active_company_id';
const CACHED_SESSION_KEY = 'inaiya_cached_session_v1';

export interface MobileUser {
  id: string;
  email: string;
  displayName: string;
  imageUrl?: string | null;
  status: string;
}

export interface MobileCompany {
  id: string;
  legalName: string;
  displayName: string;
  countryCode: string;
  baseCurrency: string;
  role?: string;
}

export interface CachedSessionSnapshot {
  user: MobileUser;
  activeCompany: MobileCompany;
  companies: MobileCompany[];
  updatedAt: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  upgradeRequired?: boolean;
  isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    code?: string,
    upgradeRequired?: boolean,
    isNetworkError = false
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.upgradeRequired = upgradeRequired;
    this.isNetworkError = isNetworkError;
  }
}

export function isOfflineNetworkError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as any;
  if (anyErr.isNetworkError === true || anyErr.status === 0) return true;
  if (anyErr.name === 'AbortError' || anyErr.name === 'TypeError') return true;
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('network error') ||
    msg.includes('timed out') ||
    msg.includes('internet') ||
    msg.includes('offline')
  );
}

export function extractArray<T = any>(data: any): T[] {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.rows)) return data.rows;
  return [];
}

export async function getStoredToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function getStoredCompanyId(): Promise<string | null> {
  return AsyncStorage.getItem(COMPANY_KEY);
}

export async function setStoredSession(token: string | null, companyId?: string | null): Promise<void> {
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
    await AsyncStorage.removeItem(CACHED_SESSION_KEY);
  }
  if (companyId) {
    await AsyncStorage.setItem(COMPANY_KEY, companyId);
  } else if (!token) {
    await AsyncStorage.removeItem(COMPANY_KEY);
  }
}

export async function setCachedSessionSnapshot(snapshot: CachedSessionSnapshot | null): Promise<void> {
  if (!snapshot) {
    await AsyncStorage.removeItem(CACHED_SESSION_KEY);
    return;
  }
  await AsyncStorage.setItem(CACHED_SESSION_KEY, JSON.stringify(snapshot));
}

export async function getCachedSessionSnapshot(): Promise<CachedSessionSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHED_SESSION_KEY);
    return raw ? (JSON.parse(raw) as CachedSessionSnapshot) : null;
  } catch {
    return null;
  }
}

type ConnectivityListener = (online: boolean) => void;
const connectivityListeners = new Set<ConnectivityListener>();

export function onConnectivityObserved(listener: ConnectivityListener): () => void {
  connectivityListeners.add(listener);
  return () => {
    connectivityListeners.delete(listener);
  };
}

function emitConnectivityObserved(online: boolean) {
  connectivityListeners.forEach((fn) => {
    try {
      fn(online);
    } catch {
      // ignore listener error
    }
  });
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { token?: string | null; companyId?: string | null; timeoutMs?: number } = {}
): Promise<T> {
  const token = options.token !== undefined ? options.token : await AsyncStorage.getItem(TOKEN_KEY);
  const companyId = options.companyId !== undefined ? options.companyId : await AsyncStorage.getItem(COMPANY_KEY);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options.timeoutMs ?? 12000;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // ignore
        }
      }, timeoutMs)
    : null;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: options.signal || controller?.signal,
    });
  } catch (err: any) {
    if (timer) clearTimeout(timer);
    emitConnectivityObserved(false);
    throw new ApiError(
      err?.name === 'AbortError'
        ? 'Connection timed out. Working in offline mode.'
        : 'Unable to reach server. Check your internet connection.',
      0,
      'NETWORK_ERROR',
      false,
      true
    );
  } finally {
    if (timer) clearTimeout(timer);
  }

  emitConnectivityObserved(true);

  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = {};
  }

  if (!res.ok) {
    const errObj = json?.error || {};
    throw new ApiError(
      errObj.message || json?.message || `Request failed (${res.status})`,
      res.status,
      errObj.code,
      Boolean(errObj.upgradeRequired),
      false
    );
  }

  return (json?.data !== undefined ? json.data : json) as T;
}
