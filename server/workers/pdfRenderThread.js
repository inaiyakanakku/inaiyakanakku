import { parentPort, workerData } from 'worker_threads';

/**
 * Isolated worker_threads entrypoint for CPU/Chromium PDF rendering tasks
 * so heavy Puppeteer or PDF tasks stay off the main Express event-loop thread
 * when ENABLE_PDF_WORKER_THREADS=true.
 */
async function executeRenderTask() {
  const { taskType, payload } = workerData || {};
  try {
    if (taskType === 'puppeteer-pdf') {
      let puppeteer = null;
      try {
        const mod = await import('puppeteer');
        puppeteer = mod.default || mod;
      } catch {
        const modCore = await import('puppeteer-core');
        puppeteer = modCore.default || modCore;
      }
      const { fullHtml, format, isLandscape, vpWidth, vpHeight, timeoutMs = 25000, executablePath } = payload;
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
      if (executablePath) {
        launchOptions.executablePath = executablePath;
      }
      const browser = await puppeteer.launch(launchOptions);
      try {
        const page = await browser.newPage();
        await page.setContent(fullHtml, {
          waitUntil: ['load', 'networkidle0'],
          timeout: timeoutMs,
        });
        await page.evaluateHandle('document.fonts.ready').catch(() => {});
        await page.setViewport({ width: vpWidth, height: vpHeight });
        const pdfBuffer = await page.pdf({
          format,
          landscape: Boolean(isLandscape),
          printBackground: true,
          preferCSSPageSize: true,
          margin: { top: 0, right: 0, bottom: 0, left: 0 },
        });
        const base64 = Buffer.from(pdfBuffer).toString('base64');
        parentPort?.postMessage({ ok: true, base64 });
      } finally {
        await browser.close().catch(() => {});
      }
      return;
    }

    throw new Error(`Unsupported PDF worker taskType: ${taskType}`);
  } catch (err) {
    parentPort?.postMessage({
      ok: false,
      error: err?.message || 'Worker thread PDF render failed',
    });
  }
}

executeRenderTask();
