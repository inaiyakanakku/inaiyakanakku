import {
  ApiEnv,
  ExtensionCompany,
  ExtensionUser,
  STORAGE_KEYS,
  getApiBaseUrl,
  storageGet,
  storageRemove,
  storageSet,
} from './storage';

export class ApiError extends Error {
  status: number;
  code?: string;
  upgradeRequired?: boolean;

  constructor(message: string, status: number, code?: string, upgradeRequired?: boolean) {
    super(message);
    this.status = status;
    this.code = code;
    this.upgradeRequired = upgradeRequired;
  }
}

export function extractArray<T = any>(data: any): T[] {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.rows)) return data.rows;
  return [];
}

export interface RequestOptions extends RequestInit {
  token?: string | null;
  companyId?: string | null;
  apiEnv?: ApiEnv;
}

export async function apiRequest<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const stored = await storageGet<string>([
    STORAGE_KEYS.TOKEN,
    STORAGE_KEYS.COMPANY_ID,
    STORAGE_KEYS.API_ENV,
  ]);

  const token =
    options.token !== undefined ? options.token : stored[STORAGE_KEYS.TOKEN] || null;
  const companyId =
    options.companyId !== undefined ? options.companyId : stored[STORAGE_KEYS.COMPANY_ID] || null;
  const apiEnv: ApiEnv =
    options.apiEnv ||
    (stored[STORAGE_KEYS.API_ENV] === 'localhost' ? 'localhost' : 'production');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;

  const res = await fetch(`${getApiBaseUrl(apiEnv)}${path}`, {
    ...options,
    headers,
  });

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
      Boolean(errObj.upgradeRequired)
    );
  }

  return (json?.data !== undefined ? json.data : json) as T;
}

export async function apiFetchText(path: string, options: RequestOptions = {}): Promise<string> {
  const stored = await storageGet<string>([
    STORAGE_KEYS.TOKEN,
    STORAGE_KEYS.COMPANY_ID,
    STORAGE_KEYS.API_ENV,
  ]);
  const token =
    options.token !== undefined ? options.token : stored[STORAGE_KEYS.TOKEN] || null;
  const companyId =
    options.companyId !== undefined ? options.companyId : stored[STORAGE_KEYS.COMPANY_ID] || null;
  const apiEnv: ApiEnv =
    options.apiEnv ||
    (stored[STORAGE_KEYS.API_ENV] === 'localhost' ? 'localhost' : 'production');

  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;

  const res = await fetch(`${getApiBaseUrl(apiEnv)}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    throw new ApiError(`Failed to load document preview (${res.status})`, res.status);
  }
  return res.text();
}

export interface AuthSessionPayload {
  token: string;
  user: ExtensionUser;
  activeCompany: ExtensionCompany;
  companies: ExtensionCompany[];
}

export async function saveAuthSession(payload: AuthSessionPayload): Promise<void> {
  await storageSet({
    [STORAGE_KEYS.TOKEN]: payload.token,
    [STORAGE_KEYS.USER]: payload.user,
    [STORAGE_KEYS.COMPANY_ID]: payload.activeCompany?.id || '',
    [STORAGE_KEYS.COMPANIES]: payload.companies || [],
  });
  chrome.runtime?.sendMessage?.({ type: 'REFRESH_BADGE' }).catch(() => {});
}

export async function clearAuthSession(): Promise<void> {
  await storageRemove([
    STORAGE_KEYS.TOKEN,
    STORAGE_KEYS.COMPANY_ID,
    STORAGE_KEYS.USER,
    STORAGE_KEYS.COMPANIES,
  ]);
  chrome.runtime?.sendMessage?.({ type: 'REFRESH_BADGE' }).catch(() => {});
}

export async function googleSignInWithChromeIdentity(apiEnv: ApiEnv): Promise<AuthSessionPayload> {
  if (!chrome.identity?.launchWebAuthFlow || !chrome.identity?.getRedirectURL) {
    throw new Error('Chrome Identity API is not available in this context.');
  }

  const redirectUri = chrome.identity.getRedirectURL('auth');
  const authUrl = `${getApiBaseUrl(apiEnv)}/auth/google/login?redirect_after=${encodeURIComponent(redirectUri)}`;

  const finalUrl = await chrome.identity.launchWebAuthFlow({
    url: authUrl,
    interactive: true,
  });

  if (!finalUrl) {
    throw new Error('Google Sign-In was cancelled.');
  }

  const queryPart = finalUrl.split('?')[1] || '';
  const params = new URLSearchParams(queryPart);
  const ssoError = params.get('sso_error');
  const ssoCode = params.get('sso_code');

  if (ssoError) {
    throw new Error(`Google Sign-In failed (${ssoError}).`);
  }
  if (!ssoCode) {
    throw new Error('Google Sign-In did not return a one-time exchange code.');
  }

  const session = await apiRequest<AuthSessionPayload>('/auth/oidc/exchange', {
    method: 'POST',
    body: JSON.stringify({ code: ssoCode }),
    token: null,
    companyId: null,
    apiEnv,
  });

  await saveAuthSession(session);
  return session;
}
