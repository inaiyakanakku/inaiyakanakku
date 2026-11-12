import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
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

    expect(out).toContain('justify-content: flex-start !important');
    expect(out).not.toContain('justify-content: space-between !important');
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
});
