import crypto from 'crypto';
import net from 'net';
import tls from 'tls';

/**
 * Consistent Hash Ring with virtual nodes so resizing Redis/cache shards
 * only remaps ~K/N keys rather than invalidating the entire keyspace.
 */
export class ConsistentHashRing {
  constructor(nodes = [], virtualNodes = 100) {
    this.virtualNodes = virtualNodes;
    this.ring = [];
    this.nodes = new Set();
    for (const node of nodes) {
      this.addNode(node);
    }
  }

  _hash(input) {
    const digest = crypto.createHash('sha256').update(String(input)).digest();
    return digest.readUInt32BE(0);
  }

  addNode(node) {
    if (!node || this.nodes.has(node)) return;
    this.nodes.add(node);
    for (let i = 0; i < this.virtualNodes; i++) {
      this.ring.push({ hash: this._hash(`${node}#${i}`), node });
    }
    this.ring.sort((a, b) => a.hash - b.hash);
  }

  removeNode(node) {
    if (!this.nodes.has(node)) return;
    this.nodes.delete(node);
    this.ring = this.ring.filter((entry) => entry.node !== node);
  }

  getNode(key) {
    if (this.ring.length === 0) return null;
    const target = this._hash(key);
    let lo = 0;
    let hi = this.ring.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.ring[mid].hash >= target) {
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }
    return this.ring[lo < this.ring.length ? lo : 0].node;
  }
}

/**
 * Minimal RESP2 Redis TCP/TLS client (single-command request/response over persistent or pooled socket).
 * Fails fast without blocking event loop so cache misses transparently fall back to PostgreSQL.
 */
class LightweightRedisClient {
  constructor(redisUrl, timeoutMs = 1500) {
    const parsed = new URL(redisUrl);
    this.host = parsed.hostname || '127.0.0.1';
    this.port = Number(parsed.port) || (parsed.protocol === 'rediss:' ? 6380 : 6379);
    this.isTls = parsed.protocol === 'rediss:';
    this.password = parsed.password ? decodeURIComponent(parsed.password) : null;
    this.username = parsed.username ? decodeURIComponent(parsed.username) : null;
    this.dbIndex = parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0;
    this.timeoutMs = timeoutMs;
  }

