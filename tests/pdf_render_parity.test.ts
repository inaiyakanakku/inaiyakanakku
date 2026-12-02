import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  compileTemplateHtml,
  prepareHtmlForPdf,
  inlineHtmlAssetsForPdf,
  extractInlineAssetsForPdfKit,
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

  it('extractInlineAssetsForPdfKit separates QR and excludes watermark images from logo and signature', () => {
    // Distinct valid base64 PNG payloads (> 50 bytes)
    const fakeLogoB64 = Buffer.from('LOGO_PNG_PAYLOAD_'.repeat(6)).toString('base64');
    const fakeWatermarkB64 = Buffer.from('WATERMARK_PNG_PAYLOAD_'.repeat(6)).toString('base64');
    const fakeQrB64 = Buffer.from('QR_CODE_PNG_PAYLOAD_'.repeat(6)).toString('base64');
    const fakeSigB64 = Buffer.from('SIGNATURE_PNG_PAYLOAD_'.repeat(6)).toString('base64');

    const html = `
      <div class="sheet">
        <div class="watermark-overlay" data-watermark="image" style="opacity:0.18"><img src="data:image/png;base64,${fakeWatermarkB64}" /></div>
        <div class="company-brand"><img src="data:image/png;base64,${fakeLogoB64}" /><span>AK MILLET SNACKS</span></div>
        <div class="bank-details">
          <div class="bank-qr-col"><img class="payment-qr" src="data:image/png;base64,${fakeQrB64}" /><div>SCAN TO PAY</div></div>
        </div>
        <div class="footer-sign"><img src="data:image/png;base64,${fakeSigB64}" /><span>Authorized By</span></div>
      </div>
    `;

    const assets = extractInlineAssetsForPdfKit(html);
    expect(assets.logoBuffer?.toString('utf8')).toContain('LOGO_PNG_PAYLOAD_');
    expect(assets.qrBuffer?.toString('utf8')).toContain('QR_CODE_PNG_PAYLOAD_');
    expect(assets.signatureBuffer?.toString('utf8')).toContain('SIGNATURE_PNG_PAYLOAD_');

    // Even when logo and signature are omitted, watermark & QR must never leak into logoBuffer or signatureBuffer
    const noLogoNoSigHtml = `
      <div class="sheet">
        <div data-watermark="image" style="opacity:0.15"><img src="data:image/png;base64,${fakeWatermarkB64}" /></div>
        <div class="bank-qr-col"><img src="data:image/png;base64,${fakeQrB64}" /><div>SCAN TO PAY</div></div>
      </div>
    `;
    const isolatedAssets = extractInlineAssetsForPdfKit(noLogoNoSigHtml);
    expect(isolatedAssets.logoBuffer).toBeNull();
    expect(isolatedAssets.signatureBuffer).toBeNull();
    expect(isolatedAssets.qrBuffer?.toString('utf8')).toContain('QR_CODE_PNG_PAYLOAD_');
  });

  it('renderStructuredPdfKitFallback renders QR in Bank Details, light table header, spaced Rs. totals, and Authorized By footer', async () => {
    const zlib = await import('zlib');
    // Minimal valid 1x1 PNG (> 50 bytes)
    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const compiledHtml = `
      <div class="swipe-invoice-sheet">
        <div data-watermark="image" style="opacity:0.15"><img src="data:image/png;base64,${tinyPngB64}" /></div>
        <table>
          <thead>
            <tr style="background:#f8fafc;">
              <th>#</th><th>Item Description</th><th>Qty</th><th>Rate (₹)</th><th>Discount</th><th>Total (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>Adhirasam 250g</td><td>1 PAC</td><td>₹165.00</td><td>10%</td><td>₹148.50</td></tr>
          </tbody>
        </table>
        <div class="totals-bank-grid">
          <div class="bank-details-box">
            <div><strong>Bank Details:</strong></div>
            <div>Bank: Central Bank of India</div>
            <div>Current Account</div>
            <div class="bank-qr-col"><img src="data:image/png;base64,${tinyPngB64}" /><div>SCAN TO PAY</div></div>
          </div>
          <div class="right-pane">
            <div class="calc-row"><span>Total Amount</span><span>₹430.00</span></div>
            <div class="calc-row"><span>Discount:</span><span>- ₹43.00</span></div>
            <div>GST Breakup (Post-Discount)</div>
            <div class="calc-row"><span>Taxable Total:</span><span>₹368.57</span></div>
            <div class="calc-row"><span>CGST:</span><span>₹9.23</span></div>
            <div class="calc-row"><span>SGST:</span><span>₹9.20</span></div>
            <div class="grand-total-row"><span>Net total:</span><span>₹387.00</span></div>
            <div><strong>Amount in words:</strong> Three Hundred And Eighty-Seven Rupees Only</div>
          </div>
        </div>
        <div class="footer-row">
          <div>Thank you for your business.</div>
          <div class="footer-sign"><span>Authorized By</span></div>
        </div>
      </div>
    `;

    const pdfBuf = await generatePdfBuffer(compiledHtml, {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      documentNumber: 'AKMS -01',
      companyName: 'AK MILLET SNACKS',
      forceHtmlPdf: false,
    });

    const pdfStr = pdfBuf.toString('latin1');
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfStr).toContain('/Subtype /Image');

    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let fullStream = '';
    for (const match of pdfStr.matchAll(streamRegex)) {
      try {
        fullStream += zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
      } catch {}
    }

    const decodedText = fullStream.replace(/\[([\s\S]*?)\]\s*TJ/g, (_, inner) =>
      inner.replace(/<([0-9a-fA-F]+)>|\s*-?\d+(?:\.\d+)?\s*/g, (__, hex) => {
        if (hex) {
          try { return Buffer.from(hex, 'hex').toString('utf8'); } catch { return ''; }
        }
        return '';
      })
    );

    // Light bordered table header instead of dark #334155 (#334155 is ~0.200 0.255 0.333 scn)
    expect(fullStream).not.toContain('0.200 0.2549019607843137 0.3333333333333333 scn');
    expect(decodedText).not.toContain('Total AmountRs.');
    expect(decodedText).not.toContain('Taxable Total:Rs.');
    expect(decodedText).not.toContain('SCAN TO PAY');
    expect(decodedText).toContain('Current Account');
    expect(decodedText).toContain('Taxable Total:');
    expect(decodedText).toContain('Amount in words:');
    expect(decodedText).toContain('Authorized By');
    expect(decodedText.indexOf('Current Account')).toBeLessThan(decodedText.indexOf('Total Amount'));
    expect(decodedText.indexOf('Taxable Total:')).toBeLessThan(decodedText.indexOf('Thank you for your business.'));
    expect(decodedText.indexOf('Amount in words:')).toBeLessThan(decodedText.indexOf('Thank you for your business.'));
  });

  it('renderStructuredPdfKitFallback unwraps nested tables without cramping header columns or duplicating the company banner', async () => {
    const zlib = await import('zlib');
    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const nestedTemplateHtml = `
      <div data-block="text"><h1>TAX INVOICE</h1></div>
      <table data-block="table" data-outer-border="true">
        <tbody>
          <tr>
            <td><div data-block="image-text"><img src="data:image/png;base64,${tinyPngB64}" /><div><strong>AK MILLET SNACKS</strong><br/>No:2, Mayilai Ramamurthy Street</div></div></td>
            <td><strong>Billed To:</strong><br/>Amudhu Organics &amp; Naturals</td>
            <td>Invoice # : AKMS -01<br/>Invoice Date : 02 Dec 2026<br/>Due Date : 03 Dec 2026</td>
          </tr>
          <tr>
            <td colspan="3">
              <div data-block="line-items">
                <table data-block="table" data-line-items="true">
                  <thead>
                    <tr><th>#</th><th>Item Description</th><th>Qty</th><th>Rate (₹)</th><th>Discount</th><th>Total (₹)</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>1</td><td>Red Rice Aval Laddu 150g</td><td>3 BOX</td><td>₹125.00</td><td>25%</td><td>₹281.25</td></tr>
                  </tbody>
                </table>
              </div>
              <div data-block="totals">
                <div class="bank-details-box">
                  <div><strong>Bank Details:</strong></div>
                  <div>Bank: Central Bank of India</div>
                  <div class="bank-qr-col"><img src="data:image/png;base64,${tinyPngB64}" /><div>SCAN TO PAY</div></div>
                </div>
                <div class="right-pane">
                  <div><span>Net total:</span><span>₹281.25</span></div>
                  <div><strong>Amount in words:</strong> Two Hundred Eighty-One Rupees</div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="2">GST will be paid by AK Millet Snacks. Thank you for your business.</td>
            <td><p>Authorized By</p><p><img alt="Authorized Signature" src="data:image/png;base64,${tinyPngB64}" /><br/>Karunakaran S</p></td>
          </tr>
        </tbody>
      </table>
    `;

    const pdfBuf = await generatePdfBuffer(nestedTemplateHtml, {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      documentNumber: 'AKMS -01',
      companyName: 'AK MILLET SNACKS',
      forceHtmlPdf: false,
    });

    const pdfStr = pdfBuf.toString('latin1');
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    let fullStream = '';
    for (const match of pdfStr.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
      try { fullStream += zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1'); } catch {}
    }
    const decodedText = fullStream.replace(/\[([\s\S]*?)\]\s*TJ/g, (_, inner) =>
      inner.replace(/<([0-9a-fA-F]+)>|\s*-?\d+(?:\.\d+)?\s*/g, (__, hex) => {
        if (hex) { try { return Buffer.from(hex, 'hex').toString('utf8'); } catch { return ''; } }
        return '';
      })
    );

    expect(decodedText).toContain('TAX INVOICE');
    expect(decodedText).not.toContain('Document #:');
    expect(decodedText).toContain('Billed To:');
    expect(decodedText).toContain('Red Rice Aval Laddu 150g');
    expect(decodedText).toContain('GST will be paid by AK Millet Snacks');
    expect(decodedText).toContain('Karunakaran S');

    // Verify 3-column header grid x positions are distinct columns (not squeezed into 32px col 0)
    const companyXMatch = decodedText.match(/1 0 0 1 (\d+(?:\.\d+)?) [\d.]+ Tm\s+\/F\d+ [\d.]+ Tf\s+[^\n]*AK MILLET SNACKS/);
    const billedToXMatch = decodedText.match(/1 0 0 1 (\d+(?:\.\d+)?) [\d.]+ Tm\s+\/F\d+ [\d.]+ Tf\s+[^\n]*Billed To:/);
    const metaXMatch = decodedText.match(/1 0 0 1 (\d+(?:\.\d+)?) [\d.]+ Tm\s+\/F\d+ [\d.]+ Tf\s+[^\n]*Invoice # : AKMS -01/);
    expect(companyXMatch).toBeTruthy();
    expect(billedToXMatch).toBeTruthy();
    expect(metaXMatch).toBeTruthy();
    expect(parseFloat(billedToXMatch![1])).toBeGreaterThan(200);
    expect(parseFloat(metaXMatch![1])).toBeGreaterThan(parseFloat(billedToXMatch![1]));
  });
});
