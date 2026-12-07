import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  compileTemplateHtml,
  prepareHtmlForPdf,
  generatePdfResult,
} from '../server/services/documentEngine.js';
import {
  isEmptySpacerParagraph,
  resolveSpacingTargetBlock,
  applyVerticalSpacingToBlock,
} from '../src/components/views/RichDocumentEditor';
import {
  resolvePdfPageGeometry,
  prepareHtmlForClientPdfCapture,
} from '../src/lib/clientPdfDownload';

class SpacingMockEl {
  tagName: string;
  attributes: Record<string, string>;
  style: Record<string, string> = {};
  children: SpacingMockEl[] = [];
  parentElement: SpacingMockEl | null = null;
  textContent = '';

  constructor(
    tagName: string,
    attributes: Record<string, string> = {},
    style: Record<string, string> = {},
    textContent = ''
  ) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attributes };
    this.style = { ...style };
    this.textContent = textContent;
  }

  append(...nodes: SpacingMockEl[]) {
    for (const n of nodes) {
      n.parentElement = this;
      this.children.push(n);
    }
  }

  getAttribute(name: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
  }

  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }

  get previousElementSibling(): SpacingMockEl | null {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx > 0 ? this.parentElement.children[idx - 1] : null;
  }

  get nextElementSibling(): SpacingMockEl | null {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx >= 0 && idx < this.parentElement.children.length - 1 ? this.parentElement.children[idx + 1] : null;
  }

  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
    this.parentElement = null;
  }

  matches(selector: string): boolean {
    return selector.split(',').some((part) => {
      const s = part.trim();
      if (!s) return false;
      if (s === 'table') return this.tagName === 'TABLE';
      if (s === 'p') return this.tagName === 'P';
      if (/^h[1-6]$/i.test(s)) return this.tagName === s.toUpperCase();
      const attrMatch = s.match(/^([a-z]+)?\[([^\]=]+)(?:="([^"]*)")?\]$/i);
      if (attrMatch) {
        const [, tag, attr, val] = attrMatch;
        if (tag && this.tagName !== tag.toUpperCase()) return false;
        const actual = this.getAttribute(attr);
        return val !== undefined ? actual === val : actual !== null;
      }
      return this.tagName === s.toUpperCase();
    });
  }

  closest(selector: string): SpacingMockEl | null {
    let cur: SpacingMockEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelector(selector: string): SpacingMockEl | null {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector: string): SpacingMockEl[] {
    const out: SpacingMockEl[] = [];
    const visit = (node: SpacingMockEl) => {
      for (const ch of node.children) {
        if (ch.matches(selector)) out.push(ch);
        visit(ch);
      }
    };
    visit(this);
    return out;
  }
}

