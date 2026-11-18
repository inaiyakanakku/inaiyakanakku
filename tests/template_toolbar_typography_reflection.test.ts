import { describe, it, expect } from 'vitest';
import {
  extractFontFamilyFromElement,
  extractFontSizePtFromElement,
  extractTextAlignFromElement,
  resolveCssFontFamily,
  parseFontSizePt,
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

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  removeAttribute(name: string) {
    delete this.attributes[name];
  }

  closest(selector: string): MockElem | null {
    let curr: MockElem | null = this;
    const cleanSel = selector.toLowerCase();
    while (curr) {
      if (cleanSel.includes('style*=') && curr.getAttribute('style')) {
        const prop = cleanSel.match(/style\*="([^"]+)"/)?.[1];
        if (prop && (curr.getAttribute('style') || '').toLowerCase().includes(prop.toLowerCase())) {
          return curr;
        }
      }
      if (cleanSel.includes(curr.tagName.toLowerCase())) {
        return curr;
      }
      curr = curr.parentElement;
    }
    return null;
  }

  contains(node: any): boolean {
    if (!node) return false;
    if (node === this) return true;
    let curr = node.parentNode || node.parentElement;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentNode || curr.parentElement;
    }
    return false;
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
}

describe('Template Toolbar Typography Reflection & Selection Synchronization', () => {
  it('extracts Font Family from direct inline styles', () => {
    const el = new MockElem('span');
    el.style.fontFamily = "'Plus Jakarta Sans', sans-serif";
    const detected = extractFontFamilyFromElement(el as any);
    expect(detected).toBe('Plus Jakarta Sans');
  });

  it('extracts Font Family from ancestor element', () => {
    const parent = new MockElem('div');
    parent.setAttribute('style', "font-family: 'Outfit', sans-serif;");
    parent.style.fontFamily = "'Outfit', sans-serif";

    const child = new MockElem('span');
    parent.appendChild(child);

    const detected = extractFontFamilyFromElement(child as any);
    expect(detected).toBe('Outfit');
  });

  it('extracts Font Size in points from inline pt and px styles', () => {
    const elPt = new MockElem('span');
    elPt.style.fontSize = '14pt';
    expect(extractFontSizePtFromElement(elPt as any)).toBe(14);

    const elPx = new MockElem('span');
    elPx.style.fontSize = '16px';
    // 16px * 0.75 = 12pt
    expect(extractFontSizePtFromElement(elPx as any)).toBe(12);

    const elHeadingPx = new MockElem('h1');
    elHeadingPx.style.fontSize = '32px';
    // 32px * 0.75 = 24pt
    expect(extractFontSizePtFromElement(elHeadingPx as any)).toBe(24);
  });

  it('extracts Text Alignment from direct and ancestor styles and attributes', () => {
    const elCenter = new MockElem('p');
    elCenter.style.textAlign = 'center';
    expect(extractTextAlignFromElement(elCenter as any)).toBe('center');

    const elRight = new MockElem('td');
    elRight.setAttribute('align', 'right');
    expect(extractTextAlignFromElement(elRight as any)).toBe('right');

    const parent = new MockElem('div');
    parent.setAttribute('style', 'text-align: justify;');
    parent.style.textAlign = 'justify';
    const child = new MockElem('span');
    parent.appendChild(child);
    expect(extractTextAlignFromElement(child as any)).toBe('justify');

    const elDefault = new MockElem('p');
    expect(extractTextAlignFromElement(elDefault as any)).toBe('left');
  });

  it('applies inline font-family to selected range with important priority', () => {
    const mockDoc = {
      createElement: (tag: string) => new MockElem(tag, mockDoc),
    };

    const root = new MockElem('div', mockDoc);
    const p = new MockElem('p', mockDoc);
    const text = new MockTextNode('Hello World');
    p.appendChild(text);
    root.appendChild(p);

    const range: any = {
      startContainer: text,
      startOffset: 0,
      endContainer: text,
      endOffset: 5,
      collapsed: false,
      commonAncestorContainer: text,
      setStart: (node: any, offset: number) => {
        range.startContainer = node;
        range.startOffset = offset;
      },
      setEnd: (node: any, offset: number) => {
        range.endContainer = node;
        range.endOffset = offset;
      },
      intersectsNode: () => true,
    };

    const fontStack = resolveCssFontFamily('Poppins');
    const applied = applyInlineStyleToRange(range, root as any, 'fontFamily', fontStack);
    expect(applied).toBe(true);

    const span = p.children[0];
    expect(span).toBeDefined();
    expect(span.style['font-family']).toBe(fontStack);
    expect(span.style['__priority_font-family']).toBe('important');
  });

  it('applies inline font-size to selected range with important priority', () => {
    const mockDoc = {
      createElement: (tag: string) => new MockElem(tag, mockDoc),
    };

    const root = new MockElem('div', mockDoc);
    const p = new MockElem('p', mockDoc);
    const text = new MockTextNode('Sample Product Description');
    p.appendChild(text);
    root.appendChild(p);

    const range: any = {
      startContainer: text,
      startOffset: 0,
      endContainer: text,
      endOffset: 6,
      collapsed: false,
      commonAncestorContainer: text,
      setStart: (node: any, offset: number) => {
        range.startContainer = node;
        range.startOffset = offset;
      },
      setEnd: (node: any, offset: number) => {
        range.endContainer = node;
        range.endOffset = offset;
      },
      intersectsNode: () => true,
    };

    const applied = applyInlineStyleToRange(range, root as any, 'fontSize', '15pt');
    expect(applied).toBe(true);

    const span = p.children[0];
    expect(span).toBeDefined();
    expect(span.style['font-size']).toBe('15pt');
    expect(span.style['__priority_font-size']).toBe('important');
  });
});
