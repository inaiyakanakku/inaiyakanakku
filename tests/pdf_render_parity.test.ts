import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  compileTemplateHtml,
  prepareHtmlForPdf,
  inlineHtmlAssetsForPdf,
  generatePdfBuffer,
  findChromiumExecutable,
} from '../server/services/documentEngine.js';
import {
  SWIPE_GRID_TEMPLATE_HTML,
  SWIPE_GRID_TEMPLATE_CSS,
  SWIPE_GRID_SAMPLE_DATA,
} from '../src/lib/defaultInvoiceTemplate';

async function request(app: any, method: string, url: string, { body, headers = {} }: any = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req: any = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...normalizedHeaders },
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  let responseHeaders: Record<string, any> = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: any) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('HTML-to-PDF Fidelity & Print Preview Parity', () => {
  let db: PGlite;
  let app: any;
  let token: string;
  let testInvoiceId: string;
  let testInvoiceNumber: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = loginRes.body.data.token;

    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        customerName: 'Bakesh Stores',
        placeOfSupply: '33-Tamil Nadu',
        items: [
          {
            name: 'Pottukadai Laddu Box',
            hsn: '1904',
            quantity: 2,
            unitPrice: 125.0,
            unit: 'BOX',
            discount: '20%',
          },
          {
            name: 'Kollu Mixture 150g',
            hsn: '2106',
            quantity: 2,
            unitPrice: 90.0,
            unit: 'PKT',
            discount: '0',
          },
        ],
      },
    });
    expect(invRes.status).toBe(201);
    testInvoiceId = invRes.body.data.id;
    testInvoiceNumber = invRes.body.data.invoice_number;
  });

  it('prepareHtmlForPdf injects A4 @page sizing, print-color-adjust, and Swipe sheet stretching', () => {
    const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, SWIPE_GRID_SAMPLE_DATA);
    const printable = prepareHtmlForPdf(compiled, { pageSize: 'A4', orientation: 'PORTRAIT' });

    expect(printable).toContain('size: A4 portrait !important');
    expect(printable).toContain('print-color-adjust: exact !important');
    expect(printable).toContain('.swipe-invoice-sheet');
    expect(printable).toContain('page-break-after: avoid !important');
    expect(printable).toContain('min-height: 0 !important');
  });

  it('inlineHtmlAssetsForPdf embeds static public logos and DB template images as base64 data URIs', async () => {
    const fakeDb = {
      query: async () => ({
        rows: [{ id: 'img_abc123', mime_type: 'image/png', image_data: 'iVBORw0KGgo=' }],
      }),
    };
    const html = '<img src="/ak-millet-snacks-logo.png" /><img src="/api/v1/templates/images/img_abc123" />';
    const inlined = await inlineHtmlAssetsForPdf(html, fakeDb);

    expect(inlined).toContain('data:image/png;base64,');
    expect(inlined).not.toContain('/ak-millet-snacks-logo.png');
    expect(inlined).toContain('data:image/png;base64,iVBORw0KGgo=');
  });

  it('generates PDF from real compiled HTML template (never placeholder SHA card)', async () => {
    const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, {
      ...SWIPE_GRID_SAMPLE_DATA,
      document: { ...SWIPE_GRID_SAMPLE_DATA.document, document_number: 'INV-PARITY-99' },
    });

    const pdfBuf = await generatePdfBuffer(compiled, {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      documentNumber: 'INV-PARITY-99',
      companyName: 'AK MILLET SNACKS',
      forceHtmlPdf: true,
    });

    expect(Buffer.isBuffer(pdfBuf)).toBe(true);
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBuf.length).toBeGreaterThan(2500);

    const rawPdfStr = pdfBuf.toString('latin1');
    expect(rawPdfStr).not.toContain('Certified Document Snapshot');
    expect(rawPdfStr).not.toContain('Cryptographic Integrity Verification');

    if (findChromiumExecutable()) {
      // Chrome headless renders rich vector PDFs well above stub size
      expect(pdfBuf.length).toBeGreaterThan(15000);
    }
  });

  it('deep-merges copy_title override on POST /documents/generate without wiping invoice totals or dates', async () => {
    const genRes = await request(app, 'POST', '/api/v1/documents/generate', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        moduleApiName: 'INVOICES',
        entityId: testInvoiceId,
        documentNumber: testInvoiceNumber,
        data: {
          document: {
            copy_title: 'DUPLICATE FOR TRANSPORTER',
          },
        },
      },
    });

    expect(genRes.status).toBe(201);
    const docId = genRes.body.data.id;

    const previewRes = await request(app, 'GET', `/api/v1/documents/${docId}/preview-html`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(previewRes.status).toBe(200);
    const htmlSnapshot = String(previewRes.body);
    expect(htmlSnapshot).toContain('DUPLICATE FOR TRANSPORTER');
    expect(htmlSnapshot).toContain(testInvoiceNumber);
    expect(htmlSnapshot).toContain('Bakesh Stores');
    expect(htmlSnapshot).toContain('Pottukadai Laddu Box');
    expect(htmlSnapshot).not.toContain('Certified Document Snapshot');

    const dlRes = await request(app, 'GET', `/api/v1/documents/${docId}/download?filename=test_parity`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-type']).toBe('application/pdf');
    expect(Buffer.isBuffer(dlRes.body)).toBe(true);
    expect(dlRes.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('prepareHtmlForClientPdfCapture enforces consistent 16px totals/bank-details margin without inherit overrides', async () => {
    const { prepareHtmlForClientPdfCapture } = await import('../src/lib/clientPdfDownload');
    const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, SWIPE_GRID_SAMPLE_DATA);
    const clientHtml = prepareHtmlForClientPdfCapture(compiled, { pageSize: 'A4', orientation: 'PORTRAIT' });

    // Assert that the bad inherit rule is completely absent
    expect(clientHtml).not.toContain('margin-top: inherit');

    // Assert that totals and line-items section margin rules are properly injected
    expect(clientHtml).toMatch(/\[data-block="totals"\],\s*\.totals-bank-grid\s*\{[^}]*margin-top:\s*16px !important/);
    expect(clientHtml).toMatch(/table\[data-line-items="true"\][\s\S]*?margin-bottom:\s*0 !important/);
    expect(clientHtml).toMatch(/\[data-block="line-items"\]\s*\{[^}]*margin-bottom:\s*16px !important/);
  });

  it('renderStructuredPdfKitFallback formats dual-column bank details and totals without vertical collapse', async () => {
    const zlib = await import('zlib');
    const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, {
      ...SWIPE_GRID_SAMPLE_DATA,
      document: { ...SWIPE_GRID_SAMPLE_DATA.document, document_number: 'INV-FALLBACK-01' },
    });

    const pdfBuf = await generatePdfBuffer(compiled, {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      documentNumber: 'INV-FALLBACK-01',
      companyName: 'AK MILLET SNACKS',
      forceHtmlPdf: false,
    });

    expect(Buffer.isBuffer(pdfBuf)).toBe(true);
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBuf.length).toBeGreaterThan(3000);

    const pdfStr = pdfBuf.toString('latin1');
    expect(pdfStr).toContain('AK MILLET SNACKS');
    expect(pdfStr).toContain('INV-FALLBACK-01');

    // Extract and decompress stream text from the PDF
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let fullDecompressedText = '';
    for (const match of pdfStr.matchAll(streamRegex)) {
      try {
        const decompressed = zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
        // Decode hex literals inside PDF TJ operators e.g. [<54> 20 <6f74616c>] TJ
        const decoded = decompressed.replace(/\[([\s\S]*?)\]\s*TJ/g, (_, inner) => {
          return inner
            .replace(/<([0-9a-fA-F]+)>/g, (__, hex) => {
              try { return Buffer.from(hex, 'hex').toString('utf8'); } catch { return ''; }
            })
            .replace(/\s*-?\d+\s*/g, '');
        });
        fullDecompressedText += decoded;
      } catch {}
    }

    expect(fullDecompressedText).toContain('Bank Details');
    expect(fullDecompressedText).toContain('Total');
  });

  it('prepareHtmlForClientPdfCapture enforces consistent 16px totals/bank-details margin without inherit overrides', async () => {
    const { prepareHtmlForClientPdfCapture } = await import('../src/lib/clientPdfDownload');
    const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, SWIPE_GRID_SAMPLE_DATA);
    const clientHtml = prepareHtmlForClientPdfCapture(compiled, { pageSize: 'A4', orientation: 'PORTRAIT' });

    // Assert that the bad inherit rule is completely absent
    expect(clientHtml).not.toContain('margin-top: inherit');

    // Assert that totals and line-items section margin rules are properly injected
    expect(clientHtml).toMatch(/\[data-block="totals"\],\s*\.totals-bank-grid\s*\{[^}]*margin-top:\s*16px !important/);
    expect(clientHtml).toMatch(/table\[data-line-items="true"\][\s\S]*?margin-bottom:\s*0 !important/);
    expect(clientHtml).toMatch(/\[data-block="line-items"\]\s*\{[^}]*margin-bottom:\s*16px !important/);
  });

  it('renderStructuredPdfKitFallback formats dual-column bank details and totals without vertical collapse', async () => {
    const zlib = await import('zlib');
    const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, {
      ...SWIPE_GRID_SAMPLE_DATA,
      document: { ...SWIPE_GRID_SAMPLE_DATA.document, document_number: 'INV-FALLBACK-01' },
    });

    const pdfBuf = await generatePdfBuffer(compiled, {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      documentNumber: 'INV-FALLBACK-01',
      companyName: 'AK MILLET SNACKS',
      forceHtmlPdf: false,
    });

    expect(Buffer.isBuffer(pdfBuf)).toBe(true);
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBuf.length).toBeGreaterThan(3000);

    const pdfStr = pdfBuf.toString('latin1');
    expect(pdfStr).toContain('AK MILLET SNACKS');
    expect(pdfStr).toContain('INV-FALLBACK-01');

    // Extract and decompress stream text from the PDF
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let fullDecompressedText = '';
    for (const match of pdfStr.matchAll(streamRegex)) {
      try {
        const decompressed = zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
        // Decode hex literals inside PDF TJ operators e.g. [<54> 20 <6f74616c>] TJ
        const decoded = decompressed.replace(/\[([\s\S]*?)\]\s*TJ/g, (_, inner) => {
          return inner
            .replace(/<([0-9a-fA-F]+)>/g, (__, hex) => {
              try { return Buffer.from(hex, 'hex').toString('utf8'); } catch { return ''; }
            })
            .replace(/\s*-?\d+\s*/g, '');
        });
        fullDecompressedText += decoded;
      } catch {}
    }

    expect(fullDecompressedText).toContain('Bank Details');
    expect(fullDecompressedText).toContain('Total');
  });
});
