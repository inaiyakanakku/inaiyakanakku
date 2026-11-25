import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  EDITOR_FONT_GROUPS,
  EDITOR_FONT_PRESET_SIZES,
  resolveCssFontFamily,
  parseFontSizePt,
  mapPtToExecCommandLevel,
  applyInlineStyleToRange,
} from '../src/components/views/RichDocumentEditor';
import { buildEmbeddedTemplateFontCss, prepareHtmlForPdf } from '../server/services/documentEngine.js';

class MockTextNode {
  nodeType = 3;
  data: string;
  parentNode: MockElem | null = null;
  parentElement: MockElem | null = null;

  constructor(text: string) {
    this.data = text;
  }

  get textContent(): string {
    return this.data;
  }

  set textContent(v: string) {
    this.data = v;
  }

  get childNodes(): MockElem[] {
    return [];
  }

  splitText(offset: number): MockTextNode {
    const tail = new MockTextNode(this.data.slice(offset));
    this.data = this.data.slice(0, offset);
    if (this.parentNode) {
      const idx = this.parentNode.childNodes.indexOf(this);
      this.parentNode.insertBefore(tail, this.parentNode.childNodes[idx + 1] || null);
    }
    return tail;
  }
}

class MockElem {
  nodeType = 1;
  tagName: string;
  attributes: Record<string, string> = {};
  style: any = {};
  childNodes: (MockElem | MockTextNode)[] = [];
  parentNode: MockElem | null = null;
  parentElement: MockElem | null = null;
  ownerDocument: any;

  constructor(tagName: string, ownerDoc?: any) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDoc;
    Object.defineProperty(this.style, 'setProperty', {
      value: (prop: string, val: string, priority?: string) => {
        this.style[prop] = val;
        if (priority) {
          this.style[`__priority_${prop}`] = priority;
        }
      },
      writable: true,
      enumerable: false,
    });
  }

  get children(): MockElem[] {
    return this.childNodes.filter((c): c is MockElem => c.nodeType === 1);
  }

  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join('');
  }

  appendChild<T extends MockElem | MockTextNode>(child: T): T {
    if (child.parentNode) {
      child.parentNode.childNodes = child.parentNode.childNodes.filter((n) => n !== child);
    }
    child.parentNode = this;
    child.parentElement = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends MockElem | MockTextNode>(newChild: T, refChild: MockElem | MockTextNode | null): T {
    if (newChild.parentNode) {
      newChild.parentNode.childNodes = newChild.parentNode.childNodes.filter((n) => n !== newChild);
    }
    newChild.parentNode = this;
    newChild.parentElement = this;
    if (!refChild) {
      this.childNodes.push(newChild);
      return newChild;
    }
    const idx = this.childNodes.indexOf(refChild);
    if (idx === -1) this.childNodes.push(newChild);
    else this.childNodes.splice(idx, 0, newChild);
    return newChild;
  }

  contains(other: any): boolean {
    let curr = other;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentNode;
    }
    return false;
  }

  getAttribute(k: string): string | null {
    return k in this.attributes ? this.attributes[k] : null;
  }

  hasAttribute(k: string): boolean {
    return k in this.attributes;
  }

  removeAttribute(k: string): void {
    delete this.attributes[k];
  }

  closest(selector: string): MockElem | null {
    const matchCEFalse = selector.includes('contenteditable="false"');
    let curr: MockElem | null = this;
    while (curr) {
      if (matchCEFalse && curr.getAttribute('contenteditable') === 'false') return curr;
      curr = curr.parentElement;
    }
    return null;
  }
}

