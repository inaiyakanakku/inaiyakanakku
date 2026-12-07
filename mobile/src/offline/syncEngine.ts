import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus } from 'react-native';
import {
  API_BASE_URL,
  apiRequest,
  extractArray,
  isOfflineNetworkError,
  onConnectivityObserved,
} from '../api/client';

export type OfflineEntity = 'customer' | 'product' | 'invoice' | 'payment';
export type OfflineOp = 'CREATE' | 'UPDATE' | 'DELETE' | 'CANCEL';

export interface OfflineQueueItem {
  id: string;
  companyId: string;
  entity: OfflineEntity;
  op: OfflineOp;
  label: string;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body: any;
  tempId?: string;
  optimisticRecord?: any;
  status: 'PENDING' | 'SYNCING' | 'ERROR';
  lastError?: string | null;
  attempts: number;
  createdAt: string;
}

export interface OfflineSyncSnapshot {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  errorCount: number;
  queue: OfflineQueueItem[];
  lastSyncedAt: string | null;
}

const CACHE_PREFIX = 'inaiya_offline_cache_v1';
const QUEUE_PREFIX = 'inaiya_offline_queue_v1';
const IDMAP_PREFIX = 'inaiya_offline_idmap_v1';

let stateOnline = true;
let stateSyncing = false;
let stateLastSyncedAt: string | null = null;
let currentCompanyId: string | null = null;
let currentQueueCache: OfflineQueueItem[] = [];
const syncListeners = new Set<(snap: OfflineSyncSnapshot) => void>();
const syncLocks = new Map<string, Promise<number>>();

function cacheKeyFor(companyId: string, key: string): string {
  return `${CACHE_PREFIX}:${companyId}:${key}`;
}

function queueKeyFor(companyId: string): string {
  return `${QUEUE_PREFIX}:${companyId}`;
}

function idMapKeyFor(companyId: string): string {
  return `${IDMAP_PREFIX}:${companyId}`;
}

export function isTempOfflineId(id?: string | null): boolean {
  return Boolean(id && String(id).startsWith('offline_'));
}

export function generateOfflineTempId(prefix: OfflineEntity): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `offline_${prefix}_${Date.now()}_${rand}`;
}

function buildSnapshot(): OfflineSyncSnapshot {
  const errorCount = currentQueueCache.filter((q) => q.status === 'ERROR').length;
  return {
    isOnline: stateOnline,
    isSyncing: stateSyncing,
    pendingCount: currentQueueCache.length,
    errorCount,
    queue: currentQueueCache,
    lastSyncedAt: stateLastSyncedAt,
  };
}

function emitSyncState() {
  const snap = buildSnapshot();
  syncListeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore UI listener error
    }
  });
}

export function subscribeOfflineSync(listener: (snap: OfflineSyncSnapshot) => void): () => void {
  syncListeners.add(listener);
  listener(buildSnapshot());
  return () => {
    syncListeners.delete(listener);
  };
}

export async function setActiveSyncCompany(companyId: string | null): Promise<void> {
  currentCompanyId = companyId;
  if (!companyId) {
    currentQueueCache = [];
    emitSyncState();
    return;
  }
  currentQueueCache = await readCompanyQueue(companyId);
  emitSyncState();
}

