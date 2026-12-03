import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'worker_threads';
import { CircuitBreaker, Semaphore } from '../lib/resilience.js';

const __workerDir = path.dirname(fileURLToPath(import.meta.url));
const PDF_RENDER_THREAD_PATH = path.resolve(__workerDir, '../workers/pdfRenderThread.js');

const DEFAULT_MAX_CONCURRENT = Math.max(1, parseInt(process.env.PDF_MAX_CONCURRENT || '2', 10) || 2);
const DEFAULT_MAX_QUEUE = Math.max(1, parseInt(process.env.PDF_MAX_QUEUE || '25', 10) || 25);
const DEFAULT_IDLE_TTL_MS = Math.max(10000, parseInt(process.env.PDF_BROWSER_IDLE_MS || '60000', 10) || 60000);

const pdfSemaphore = new Semaphore('pdf-render', DEFAULT_MAX_CONCURRENT, DEFAULT_MAX_QUEUE);
const chromiumBreaker = new CircuitBreaker('pdf-chromium', {
  failureThreshold: parseInt(process.env.PDF_BREAKER_THRESHOLD || '3', 10) || 3,
  cooldownMs: parseInt(process.env.PDF_BREAKER_COOLDOWN_MS || '30000', 10) || 30000,
  halfOpenMaxProbes: 1,
});

let sharedBrowser = null;
let sharedLaunchPromise = null;
let idleTimer = null;
let isClosing = false;

const poolStats = {
  totalRequests: 0,
  totalRendered: 0,
  totalFailures: 0,
  browserLaunches: 0,
  workerThreadRenders: 0,
};

function clearIdleTimer() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleClose() {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (sharedBrowser && pdfSemaphore.active === 0 && !isClosing) {
      const browserToClose = sharedBrowser;
      sharedBrowser = null;
      browserToClose.close().catch(() => {});
    }
  }, DEFAULT_IDLE_TTL_MS);
  if (typeof idleTimer.unref === 'function') {
    idleTimer.unref();
  }
}

async function loadPuppeteerModule() {
  try {
    const mod = await import('puppeteer');
    return mod.default || mod;
  } catch {
    try {
      const modCore = await import('puppeteer-core');
      return modCore.default || modCore;
    } catch {
      return null;
    }
  }
}

async function getOrLaunchBrowser({ chromePath = null, timeoutMs = 25000 } = {}) {
  if (sharedBrowser && sharedBrowser.connected) {
    return sharedBrowser;
  }
  if (sharedLaunchPromise) {
    return sharedLaunchPromise;
  }

  sharedLaunchPromise = (async () => {
    const puppeteer = await loadPuppeteerModule();
    if (!puppeteer) return null;

    const launchOptions = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--font-render-hinting=medium',
      ],
      timeout: timeoutMs,
    };
    if (chromePath) {
      launchOptions.executablePath = chromePath;
    }

    const browser = await puppeteer.launch(launchOptions);
    poolStats.browserLaunches += 1;
    browser.on('disconnected', () => {
      if (sharedBrowser === browser) {
        sharedBrowser = null;
      }
    });
    sharedBrowser = browser;
    return browser;
  })();

  try {
    return await sharedLaunchPromise;
  } finally {
    sharedLaunchPromise = null;
  }
}

function runPuppeteerInWorkerThread(payload) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const worker = new Worker(PDF_RENDER_THREAD_PATH, {
      workerData: {
        taskType: 'puppeteer-pdf',
        payload,
      },
    });
    const timeoutMs = (payload.timeoutMs || 25000) + 5000;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        worker.terminate().catch(() => {});
        reject(new Error(`PDF worker thread timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }

    worker.on('message', (msg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (msg?.ok && msg?.base64) {
        poolStats.workerThreadRenders += 1;
        resolve(Buffer.from(msg.base64, 'base64'));
      } else {
        reject(new Error(msg?.error || 'PDF worker thread failed'));
      }
    });

    worker.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    worker.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`PDF worker thread exited with code ${code}`));
      }
    });
  });
}

/**
 * Renders compiled HTML to PDF via a pooled Puppeteer Chromium instance protected by:
 * - Bulkhead concurrency limit (Semaphore) to prevent memory/CPU exhaustion
 * - Circuit Breaker to fail-fast to PDFKit fallback if Chromium repeatedly fails
 * - Optional OS worker_threads isolation when ENABLE_PDF_WORKER_THREADS=true
 */
export async function renderHtmlWithPooledPuppeteer(fullHtml, options = {}) {
  const {
    pageSize = 'A4',
    orientation = 'PORTRAIT',
    timeoutMs = 25000,
    chromePath = null,
    useWorkerThread = process.env.ENABLE_PDF_WORKER_THREADS === 'true',
  } = options;

  poolStats.totalRequests += 1;

  const isLandscape = String(orientation || '').toLowerCase() === 'landscape';
  const isA5 = String(pageSize || '').toUpperCase() === 'A5';
  const isLetter = String(pageSize || '').toUpperCase() === 'LETTER';
  const format = isA5 ? 'A5' : isLetter ? 'Letter' : 'A4';
  const vpWidth = isLandscape ? 1123 : isA5 ? 559 : 794;
  const vpHeight = isLandscape ? 794 : isA5 ? 794 : 1123;

  return pdfSemaphore.run(() =>
    chromiumBreaker.exec(async () => {
      clearIdleTimer();
      try {
        if (useWorkerThread) {
          const buf = await runPuppeteerInWorkerThread({
            fullHtml,
            format,
            isLandscape,
            vpWidth,
            vpHeight,
            timeoutMs,
            executablePath: chromePath || undefined,
          });
          poolStats.totalRendered += 1;
          return buf;
        }

        const browser = await getOrLaunchBrowser({ chromePath, timeoutMs });
        if (!browser) {
          return null;
        }

        const page = await browser.newPage();
        try {
          await page.setContent(fullHtml, {
            waitUntil: ['load', 'networkidle0'],
            timeout: timeoutMs,
          });
          await page.evaluateHandle('document.fonts.ready').catch(() => {});
          await page.setViewport({ width: vpWidth, height: vpHeight });

          const pdfBuffer = await page.pdf({
            format,
            landscape: isLandscape,
            printBackground: true,
            preferCSSPageSize: true,
            margin: { top: 0, right: 0, bottom: 0, left: 0 },
          });

          poolStats.totalRendered += 1;
          return Buffer.isBuffer(pdfBuffer) ? pdfBuffer : Buffer.from(pdfBuffer);
        } finally {
          await page.close().catch(() => {});
          scheduleIdleClose();
        }
      } catch (err) {
        poolStats.totalFailures += 1;
        // Reset potentially wedged browser so next half-open probe gets a clean process
        if (sharedBrowser && !sharedBrowser.connected) {
          sharedBrowser = null;
        }
        throw err;
      }
    })
  );
}

export function getPdfWorkerPoolStats() {
  return {
    ...poolStats,
    browserConnected: Boolean(sharedBrowser?.connected),
    semaphore: pdfSemaphore.getStats(),
    circuitBreaker: chromiumBreaker.getSnapshot(),
  };
}

export async function closePdfWorkerPool() {
  isClosing = true;
  clearIdleTimer();
  const browserToClose = sharedBrowser;
  sharedBrowser = null;
  if (browserToClose) {
    await browserToClose.close().catch(() => {});
  }
  isClosing = false;
}
