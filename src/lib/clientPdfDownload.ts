export interface ClientPdfRenderOptions {
  pageSize?: string;
  orientation?: string;
}

export interface DownloadGeneratedDocumentPdfParams {
  token?: string;
  filename: string;
  generatePayload: Record<string, any>;
  pageSize?: string;
  orientation?: string;
}

const PDF_PAGE_MM: Record<string, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  A5: { w: 148, h: 210 },
  LETTER: { w: 215.9, h: 279.4 },
  THERMAL_58MM: { w: 58, h: 200 },
  THERMAL_80MM: { w: 80, h: 297 },
};

/**
 * Triggers a clean browser file download for a binary Blob without popup blockers.
 */
export function triggerBlobDownload(blob: Blob, filenameWithExt: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filenameWithExt;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

/**
 * Resolves PDF page size & CSS capture viewport width matching server Print Preview geometry.
 */
export function resolvePdfPageGeometry(pageSize = 'A4', orientation = 'PORTRAIT') {
  const key = String(pageSize || 'A4').toUpperCase();
  const orient = String(orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'landscape' : 'portrait';
  const base = PDF_PAGE_MM[key] || PDF_PAGE_MM.A4;
  const isThermal = key.includes('THERMAL');
  const widthMm = orient === 'landscape' && !isThermal ? base.h : base.w;
  const heightMm = orient === 'landscape' && !isThermal ? base.w : base.h;
  const cssWidthPx = isThermal
    ? Math.round((widthMm / 25.4) * 96)
    : orient === 'landscape'
      ? 1123
      : 794;
  return { key, orient, isThermal, widthMm, heightMm, cssWidthPx };
}

/**
 * Injects print-preview CSS parity overrides into compiled document HTML before client capture.
 */
export function prepareHtmlForClientPdfCapture(rawHtml: string, opts: ClientPdfRenderOptions = {}): string {
  const { widthMm, cssWidthPx, isThermal } = resolvePdfPageGeometry(opts.pageSize, opts.orientation);
  const raw = String(rawHtml || '');
  const isSwipeSheet = /swipe-invoice-sheet/i.test(raw);
  let pageMarginCss = isThermal ? '3mm' : isSwipeSheet ? '8mm' : '10mm 11mm';
  const docMarginMatch = raw.match(/--document-margin\s*:\s*(\d+(?:\.\d+)?px)/i);
  if (docMarginMatch) {
    pageMarginCss = docMarginMatch[1];
  }

  const parityCss = `
    <style id="antigravity-client-pdf-parity">
      *, *::before, *::after { box-sizing: border-box; }
      html, body {
        margin: 0 !important;
        padding: ${isSwipeSheet ? '0' : pageMarginCss} !important;
        background: #ffffff !important;
        width: ${cssWidthPx}px !important;
        max-width: ${widthMm}mm !important;
      }
      .swipe-invoice-sheet {
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: flex-start !important;
      }
      .swipe-invoice-sheet .footer-sign-row {
        margin-top: auto !important;
      }
      p:not([style*="margin"]),
      h1:not([style*="margin"]),
      h2:not([style*="margin"]),
      h3:not([style*="margin"]),
      h4:not([style*="margin"]) {
        margin: 0;
      }
      p:empty { display: none !important; margin: 0 !important; }
      table { max-width: 100% !important; border-collapse: collapse; }
      img { max-width: 100%; height: auto; }
      img[src=""] { display: none !important; }
    </style>
  `;

  if (/<\/head>/i.test(raw)) {
    return raw.replace(/<\/head>/i, `${parityCss}</head>`);
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">${parityCss}</head><body>${raw}</body></html>`;
}

/**
 * Renders compiled HTML into a true styled multi-page PDF Blob inside an isolated same-origin iframe
 * when server-side Chromium is unavailable (e.g. serverless deployments).
 */
export async function renderHtmlSnapshotToPdfBlob(
  compiledHtml: string,
  opts: ClientPdfRenderOptions = {}
): Promise<Blob> {
  const { widthMm, heightMm, cssWidthPx } = resolvePdfPageGeometry(opts.pageSize, opts.orientation);
  const fullHtml = prepareHtmlForClientPdfCapture(compiledHtml, opts);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = `${cssWidthPx}px`;
  iframe.style.height = '1400px';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error('Unable to access isolated print frame');
    doc.open();
    doc.write(fullHtml);
    doc.close();

    // Wait for fonts & embedded/public images (capped cleanly so dead URLs never hang)
    await Promise.race([
      Promise.all([
        doc.fonts?.ready?.catch(() => undefined) ?? Promise.resolve(),
        ...Array.from(doc.images || []).map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((res) => {
                img.addEventListener('load', () => res(), { once: true });
                img.addEventListener('error', () => res(), { once: true });
              })
        ),
      ]),
      new Promise<void>((res) => setTimeout(res, 2500)),
    ]);

    const captureTarget = doc.body || doc.documentElement;
    const captureHeight = Math.max(captureTarget.scrollHeight || 0, doc.documentElement.scrollHeight || 0, 400);
    iframe.style.height = `${captureHeight + 40}px`;

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas-pro'),
      import('jspdf'),
    ]);

    const canvas = await html2canvas(captureTarget, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      width: cssWidthPx,
      windowWidth: cssWidthPx,
      logging: false,
    });

    const imgData = canvas.toDataURL('image/png', 0.98);
    const pdf = new jsPDF({
      orientation: widthMm > heightMm ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [widthMm, heightMm],
      compress: true,
    });

    const renderedHeightMm = (canvas.height * widthMm) / canvas.width;
    let remainingMm = renderedHeightMm;
    let positionMm = 0;

    pdf.addImage(imgData, 'PNG', 0, positionMm, widthMm, renderedHeightMm, undefined, 'FAST');
    remainingMm -= heightMm;

    while (remainingMm > 1.5) {
      positionMm -= heightMm;
      pdf.addPage([widthMm, heightMm], widthMm > heightMm ? 'landscape' : 'portrait');
      pdf.addImage(imgData, 'PNG', 0, positionMm, widthMm, renderedHeightMm, undefined, 'FAST');
      remainingMm -= heightMm;
    }

    return pdf.output('blob');
  } finally {
    iframe.remove();
  }
}