export async function readCachedResource<T = any>(companyId: string, key: string): Promise<T | null> {
  if (!companyId) return null;
  try {
    const raw = await AsyncStorage.getItem(cacheKeyFor(companyId, key));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeCachedResource(companyId: string, key: string, data: any): Promise<void> {
  if (!companyId) return;
  try {
    await AsyncStorage.setItem(cacheKeyFor(companyId, key), JSON.stringify(data));
  } catch {
    // non-fatal storage quota fallback
  }
}

export async function readCompanyQueue(companyId: string): Promise<OfflineQueueItem[]> {
  if (!companyId) return [];
  try {
    const raw = await AsyncStorage.getItem(queueKeyFor(companyId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeCompanyQueue(companyId: string, queue: OfflineQueueItem[]): Promise<void> {
  if (!companyId) return;
  await AsyncStorage.setItem(queueKeyFor(companyId), JSON.stringify(queue));
  if (currentCompanyId === companyId) {
    currentQueueCache = queue;
    emitSyncState();
  }
}

async function readIdMap(companyId: string): Promise<Record<string, string>> {
  if (!companyId) return {};
  try {
    const raw = await AsyncStorage.getItem(idMapKeyFor(companyId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeIdMap(companyId: string, idMap: Record<string, string>): Promise<void> {
  if (!companyId) return;
  await AsyncStorage.setItem(idMapKeyFor(companyId), JSON.stringify(idMap));
}

export function overlayQueuedList(
  entity: OfflineEntity,
  baseItems: any[],
  queue: OfflineQueueItem[]
): any[] {
  let list = [...baseItems];
  const relevant = queue.filter((q) => q.entity === entity);
  if (relevant.length === 0) return list;

  for (const item of relevant) {
    if (item.op === 'CREATE' && item.optimisticRecord) {
      const tempId = item.optimisticRecord.id;
      if (!list.some((r) => String(r.id) === String(tempId))) {
        list = [{ ...item.optimisticRecord, __offlinePending: true, __syncStatus: item.status, __syncError: item.lastError }, ...list];
      }
    } else if (item.op === 'UPDATE' && item.optimisticRecord) {
      const targetId = item.optimisticRecord.id;
      list = list.map((r) =>
        String(r.id) === String(targetId)
          ? { ...r, ...item.optimisticRecord, __offlinePending: true, __syncStatus: item.status }
          : r
      );
    } else if (item.op === 'CANCEL' && item.tempId) {
      list = list.map((r) =>
        String(r.id) === String(item.tempId)
          ? { ...r, status: 'CANCELLED', __offlinePending: true, __syncStatus: item.status }
          : r
      );
    } else if (item.op === 'DELETE' && item.tempId) {
      list = list.filter((r) => String(r.id) !== String(item.tempId));
    }
  }

  return list;
}

export async function cachedFetchList<T = any>(
  companyId: string,
  cacheKey: string,
  apiPath: string,
  entity?: OfflineEntity
): Promise<{ items: T[]; fromCache: boolean; isOffline: boolean }> {
  const queue = await readCompanyQueue(companyId);
  try {
    const raw = await apiRequest(apiPath);
    const items = extractArray<T>(raw);
    await writeCachedResource(companyId, cacheKey, items);
    stateOnline = true;
    emitSyncState();
    const merged = entity ? overlayQueuedList(entity, items, queue) : items;
    if (queue.some((q) => q.status === 'PENDING')) {
      void syncCompanyQueue(companyId);
    }
    return { items: merged, fromCache: false, isOffline: false };
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      stateOnline = false;
      emitSyncState();
    }
    const cached = (await readCachedResource<T[]>(companyId, cacheKey)) || [];
    const merged = entity ? overlayQueuedList(entity, cached, queue) : cached;
    if (cached.length > 0 || (entity && queue.some((q) => q.entity === entity))) {
      return { items: merged, fromCache: true, isOffline: !stateOnline };
    }
    throw err;
  }
}

export async function cachedFetchObject<T = any>(
  companyId: string,
  cacheKey: string,
  apiPath: string
): Promise<{ data: T; fromCache: boolean; isOffline: boolean }> {
  try {
    const data = await apiRequest<T>(apiPath);
    await writeCachedResource(companyId, cacheKey, data);
    stateOnline = true;
    emitSyncState();
    return { data, fromCache: false, isOffline: false };
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      stateOnline = false;
      emitSyncState();
    }
    const cached = await readCachedResource<T>(companyId, cacheKey);
    if (cached !== null) {
      return { data: cached, fromCache: true, isOffline: !stateOnline };
    }
    throw err;
  }
}

export async function mutateWithOfflineQueue<T = any>(params: {
  companyId: string;
  entity: OfflineEntity;
  op: OfflineOp;
  label: string;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: any;
  tempId?: string;
  optimisticRecord?: any;
  cacheKeyToUpdate?: string;
}): Promise<{ syncedNow: boolean; queued: boolean; data: T }> {
  const {
    companyId,
    entity,
    op,
    label,
    path,
    method,
    body,
    tempId,
    optimisticRecord,
    cacheKeyToUpdate,
  } = params;

  const queueItemId = `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const idempotencyKey = `mob_${queueItemId}`;

  const bodyWithIdem =
    body && method === 'POST' ? { ...body, idempotencyKey } : body;

  // Try live network request first (unless target ID is already an unsynced offline temp ID)
  const referencesTempId =
    isTempOfflineId(tempId) ||
    isTempOfflineId(body?.customerId) ||
    (Array.isArray(body?.items) && body.items.some((i: any) => isTempOfflineId(i.productId))) ||
    (Array.isArray(body?.allocations) &&
      body.allocations.some((a: any) => isTempOfflineId(a.invoiceId)));

  if (!referencesTempId) {
    try {
      const liveData = await apiRequest<T>(path, {
        method,
        headers: method === 'POST' ? { 'Idempotency-Key': idempotencyKey } : undefined,
        body: bodyWithIdem !== undefined ? JSON.stringify(bodyWithIdem) : undefined,
      });
      stateOnline = true;
      emitSyncState();

      // Opportunistically update local cache right away
      if (cacheKeyToUpdate) {
        const cached = (await readCachedResource<any[]>(companyId, cacheKeyToUpdate)) || [];
        if (op === 'CREATE' && liveData) {
          await writeCachedResource(companyId, cacheKeyToUpdate, [liveData, ...cached]);
        } else if (op === 'UPDATE' && liveData && (liveData as any).id) {
          await writeCachedResource(
            companyId,
            cacheKeyToUpdate,
            cached.map((r) => (String(r.id) === String((liveData as any).id) ? liveData : r))
          );
        } else if (op === 'DELETE' && tempId) {
          await writeCachedResource(
            companyId,
            cacheKeyToUpdate,
            cached.filter((r) => String(r.id) !== String(tempId))
          );
        }
      }

      const existingQ = await readCompanyQueue(companyId);
      if (existingQ.some((q) => q.status === 'PENDING')) {
        void syncCompanyQueue(companyId);
      }

      return { syncedNow: true, queued: false, data: liveData };
    } catch (err) {
      if (!isOfflineNetworkError(err)) {
        throw err;
      }
      stateOnline = false;
    }
  }

  // Enqueue locally for sync when back online
  const queue = await readCompanyQueue(companyId);
  const newItem: OfflineQueueItem = {
    id: queueItemId,
    companyId,
    entity,
    op,
    label,
    path,
    method,
    body: bodyWithIdem,
    tempId,
    optimisticRecord: optimisticRecord
      ? { ...optimisticRecord, __offlinePending: true, __syncStatus: 'PENDING' }
      : undefined,
    status: 'PENDING',
    lastError: null,
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  await writeCompanyQueue(companyId, [...queue, newItem]);

  if (optimisticRecord?.id && entity === 'invoice') {
    await writeCachedResource(
      companyId,
      `invoice_detail_${optimisticRecord.id}`,
      optimisticRecord
    );
  }

  return {
    syncedNow: false,
    queued: true,
    data: (newItem.optimisticRecord || { id: tempId }) as T,
  };
}

function resolvePayloadReferences(
  item: OfflineQueueItem,
  idMap: Record<string, string>
): { path: string; body: any; missingDep: string | null } {
  let resolvedPath = item.path;
  if (item.tempId && idMap[item.tempId]) {
    resolvedPath = resolvedPath.replace(item.tempId, idMap[item.tempId]);
  }
  const pathTempMatch = resolvedPath.match(/offline_[a-z]+_[a-z0-9_]+/i);
  if (pathTempMatch && !idMap[pathTempMatch[0]]) {
    return { path: resolvedPath, body: item.body, missingDep: pathTempMatch[0] };
  }
  if (pathTempMatch && idMap[pathTempMatch[0]]) {
    resolvedPath = resolvedPath.replace(pathTempMatch[0], idMap[pathTempMatch[0]]);
  }

  if (!item.body || typeof item.body !== 'object') {
    return { path: resolvedPath, body: item.body, missingDep: null };
  }

  const nextBody: any = { ...item.body };
  if (isTempOfflineId(nextBody.customerId)) {
    const mapped = idMap[nextBody.customerId];
    if (!mapped) return { path: resolvedPath, body: nextBody, missingDep: nextBody.customerId };
    nextBody.customerId = mapped;
  }

  if (Array.isArray(nextBody.items)) {
    nextBody.items = nextBody.items.map((line: any) => {
      if (isTempOfflineId(line.productId)) {
        const mapped = idMap[line.productId];
        return mapped ? { ...line, productId: mapped } : { ...line };
      }
      return line;
    });
    const unresolvedProd = nextBody.items.find((l: any) => isTempOfflineId(l.productId));
    if (unresolvedProd) {
      return { path: resolvedPath, body: nextBody, missingDep: unresolvedProd.productId };
    }
  }

  if (Array.isArray(nextBody.allocations)) {
    nextBody.allocations = nextBody.allocations.map((alloc: any) => {
      if (isTempOfflineId(alloc.invoiceId)) {
        const mapped = idMap[alloc.invoiceId];
        return mapped ? { ...alloc, invoiceId: mapped } : alloc;
      }
      return alloc;
    });
    const unresolvedInv = nextBody.allocations.find((a: any) => isTempOfflineId(a.invoiceId));
    if (unresolvedInv) {
      return { path: resolvedPath, body: nextBody, missingDep: unresolvedInv.invoiceId };
    }
  }

  return { path: resolvedPath, body: nextBody, missingDep: null };
}

export async function syncCompanyQueue(
  companyId: string,
  includeErrorItems = false
): Promise<number> {
  if (!companyId) return 0;
  const existingLock = syncLocks.get(companyId);
  if (existingLock) return existingLock;

  const runner = (async () => {
    let queue = await readCompanyQueue(companyId);
    if (queue.length === 0) return 0;

    if (includeErrorItems) {
      queue = queue.map((q) => (q.status === 'ERROR' ? { ...q, status: 'PENDING', lastError: null } : q));
      await writeCompanyQueue(companyId, queue);
    }

    const hasPending = queue.some((q) => q.status === 'PENDING');
    if (!hasPending) return 0;

    stateSyncing = true;
    emitSyncState();

    let idMap = await readIdMap(companyId);
    let syncedCount = 0;

    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        if (item.status !== 'PENDING') continue;

        const { path, body, missingDep } = resolvePayloadReferences(item, idMap);
        if (missingDep) {
          queue[i] = {
            ...item,
            status: 'ERROR',
            lastError: `Waiting for parent offline record (${missingDep}) to sync first.`,
          };
          await writeCompanyQueue(companyId, [...queue]);
          continue;
        }

        try {
          const res = await apiRequest<any>(path, {
            method: item.method,
            headers: item.method === 'POST' ? { 'Idempotency-Key': `mob_${item.id}` } : undefined,
            body: body !== undefined ? JSON.stringify(body) : undefined,
          });

          if (item.op === 'CREATE' && item.tempId && res?.id) {
            idMap = { ...idMap, [item.tempId]: String(res.id) };
            await writeIdMap(companyId, idMap);
          }

          queue = queue.filter((q) => q.id !== item.id);
          await writeCompanyQueue(companyId, [...queue]);
          i -= 1;
          syncedCount += 1;
          stateOnline = true;
          stateLastSyncedAt = new Date().toISOString();
        } catch (err: any) {
          if (isOfflineNetworkError(err) || (err?.status >= 500 && err?.status < 600)) {
            stateOnline = false;
            queue[i] = {
              ...item,
              attempts: item.attempts + 1,
              lastError: err?.message || 'Waiting for internet connection',
            };
            await writeCompanyQueue(companyId, [...queue]);
            break;
          }

          // 4xx validation/business error — quarantine item so remaining queue items continue syncing
          queue[i] = {
            ...item,
            status: 'ERROR',
            attempts: item.attempts + 1,
            lastError: err?.message || `Sync rejected (HTTP ${err?.status || 400})`,
          };
          await writeCompanyQueue(companyId, [...queue]);
        }
      }
    } finally {
      stateSyncing = false;
      emitSyncState();
    }

    return syncedCount;
  })();

  syncLocks.set(companyId, runner);
  try {
    return await runner;
  } finally {
    syncLocks.delete(companyId);
  }
}

export async function discardQueueItem(companyId: string, itemId: string): Promise<void> {
  const queue = await readCompanyQueue(companyId);
  await writeCompanyQueue(
    companyId,
    queue.filter((q) => q.id !== itemId)
  );
}

export async function probeOnlineAndSync(companyId: string | null): Promise<boolean> {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const res = await fetch(`${API_BASE_URL}/health`, {
      method: 'GET',
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    const ok = res.ok || res.status < 500;
    stateOnline = ok;
    emitSyncState();
    if (ok && companyId) {
      const count = await syncCompanyQueue(companyId);
      if (count > 0) {
        emitSyncState();
      }
    }
    return ok;
  } catch {
    stateOnline = false;
    emitSyncState();
    return false;
  }
}

export function startOfflineSyncMonitor(
  getCompanyId: () => string | null,
  onSynced?: (count: number) => void
): () => void {
  const unsubConn = onConnectivityObserved((online) => {
    const prev = stateOnline;
    stateOnline = online;
    if (prev !== online) emitSyncState();
    if (online && currentQueueCache.some((q) => q.status === 'PENDING')) {
      const cid = getCompanyId();
      if (cid) {
        void syncCompanyQueue(cid).then((n) => {
          if (n > 0) onSynced?.(n);
        });
      }
    }
  });

  const handleAppState = (next: AppStateStatus) => {
    if (next === 'active') {
      const cid = getCompanyId();
      if (cid && (currentQueueCache.length > 0 || !stateOnline)) {
        void probeOnlineAndSync(cid).then((ok) => {
          if (ok && currentQueueCache.length === 0) onSynced?.(1);
        });
      }
    }
  };

  const appStateSub = AppState.addEventListener('change', handleAppState);

  const timer = setInterval(() => {
    const cid = getCompanyId();
    if (cid && (!stateOnline || currentQueueCache.some((q) => q.status === 'PENDING'))) {
      void probeOnlineAndSync(cid).then((ok) => {
        if (ok && currentQueueCache.length === 0) onSynced?.(1);
      });
    }
  }, 20000);

  return () => {
    unsubConn();
    appStateSub.remove();
    clearInterval(timer);
  };
}
