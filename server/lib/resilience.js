/**
 * Resilience primitives: strict outbound timeouts, bounded exponential backoff + jitter retries,
 * Circuit Breaker state machine (CLOSED -> OPEN -> HALF_OPEN), and Bulkhead Semaphore.
 */

export class CircuitOpenError extends Error {
  constructor(name, remainingMs) {
    super(`Circuit breaker "${name}" is OPEN; retry after ${Math.ceil(remainingMs / 1000)}s.`);
    this.name = 'CircuitOpenError';
    this.code = 'CIRCUIT_OPEN';
    this.status = 503;
    this.remainingMs = remainingMs;
  }
}

export class BulkheadFullError extends Error {
  constructor(name) {
    super(`Bulkhead capacity exhausted for "${name}".`);
    this.name = 'BulkheadFullError';
    this.code = 'BULKHEAD_FULL';
    this.status = 503;
  }
}

export const CIRCUIT_STATES = Object.freeze({
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN',
});

const breakerRegistry = new Map();

export class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold ?? 5;
    this.cooldownMs = options.cooldownMs ?? 30_000;
    this.halfOpenMaxProbes = options.halfOpenMaxProbes ?? 2;
    this.isFailure = options.isFailure ?? ((err) => err?.status === undefined || err.status >= 500 || err.status === 429);

    this.state = CIRCUIT_STATES.CLOSED;
    this.failureCount = 0;
    this.openedAt = 0;
    this.halfOpenSuccesses = 0;
    this.halfOpenActiveProbes = 0;
    this.lastError = null;

    breakerRegistry.set(name, this);
  }

  getState() {
    if (this.state === CIRCUIT_STATES.OPEN && Date.now() - this.openedAt >= this.cooldownMs) {
      this.state = CIRCUIT_STATES.HALF_OPEN;
      this.halfOpenSuccesses = 0;
      this.halfOpenActiveProbes = 0;
    }
    return this.state;
  }

  getSnapshot() {
    const state = this.getState();
    return {
      name: this.name,
      state,
      failureCount: this.failureCount,
      failureThreshold: this.failureThreshold,
      cooldownMs: this.cooldownMs,
      lastError: this.lastError ? String(this.lastError.message || this.lastError) : null,
    };
  }

  reset() {
    this.state = CIRCUIT_STATES.CLOSED;
    this.failureCount = 0;
    this.openedAt = 0;
    this.halfOpenSuccesses = 0;
    this.halfOpenActiveProbes = 0;
    this.lastError = null;
  }

  recordSuccess() {
    if (this.state === CIRCUIT_STATES.HALF_OPEN) {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.halfOpenMaxProbes) {
        this.reset();
      }
    } else {
      this.failureCount = 0;
      this.lastError = null;
    }
  }

  recordFailure(err) {
    this.lastError = err;
    if (!this.isFailure(err)) return;

    if (this.state === CIRCUIT_STATES.HALF_OPEN) {
      this.state = CIRCUIT_STATES.OPEN;
      this.openedAt = Date.now();
      return;
    }

    this.failureCount += 1;
    if (this.failureCount >= this.failureThreshold) {
      this.state = CIRCUIT_STATES.OPEN;
      this.openedAt = Date.now();
    }
  }

  async exec(fn) {
    return this.execute(fn);
  }

  async execute(fn) {
    const current = this.getState();
    if (current === CIRCUIT_STATES.OPEN) {
      const remaining = Math.max(0, this.cooldownMs - (Date.now() - this.openedAt));
      throw new CircuitOpenError(this.name, remaining);
    }

    if (current === CIRCUIT_STATES.HALF_OPEN) {
      if (this.halfOpenActiveProbes >= this.halfOpenMaxProbes) {
        throw new CircuitOpenError(this.name, 1000);
      }
      this.halfOpenActiveProbes += 1;
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure(err);
      throw err;
    } finally {
      if (current === CIRCUIT_STATES.HALF_OPEN && this.halfOpenActiveProbes > 0) {
        this.halfOpenActiveProbes -= 1;
      }
    }
  }
}

export function getCircuitBreakerSnapshot() {
  return Array.from(breakerRegistry.values()).map((cb) => cb.getSnapshot());
}

/**
 * Concurrency bulkhead limiter preventing resource starvation across subsystems.
 */
export class Semaphore {
  constructor(name, maxConcurrent = 4, maxQueue = 32) {
    this.name = name;
    this.maxConcurrent = Math.max(1, maxConcurrent);
    this.maxQueue = Math.max(0, maxQueue);
    this.active = 0;
    this.waiting = [];
  }

  async acquire() {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return;
    }
    if (this.waiting.length >= this.maxQueue) {
      throw new BulkheadFullError(this.name);
    }
    return new Promise((resolve) => {
      this.waiting.push(resolve);
    });
  }

  release() {
    if (this.waiting.length > 0) {
      const next = this.waiting.shift();
      next();
    } else if (this.active > 0) {
      this.active -= 1;
    }
  }

  async run(fn) {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  getStats() {
    return {
      name: this.name,
      active: this.active,
      queued: this.waiting.length,
      maxConcurrent: this.maxConcurrent,
      maxQueue: this.maxQueue,
    };
  }
}

/**
 * Fetch wrapper enforcing strict request timeouts via AbortSignal.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 8000, fetchImpl = fetch) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal =
    options.signal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([options.signal, timeoutSignal])
      : options.signal || timeoutSignal;

  return fetchImpl(url, { ...options, signal });
}

/**
 * Bounded exponential backoff with full jitter to avoid synchronized retry storms.
 */
export async function retryWithJitter(fn, options = {}) {
  const {
    maxRetries = 2,
    baseDelayMs = 150,
    maxDelayMs = 2500,
    shouldRetry = (err) => {
      if (err instanceof CircuitOpenError || err instanceof BulkheadFullError) return false;
      const status = err?.status;
      if (typeof status === 'number') {
        return status === 429 || status >= 500;
      }
      return true;
    },
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = options;

  let attempt = 0;
  while (true) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= maxRetries || !shouldRetry(err, attempt)) {
        throw err;
      }
      const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const jitteredDelay = Math.max(10, Math.floor(Math.random() * cap));
      attempt += 1;
      await sleep(jitteredDelay);
    }
  }
}
