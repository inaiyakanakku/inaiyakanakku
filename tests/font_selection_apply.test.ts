import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  EDITOR_FONT_GROUPS,
  resolveCssFontFamily,
  applyInlineStyleToRange,
} from '../src/components/views/RichDocumentEditor';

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
  style: Record<string, string> = {};
  childNodes: (MockElem | MockTextNode)[] = [];
  parentNode: MockElem | null = null;
  parentElement: MockElem | null = null;
  ownerDocument: any;

  constructor(tagName: string, ownerDoc?: any) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDoc;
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
  it('formats multi-word font names cleanly into CSS fallback stacks', () => {
    expect(resolveCssFontFamily('Playfair Display')).toBe("'Playfair Display', Georgia, serif");
    expect(resolveCssFontFamily('Times New Roman')).toBe("'Times New Roman', Times, serif");
    expect(resolveCssFontFamily('Fira Code')).toBe("'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace");
    expect(resolveCssFontFamily('Poppins')).toBe('Poppins, -apple-system, BlinkMacSystemFont, Arial, sans-serif');
    expect(resolveCssFontFamily('system-ui')).toContain('-apple-system');
  });

  it('loads all Google Fonts offered in EDITOR_FONT_GROUPS inside index.html', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const allFonts = EDITOR_FONT_GROUPS.flatMap((g) => g.fonts);
    expect(allFonts.length).toBe(27);
    for (const googleFont of ['Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Playfair Display', 'Merriweather', 'Fira Code', 'Roboto Mono', 'Inter']) {
      expect(html).toContain(googleFont.replace(/ /g, '+'));
    }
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
});