describe('Toolbar Font Family & Inline Selection Formatting', () => {
  it('formats multi-word font names cleanly into CSS fallback stacks and metric aliases', () => {
    expect(resolveCssFontFamily('Playfair Display')).toBe("'Playfair Display', Georgia, serif");
    expect(resolveCssFontFamily('Times New Roman')).toBe("'Times New Roman', 'Tinos', Times, serif");
    expect(resolveCssFontFamily('IBM Plex Mono')).toBe("'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace");
    expect(resolveCssFontFamily('Poppins')).toBe('Poppins, -apple-system, BlinkMacSystemFont, Arial, sans-serif');
    expect(resolveCssFontFamily('Calibri')).toBe("Calibri, 'Carlito', Arial, sans-serif");
    expect(resolveCssFontFamily('Cambria')).toBe("Cambria, 'Caladea', Georgia, serif");
    expect(resolveCssFontFamily('Aptos')).toBe("'Aptos', 'Inter', Calibri, -apple-system, BlinkMacSystemFont, sans-serif");
    expect(resolveCssFontFamily('Garamond')).toBe("'EB Garamond', Garamond, Georgia, serif");
  });

  it('loads all 30 curated Template Editor fonts inside index.html and local public/fonts assets', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const localFontCss = fs.readFileSync(path.resolve(process.cwd(), 'public/fonts/template-fonts.css'), 'utf8');
    const allFonts = EDITOR_FONT_GROUPS.flatMap((g) => g.fonts);
    expect(allFonts.length).toBe(30);
    expect(EDITOR_FONT_GROUPS.map((g) => g.fonts.length)).toEqual([15, 8, 4, 3]);
    expect(html).toContain('/fonts/template-fonts.css');
    for (const googleFont of [
      'Inter',
      'Roboto',
      'Open Sans',
      'Lato',
      'Source Sans 3',
      'IBM Plex Sans',
      'Noto Sans',
      'Merriweather',
      'Lora',
      'Playfair Display',
      'Libre Baskerville',
      'Poppins',
      'Montserrat',
      'Manrope',
      'Raleway',
      'IBM Plex Mono',
      'Roboto Mono',
    ]) {
      expect(html).toContain(googleFont.replace(/ /g, '+'));
      expect(localFontCss).toContain(`font-family: '${googleFont}'`);
    }
    expect(localFontCss).toContain("font-family: 'Calibri'");
    expect(localFontCss).toContain("font-family: 'Cambria'");
    expect(localFontCss).toContain("font-family: 'Garamond'");
  });

  it('splits partial text selections and wraps only the highlighted text in an inline font-family span', () => {
    const doc = {
      createElement: (tag: string) => new MockElem(tag, doc),
    };
    const root = new MockElem('div', doc);
    const p = new MockElem('p', doc);
    const text = new MockTextNode('Hello Invoice World');
    p.appendChild(text);
    root.appendChild(p);

    const range: any = {
      collapsed: false,
      startContainer: text,
      startOffset: 6,
      endContainer: text,
      endOffset: 13, // "Invoice"
      commonAncestorContainer: text,
      setStart: (n: any, o: number) => {
        range.startContainer = n;
        range.startOffset = o;
        range.commonAncestorContainer = n;
      },
      setEnd: (n: any, o: number) => {
        range.endContainer = n;
        range.endOffset = o;
      },
    };

    const fontStack = resolveCssFontFamily('Playfair Display');
    const ok = applyInlineStyleToRange(range as Range, root as unknown as HTMLElement, 'fontFamily', fontStack);

    expect(ok).toBe(true);
    expect(p.childNodes.length).toBe(3);
    expect((p.childNodes[0] as MockTextNode).data).toBe('Hello ');
    const styledSpan = p.childNodes[1] as MockElem;
    expect(styledSpan.tagName).toBe('SPAN');
    expect(styledSpan.style.fontFamily).toBe("'Playfair Display', Georgia, serif");
    expect(styledSpan.textContent).toBe('Invoice');
    expect((p.childNodes[2] as MockTextNode).data).toBe(' World');
  });

  it('reuses existing single-child span in-place and skips non-editable placeholder nodes', () => {
    const doc = {
      createElement: (tag: string) => new MockElem(tag, doc),
    };
    const root = new MockElem('div', doc);
    const td = new MockElem('td', doc);
    const span = new MockElem('span', doc);
    span.style.fontFamily = 'Arial';
    const text = new MockTextNode('GSTIN Total');
    span.appendChild(text);

    const badge = new MockElem('div', doc);
    badge.attributes['contenteditable'] = 'false';
    badge.appendChild(new MockTextNode('+'));

    td.appendChild(span);
    td.appendChild(badge);
    root.appendChild(td);

    const range: any = {
      collapsed: false,
      startContainer: text,
      startOffset: 0,
      endContainer: text,
      endOffset: 11,
      commonAncestorContainer: td,
      comparePoint: (node: MockTextNode) => (node === text ? 0 : -1),
      setStart: (n: any, o: number) => {
        range.startContainer = n;
        range.startOffset = o;
      },
      setEnd: (n: any, o: number) => {
        range.endContainer = n;
        range.endOffset = o;
      },
    };

    const ok = applyInlineStyleToRange(range as Range, root as unknown as HTMLElement, 'fontSize', '14pt');
    expect(ok).toBe(true);
    expect(span.style.fontSize).toBe('14pt');
    expect(span.style.fontFamily).toBe('Arial');
    expect(badge.children.length).toBe(0);
  });

  it('applies font-family to selected text inside a table column value (e.g. td) and preserves it with important priority', () => {
    const doc = {
      createElement: (tag: string) => new MockElem(tag, doc),
    };
    const root = new MockElem('div', doc);
    const table = new MockElem('table', doc);
    const tbody = new MockElem('tbody', doc);
    const tr = new MockElem('tr', doc);
    const td = new MockElem('td', doc);
    const textNode = new MockTextNode('murukku');

    td.appendChild(textNode);
    tr.appendChild(td);
    tbody.appendChild(tr);
    table.appendChild(tbody);
    root.appendChild(table);

    const range: any = {
      collapsed: false,
      startContainer: textNode,
      startOffset: 0,
      endContainer: textNode,
      endOffset: 7,
      commonAncestorContainer: textNode,
      intersectsNode: (node: any) => node === textNode,
      setStart: (n: any, o: number) => {
        range.startContainer = n;
        range.startOffset = o;
      },
      setEnd: (n: any, o: number) => {
        range.endContainer = n;
        range.endOffset = o;
      },
    };

    const outfitStack = resolveCssFontFamily('Outfit');
    const applied = applyInlineStyleToRange(range as Range, root as unknown as HTMLElement, 'fontFamily', outfitStack);

    expect(applied).toBe(true);
    expect(td.childNodes.length).toBe(1);
    const spanWrapper = td.childNodes[0] as MockElem;
    expect(spanWrapper.tagName).toBe('SPAN');
    expect(spanWrapper.style.fontFamily).toBe(outfitStack);
    expect(spanWrapper.style['__priority_font-family']).toBe('important');
    expect(spanWrapper.textContent).toBe('murukku');
  });

  it('verifies layro.css does not override canvas or inline font-family styles with !important', () => {
    const cssPath = path.resolve(process.cwd(), 'src/styles/layro.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Ensure [data-font="..."] selectors do not use !important to force fonts over canvas
    const fontSection = css.match(/\[data-font="inter"\][\s\S]*?\[data-font="arial"\][^}]+}/)?.[0] || '';
    expect(fontSection).not.toContain('!important');

    // Ensure canvas paper and contenteditable are protected
    expect(fontSection).toContain('[data-canvas-paper]');
    expect(fontSection).toContain('[contenteditable]');
    expect(fontSection).toContain('[style*="font-family"]');
  });

  it('parses user-entered custom font size numbers cleanly and handles odd and decimal numbers', () => {
    expect(parseFontSizePt(11)).toBe(11);
    expect(parseFontSizePt('11')).toBe(11);
    expect(parseFontSizePt('11 pt')).toBe(11);
    expect(parseFontSizePt('13pt')).toBe(13);
    expect(parseFontSizePt('15 px')).toBe(15);
    expect(parseFontSizePt('10.5')).toBe(10.5);
    expect(parseFontSizePt(' 17 pt ')).toBe(17);
    expect(parseFontSizePt('0')).toBe(null);
    expect(parseFontSizePt('-5')).toBe(null);
    expect(parseFontSizePt('abc')).toBe(null);
    expect(parseFontSizePt(null)).toBe(null);
    expect(parseFontSizePt(250)).toBe(null);
  });

  it('provides preset sizes including odd and even numbers (7, 9, 11, 13, 15 pt)', () => {
    expect(EDITOR_FONT_PRESET_SIZES).toContain('7 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('9 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('11 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('13 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('15 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('12 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('14 pt');
    expect(EDITOR_FONT_PRESET_SIZES).toContain('16 pt');
  });

  it('maps numeric pt sizes to legacy execCommand level appropriately', () => {
    expect(mapPtToExecCommandLevel(8)).toBe('1');
    expect(mapPtToExecCommandLevel(10)).toBe('2');
    expect(mapPtToExecCommandLevel(11)).toBe('3');
    expect(mapPtToExecCommandLevel(12)).toBe('3');
    expect(mapPtToExecCommandLevel(13)).toBe('4');
    expect(mapPtToExecCommandLevel(15)).toBe('5');
    expect(mapPtToExecCommandLevel(20)).toBe('6');
    expect(mapPtToExecCommandLevel(32)).toBe('7');
  });

  it('applies custom user-entered odd font size (e.g. 11pt, 13pt) to selected text inside a table column', () => {
    const doc = {
      createElement: (tag: string) => new MockElem(tag, doc),
    };
    const root = new MockElem('div', doc);
    const table = new MockElem('table', doc);
    const tbody = new MockElem('tbody', doc);
    const tr = new MockElem('tr', doc);
    const td = new MockElem('td', doc);
    const fontTag = new MockElem('font', doc);
    fontTag.attributes['size'] = '2';
    const textNode = new MockTextNode('Adhirasam 250g');

    fontTag.appendChild(textNode);
    td.appendChild(fontTag);
    tr.appendChild(td);
    tbody.appendChild(tr);
    table.appendChild(tbody);
    root.appendChild(table);

    const range: any = {
      collapsed: false,
      startContainer: textNode,
      startOffset: 0,
      endContainer: textNode,
      endOffset: 14,
      commonAncestorContainer: textNode,
      intersectsNode: (node: any) => node === textNode,
      setStart: (n: any, o: number) => {
        range.startContainer = n;
        range.startOffset = o;
      },
      setEnd: (n: any, o: number) => {
        range.endContainer = n;
        range.endOffset = o;
      },
    };

    const applied = applyInlineStyleToRange(range as Range, root as unknown as HTMLElement, 'fontSize', '13pt');

    expect(applied).toBe(true);
    expect(fontTag.hasAttribute('size')).toBe(false);
    expect(fontTag.childNodes.length).toBe(1);
    const span = fontTag.childNodes[0] as MockElem;
    expect(span.tagName).toBe('SPAN');
    expect(span.style.fontSize).toBe('13pt');
    expect(span.style['__priority_font-size']).toBe('important');
    expect(span.textContent).toBe('Adhirasam 250g');
  });

  it('embeds offline TrueType @font-face rules in server PDF HTML for matched template fonts and aliases', () => {
    const cssStyle = buildEmbeddedTemplateFontCss('<div style="font-family: Lora, serif;">Invoice</div><code style="font-family: \'IBM Plex Mono\', monospace;">INV-001</code><p style="font-family: Calibri, sans-serif;">Notes</p>');
    expect(cssStyle).toContain("font-family: 'Lora'");
    expect(cssStyle).toContain("font-family: 'IBM Plex Mono'");
    expect(cssStyle).toContain("font-family: 'Carlito'");
    expect(cssStyle).toContain("font-family: 'Calibri'");
    expect(cssStyle).toContain('data:font/ttf;base64,');

    const pdfDoc = prepareHtmlForPdf('<style>body { font-family: "Manrope", sans-serif; }</style><div>Invoice Body</div>');
    expect(pdfDoc).toContain('<style id="antigravity-embedded-fonts">');
    expect(pdfDoc).toContain("font-family: 'Manrope'");
  });
});