describe('Preview Line-Items Spacing & Serverless/Client PDF Parity', () => {
  it('removes orphaned whitespace {{#lines}} {{/lines}} paragraphs during compileTemplateHtml', () => {
    const html = `
      <table data-block="table"><tbody><tr><td>Header</td></tr></tbody></table>
      <p>{{#lines}} {{/lines}}</p>
      <p>   </p>
      <div data-block="line-items" data-line-items="true">
        <table><tbody>{{#lines}}<tr><td>\${lines.product_name}</td></tr>{{/lines}}</tbody></table>
      </div>
    `;
    const compiled = compileTemplateHtml(html, '', {
      lines: [{ product_name: 'Murukku', quantity: 2, unit_price: '100', line_total: '200' }],
    });

    expect(compiled).toContain('Murukku');
    expect(compiled).not.toContain('{{#lines}}');
    expect(compiled).not.toMatch(/<p\b[^>]*>\s*<\/p>/i);
  });

  it('uses flex-start + bottom footer push and p margin parity in prepareHtmlForPdf', () => {
    const out = prepareHtmlForPdf('<div class="swipe-invoice-sheet"><p>Note</p><div class="footer-sign-row">Sign</div></div>', {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
    });

    const swipeSheetRuleMatch = out.match(/\.swipe-invoice-sheet\s*\{[^}]*\}/);
    expect(swipeSheetRuleMatch).not.toBeNull();
    expect(swipeSheetRuleMatch![0]).toContain('justify-content: flex-start !important');
    expect(swipeSheetRuleMatch![0]).not.toContain('justify-content: space-between !important');
    expect(out).toContain('.swipe-invoice-sheet .footer-sign-row');
    expect(out).toContain('margin-top: auto !important');
    expect(out).toContain('p:not([style*="margin"])');
    expect(out).toContain('p:empty { display: none !important; margin: 0 !important; }');
  });

  it('produces clean structured PDFKit fallback with embedded logos and without Document Printout or orphaned SCAN TO PAY', async () => {
    const rendered = `<!DOCTYPE html><html><head><title>Document Printout</title></head><body>
      <img src="/ak-millet-snacks-logo.png" alt="Logo" />
      <div class="bank-qr-col"><img src="" alt="QR"/><span>SCAN TO PAY</span></div>
      <h3>INVOICE</h3>
      <table>
        <thead><tr><th>#</th><th>Item</th><th>Amount</th></tr></thead>
        <tbody><tr><td>1</td><td>Murukku 250g</td><td>₹210.00</td></tr></tbody>
      </table>
      <p>Net total: ₹210.00</p>
    </body></html>`;

    const res = await generatePdfResult(rendered, {
      documentNumber: 'INV-2026-0001',
      companyName: 'AK MILLET SNACKS',
    });

    expect(res.renderer).toBe('pdfkit-fallback');
    expect(res.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    const latin = res.buffer.toString('latin1');
    expect(latin).not.toContain('Document Printout');
    expect(latin).not.toContain('  |  ');
    expect(latin).not.toContain('SCAN TO PAY');
    expect(latin).toContain('/Subtype /Image');
  });

  it('resolves outer line-items container and zeroes outer/inner margins and adjacent empty spacer paragraphs', () => {
    const root = new SpacingMockEl('div');
    const headerTable = new SpacingMockEl('table', { 'data-block': 'table' });
    const emptyBrP = new SpacingMockEl('p', {}, {}, '\u00a0');
    const orphanLinesP = new SpacingMockEl('p', {}, {}, '{{#lines}} {{/lines}}');

    const lineItemsDiv = new SpacingMockEl(
      'div',
      { 'data-block': 'line-items', 'data-line-items': 'true' },
      { marginTop: '16px', marginBottom: '16px' }
    );
    const innerTable = new SpacingMockEl(
      'table',
      { 'data-block': 'table', 'data-line-items': 'true' },
      { marginBottom: '20px' }
    );
    const cell = new SpacingMockEl('td', { id: 'li-cell' }, {}, 'Item');
    innerTable.append(cell);
    const totals = new SpacingMockEl(
      'div',
      { 'data-block': 'totals' },
      { marginTop: '16px', marginBottom: '24px' }
    );
    lineItemsDiv.append(innerTable, totals);

    const trailingEmptyP = new SpacingMockEl('p', {}, {}, '   ');
    const footerTable = new SpacingMockEl('table', { 'data-block': 'table' });
    root.append(headerTable, emptyBrP, orphanLinesP, lineItemsDiv, trailingEmptyP, footerTable);

    const resolved = resolveSpacingTargetBlock(cell as unknown as HTMLElement);
    expect(resolved?.getAttribute('data-block')).toBe('line-items');
    expect(isEmptySpacerParagraph(emptyBrP as unknown as Element)).toBe(true);
    expect(isEmptySpacerParagraph(orphanLinesP as unknown as Element)).toBe(true);

    applyVerticalSpacingToBlock(resolved!, 0, 0);

    expect(lineItemsDiv.style.marginTop).toBe('0px');
    expect(lineItemsDiv.style.marginBottom).toBe('0px');
    expect(lineItemsDiv.getAttribute('data-space-before')).toBe('0');
    expect(lineItemsDiv.getAttribute('data-space-after')).toBe('0');
    expect(innerTable.style.marginBottom).toBe('0px');
    expect(totals.style.marginTop).toBe('0px');
    expect(totals.style.marginBottom).toBe('0px');
    expect(root.querySelectorAll('p').length).toBe(0);
  });

  it('prepares client PDF capture HTML with preview geometry and wires X-Pdf-Renderer fallback handling', () => {
    const geom = resolvePdfPageGeometry('A4', 'PORTRAIT');
    expect(geom.widthMm).toBe(210);
    expect(geom.cssWidthPx).toBe(794);

    const html = prepareHtmlForClientPdfCapture('<div class="swipe-invoice-sheet"><p>Test</p></div>', {
      pageSize: 'A4',
      orientation: 'PORTRAIT',
    });
    expect(html).toContain('justify-content: flex-start !important');
    expect(html).toContain('p:not([style*="margin"])');

    const docsSrc = fs.readFileSync(path.resolve('server/routes/documents.js'), 'utf8');
    const modalSrc = fs.readFileSync(path.resolve('src/components/common/InvoicePreviewModal.tsx'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve('src/components/views/RichDocumentEditor.tsx'), 'utf8');

    expect(docsSrc).toContain('X-Pdf-Renderer');
    expect(docsSrc).toContain('inlineHtmlAssetsForPdf');
    expect(modalSrc).toContain('downloadGeneratedDocumentPdf');
    expect(modalSrc).toContain('justify-content: flex-start !important');
    expect(editorSrc).toContain('Space Before Table');
    expect(editorSrc).toContain('Space After Table');
  });

  it('omits empty address and GSTIN labels while preserving non-empty address and GSTIN', () => {
    const templateHtml = `
      <table><tbody><tr>
        <td>
          <p>\${company.legal_name}</p>
          <p>\${company.address_line1}, \${company.city}</p>
          <p><strong>GSTIN:</strong> \${company.gstin}</p>
        </td>
        <td>
          <p><strong>Customer Details:</strong></p>
          <p>\${customers.customer_name}</p>
          <p>\${customers.address}</p>
          <p>GSTIN: \${customers.gstin}</p>
        </td>
        <td>
          <div>Customer Details:<br>\${customers.customer_name}<br>\${customers.address}<br>GSTIN: \${customers.gstin}</div>
          <p>\${customers.customer_name} | \${customers.address} | GSTIN: \${customers.gstin} | Ph: \${customers.phone}</p>
        </td>
      </tr></tbody></table>
    `;

    const blankCompiled = compileTemplateHtml(templateHtml, '', {
      company: {
        legal_name: 'AK MILLET SNACKS',
        address_line1: '306B, Green lakes apartment',
        city: 'Urapakkam',
        gstin: '',
      },
      customers: {
        customer_name: 'bakesh',
        address: '',
        gstin: '',
        phone: '9876543210',
      },
    });

    expect(blankCompiled).toContain('bakesh');
    expect(blankCompiled).toContain('Ph: 9876543210');
    expect(blankCompiled).not.toContain('Address not specified');
    expect(blankCompiled).not.toContain('GSTIN:');
    expect(blankCompiled).not.toContain('|  |');
    expect(blankCompiled).not.toContain('<br><br>');

    const filledCompiled = compileTemplateHtml(templateHtml, '', {
      company: {
        legal_name: 'AK MILLET SNACKS',
        address_line1: '306B, Green lakes apartment',
        city: 'Urapakkam',
        gstin: '33AABCA1234F1Z8',
      },
      customers: {
        customer_name: 'bakesh',
        address: '42 Gandhi Road, Chennai',
        gstin: '33AABCU9999K1Z2',
        phone: '',
      },
    });

    expect(filledCompiled).toContain('42 Gandhi Road, Chennai');
    expect(filledCompiled).toContain('GSTIN: 33AABCU9999K1Z2');
    expect(filledCompiled).toContain('<strong>GSTIN:</strong> 33AABCA1234F1Z8');
  });
});

async function invokeApp(app: any, method: string, url: string, { body, headers = {} }: any = {}) {
  const normalizedHeaders: Record<string, string> = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = String(v);
  }
  const req: any = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: normalizedHeaders,
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };
  let statusCode = 200;
  const responseHeaders: Record<string, string> = {};
  return new Promise<{ status: number; headers: Record<string, string>; body: any }>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: string) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data: any) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      end(data: any) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
    };
    app.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Invoice Preview & Document Generation API - Empty Address and GSTIN', () => {
  let db: any;
  let app: any;
  let token = '';
  let emptyCustomerInvoiceId = '';

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await invokeApp(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = login.body.data.token;

    // Create a customer without address or GSTIN
    const custRes = await invokeApp(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        displayName: 'bakesh',
        billingAddress: '',
        shippingAddress: '',
        gstin: '',
      },
    });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id;

    // Create an invoice for that customer
    const invRes = await invokeApp(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        customerId,
        customerName: 'bakesh',
        placeOfSupply: '33-Tamil Nadu',
        items: [
          { name: 'Millet Laddu', quantity: 1, unitPrice: 200, unit: 'BOX', taxRate: 5 },
        ],
      },
    });
    expect(invRes.status).toBe(201);
    emptyCustomerInvoiceId = invRes.body.data.id;

    // Clear company GSTIN to verify company GSTIN label is also omitted when blank
    await db.query(`UPDATE company_gst_profiles SET gstin = NULL`);
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('shows only customer name and omits empty GSTIN in preview and generate endpoints', async () => {
    const previewRes = await invokeApp(app, 'POST', '/api/v1/templates/default/preview', {
      headers: { Authorization: `Bearer ${token}` },
      body: { entityId: emptyCustomerInvoiceId, moduleApiName: 'invoices' },
    });
    expect(previewRes.status).toBe(200);
    const previewHtml = previewRes.body.data.html || previewRes.body.data.rendered_html;
    expect(previewHtml).toContain('bakesh');
    expect(previewHtml).not.toContain('Address not specified');
    expect(previewHtml).not.toContain('GSTIN:');
    expect(previewHtml).not.toContain('33AABCA1234F1Z8');

    const genRes = await invokeApp(app, 'POST', '/api/v1/documents/generate', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        entityId: emptyCustomerInvoiceId,
        documentNumber: 'INV-NO-ADDR-001',
        moduleApiName: 'invoices',
        outputFormat: 'html',
      },
    });
    expect([200, 201]).toContain(genRes.status);
    const genHtml = genRes.body.data.renderedHtml || genRes.body.data.html;
    expect(genHtml).toContain('bakesh');
    expect(genHtml).not.toContain('Address not specified');
    expect(genHtml).not.toContain('GSTIN:');
    expect(genHtml).not.toContain('33AABCA1234F1Z8');
  });
});