/**
 * Generates an immutable document snapshot on the server and downloads a crisp styled PDF.
 * Uses server-side Headless Chromium PDFs when available, and upgrades serverless PDFKit
 * fallbacks automatically using exact client HTML-to-PDF rendering.
 */
export async function downloadGeneratedDocumentPdf({
  token,
  filename,
  generatePayload,
  pageSize = 'A4',
  orientation = 'PORTRAIT',
}: DownloadGeneratedDocumentPdfParams): Promise<{ usedClientRenderer: boolean; ok: boolean }> {
  const res = await fetch('/api/v1/documents/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      ...generatePayload,
      filename,
    }),
  });

  if (!res.ok) {
    return { usedClientRenderer: false, ok: false };
  }

  const json = await res.json();
  const downloadUrl = json.data?.downloadUrl;
  if (!downloadUrl) {
    return { usedClientRenderer: false, ok: false };
  }

  const targetFilenameWithExt = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const downloadHref = `${downloadUrl}?filename=${encodeURIComponent(filename)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;

  const fileRes = await fetch(downloadHref, { headers: authHeaders });
  if (!fileRes.ok) {
    return { usedClientRenderer: false, ok: false };
  }

  const rendererHeader = (fileRes.headers.get('X-Pdf-Renderer') || '').toLowerCase();
  if (rendererHeader === 'chromium') {
    const blob = await fileRes.blob();
    triggerBlobDownload(blob, targetFilenameWithExt);
    return { usedClientRenderer: false, ok: true };
  }

  // Server lacked Chromium (e.g. serverless host): render the exact compiled HTML snapshot in-browser
  if (json.data?.previewUrl) {
    try {
      const previewRes = await fetch(json.data.previewUrl, { headers: authHeaders });
      if (previewRes.ok) {
        const snapshotHtml = await previewRes.text();
        const clientBlob = await renderHtmlSnapshotToPdfBlob(snapshotHtml, {
          pageSize: json.data.pageSize || pageSize,
          orientation,
        });
        triggerBlobDownload(clientBlob, targetFilenameWithExt);
        return { usedClientRenderer: true, ok: true };
      }
    } catch (clientErr) {
      console.warn('Client HTML-to-PDF upgrade failed, downloading server fallback:', clientErr);
    }
  }

  const fallbackBlob = await fileRes.blob();
  triggerBlobDownload(fallbackBlob, targetFilenameWithExt);
  return { usedClientRenderer: false, ok: true };
}