  _encodeCommand(args) {
    let out = `*${args.length}\r\n`;
    for (const arg of args) {
      const str = String(arg);
      out += `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
    }
    return out;
  }

  _parseReply(buf) {
    const text = buf.toString('utf8');
    if (text.startsWith('+')) {
      return text.slice(1).split('\r\n')[0];
    }
    if (text.startsWith('-')) {
      throw new Error(text.slice(1).split('\r\n')[0]);
    }
    if (text.startsWith(':')) {
      return Number(text.slice(1).split('\r\n')[0]);
    }
    if (text.startsWith('$-1')) {
      return null;
    }
    if (text.startsWith('$')) {
      const firstCrlf = text.indexOf('\r\n');
      if (firstCrlf === -1) return null;
      const len = Number(text.slice(1, firstCrlf));
      if (len < 0) return null;
      const startByte = Buffer.byteLength(text.slice(0, firstCrlf + 2));
      return buf.subarray(startByte, startByte + len).toString('utf8');
    }
    if (text.startsWith('*')) {
      const lines = text.split('\r\n');
      const count = Number(lines[0].slice(1));
      const items = [];
      let i = 1;
      while (items.length < count && i < lines.length) {
        if (lines[i].startsWith('$')) {
          const len = Number(lines[i].slice(1));
          items.push(len < 0 ? null : lines[i + 1] ?? '');
          i += 2;
        } else {
          i += 1;
        }
      }
      return items;
    }
    return null;
  }

  async command(args) {
    return new Promise((resolve, reject) => {
      const socket = this.isTls
        ? tls.connect({ host: this.host, port: this.port, servername: this.host })
        : net.createConnection({ host: this.host, port: this.port });

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          socket.destroy();
          reject(new Error('Redis command timeout'));
        }
      }, this.timeoutMs);

      const chunks = [];
      let authPending = Boolean(this.password || this.dbIndex > 0);
      let expectedReplies = 1 + (this.password ? 1 : 0) + (this.dbIndex > 0 ? 1 : 0);

      socket.once('error', (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      });

      socket.on('connect', () => {
        let payload = '';
        if (this.password) {
          payload += this.username
            ? this._encodeCommand(['AUTH', this.username, this.password])
            : this._encodeCommand(['AUTH', this.password]);
        }
        if (this.dbIndex > 0) {
          payload += this._encodeCommand(['SELECT', String(this.dbIndex)]);
        }
        payload += this._encodeCommand(args);
        socket.write(payload);
      });

      socket.on('data', (chunk) => {
        chunks.push(chunk);
        const full = Buffer.concat(chunks);
        const raw = full.toString('utf8');
        const replyCount = (raw.match(/^[+\-:*$]/gm) || []).length;
        if (!authPending || replyCount >= expectedReplies) {
          // If last reply is a bulk string, ensure complete payload arrived
          const parts = raw.split('\r\n');
          if (raw.endsWith('\r\n') || parts.length > expectedReplies) {
            clearTimeout(timer);
            if (!settled) {
              settled = true;
              socket.end();
              try {
                // Parse the final command response
                let targetBuf = full;
                if (expectedReplies > 1) {
                  let offset = 0;
                  for (let r = 0; r < expectedReplies - 1; r++) {
                    const idx = targetBuf.indexOf('\r\n', offset);
                    if (idx === -1) break;
                    offset = idx + 2;
                  }
                  targetBuf = targetBuf.subarray(offset);
                }
                resolve(this._parseReply(targetBuf));
              } catch (err) {
                reject(err);
              }
            }
          }
        }
      });
    });
  }
}

/**
 * Cache-Aside store with:
 * - Optional sharded Redis cluster (`REDIS_URLS` or `REDIS_URL`) via ConsistentHashRing
 * - Graceful fallback to bounded in-memory LRU when Redis is not configured or unreachable
 * - Single-flight deduplication (`inFlight` Map) to prevent Cache Stampedes
 * - Jittered TTLs (`jitterRatio`) to prevent Cache Avalanches
 * - Null sentinel support (`cacheNull`) to mitigate Cache Penetration
 */
export function createCacheClient(options = {}) {
  const maxEntries = options.maxEntries ?? 1000;
  const localStore = new Map();
  const inFlight = new Map();

  const rawUrls = options.redisUrls ?? process.env.REDIS_URLS ?? process.env.REDIS_URL ?? '';
  const endpoints = String(rawUrls)
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  const clients = new Map();
  for (const url of endpoints) {
    try {
      clients.set(url, new LightweightRedisClient(url, options.redisTimeoutMs ?? 1200));
    } catch {
      // Ignore malformed Redis URL cleanly and degrade to memory cache
    }
  }
  const ring = new ConsistentHashRing(Array.from(clients.keys()), 100);
  const hasRedis = clients.size > 0;

  const stats = { hits: 0, misses: 0, sets: 0, invalidations: 0, redisErrors: 0 };

  const pruneLocalIfNeeded = () => {
    const now = Date.now();
    for (const [k, v] of localStore.entries()) {
      if (v.expiresAt <= now) localStore.delete(k);
    }
    while (localStore.size >= maxEntries) {
      const oldest = localStore.keys().next().value;
      if (oldest === undefined) break;
      localStore.delete(oldest);
    }
  };

  const applyJitter = (ttlSeconds, jitterRatio = 0.15) => {
    const base = Math.max(1, Number(ttlSeconds) || 60);
    if (!jitterRatio) return base;
    const offset = base * jitterRatio * (Math.random() * 2 - 1);
    return Math.max(1, Math.round(base + offset));
  };

  const pickRedis = (key) => {
    if (!hasRedis) return null;
    const url = ring.getNode(key);
    return url ? clients.get(url) || null : null;
  };

  return {
    hasRedis,
    ring,
    stats,

    async get(key) {
      const now = Date.now();
      const local = localStore.get(key);
      if (local && local.expiresAt > now) {
        stats.hits += 1;
        return local.value;
      }
      if (local) localStore.delete(key);

      const redis = pickRedis(key);
      if (redis) {
        try {
          const raw = await redis.command(['GET', key]);
          if (raw !== null) {
            const parsed = JSON.parse(raw);
            localStore.set(key, { value: parsed, expiresAt: now + 5_000 });
            stats.hits += 1;
            return parsed;
          }
        } catch {
          stats.redisErrors += 1;
        }
      }

      stats.misses += 1;
      return undefined;
    },

    async set(key, value, ttlSeconds = 300, jitterRatioOrOpts = 0.15) {
      const ratio = typeof jitterRatioOrOpts === 'object' && jitterRatioOrOpts !== null
        ? (jitterRatioOrOpts.jitterRatio ?? 0.15)
        : (jitterRatioOrOpts ?? 0.15);
      const effectiveTtl = applyJitter(ttlSeconds, ratio);
      pruneLocalIfNeeded();
      localStore.set(key, { value, expiresAt: Date.now() + effectiveTtl * 1000 });
      stats.sets += 1;

      const redis = pickRedis(key);
      if (redis) {
        try {
          await redis.command(['SET', key, JSON.stringify(value), 'EX', String(effectiveTtl)]);
        } catch {
          stats.redisErrors += 1;
        }
      }
    },

    async getOrSet(key, ttlSeconds, loader, cfg = {}) {
      const { jitterRatio = 0.15, cacheNull = false, nullTtlSeconds = 30 } = cfg;
      const cached = await this.get(key);
      if (cached !== undefined) {
        return cached;
      }

      // Single-flight lock prevents parallel Cache Stampede on cold/expired keys
      if (inFlight.has(key)) {
        return inFlight.get(key);
      }

      const promise = (async () => {
        try {
          const loaded = await loader();
          if (loaded === null || loaded === undefined) {
            if (cacheNull) {
              await this.set(key, null, nullTtlSeconds, jitterRatio);
            }
            return loaded;
          }
          await this.set(key, loaded, ttlSeconds, jitterRatio);
          return loaded;
        } finally {
          inFlight.delete(key);
        }
      })();

      inFlight.set(key, promise);
      return promise;
    },

    async del(key) {
      localStore.delete(key);
      stats.invalidations += 1;
      const redis = pickRedis(key);
      if (redis) {
        try {
          await redis.command(['DEL', key]);
        } catch {
          stats.redisErrors += 1;
        }
      }
    },

    async delByPrefix(prefix) {
      const keysToDelete = [];
      for (const k of localStore.keys()) {
        if (k.startsWith(prefix)) keysToDelete.push(k);
      }
      for (const k of keysToDelete) {
        localStore.delete(k);
      }
      stats.invalidations += keysToDelete.length || 1;

      if (hasRedis) {
        for (const redis of clients.values()) {
          try {
            const matched = await redis.command(['KEYS', `${prefix}*`]);
            if (Array.isArray(matched) && matched.length > 0) {
              await redis.command(['DEL', ...matched]);
            }
          } catch {
            stats.redisErrors += 1;
          }
        }
      }
    },

    clearLocal() {
      localStore.clear();
      inFlight.clear();
    },

    getStats() {
      return {
        ...stats,
        backend: hasRedis ? 'redis-sharded' : 'memory-lru',
        redisNodeCount: clients.size,
        localEntries: localStore.size,
      };
    },
  };
}

let sharedCache = null;
const dbScopeIds = new WeakMap();
let dbScopeCounter = 0;

export function getAppCache() {
  if (!sharedCache) {
    sharedCache = createCacheClient();
  }
  return sharedCache;
}

/**
 * Returns a cache facade scoped per `db` instance when running in local
 * in-memory fallback (so isolated Vitest/PGlite instances never collide),
 * while sharing keys globally across nodes when Redis is enabled.
 */
export function getScopedCache(db) {
  const base = getAppCache();
  if (!db || base.hasRedis) {
    return base;
  }
  let prefix = dbScopeIds.get(db);
  if (!prefix) {
    dbScopeCounter += 1;
    prefix = `db${dbScopeCounter}:`;
    dbScopeIds.set(db, prefix);
  }
  return {
    hasRedis: base.hasRedis,
    ring: base.ring,
    stats: base.stats,
    get: (key) => base.get(`${prefix}${key}`),
    set: (key, value, ttlSeconds, jitterRatio) => base.set(`${prefix}${key}`, value, ttlSeconds, jitterRatio),
    getOrSet: (key, ttlSeconds, loader, cfg) => base.getOrSet(`${prefix}${key}`, ttlSeconds, loader, cfg),
    del: (key) => base.del(`${prefix}${key}`),
    delByPrefix: (p) => base.delByPrefix(`${prefix}${p}`),
    clearLocal: () => base.delByPrefix(prefix),
    getStats: () => base.getStats(),
  };
}
