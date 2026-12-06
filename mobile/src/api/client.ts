import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://www.inaiyakanakku.com/api/v1'
).replace(/\/+$/, '');

const TOKEN_KEY = 'inaiya_auth_token';
const COMPANY_KEY = 'inaiya_active_company_id';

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

export async function getStoredToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function setStoredSession(token: string | null, companyId?: string | null): Promise<void> {
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  if (companyId) {
    await AsyncStorage.setItem(COMPANY_KEY, companyId);
  } else if (!token) {
    await AsyncStorage.removeItem(COMPANY_KEY);
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { token?: string | null; companyId?: string | null } = {}
): Promise<T> {
  const token = options.token !== undefined ? options.token : await AsyncStorage.getItem(TOKEN_KEY);
  const companyId = options.companyId !== undefined ? options.companyId : await AsyncStorage.getItem(COMPANY_KEY);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;

  const res = await fetch(`${API_BASE_URL}${path}`, {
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

  return json?.data !== undefined ? json.data : json;
}
