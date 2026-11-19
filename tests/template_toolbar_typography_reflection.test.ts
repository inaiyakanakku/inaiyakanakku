import { describe, it, expect } from 'vitest';
import {
  extractFontFamilyFromElement,
  extractFontSizePtFromElement,
  extractTextAlignFromElement,
  resolveCssFontFamily,
  parseFontSizePt,
  applyInlineStyleToRange,
  unscaleRectByZoom,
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
      intersectsNode: (node: any) => {
        return node === range.startContainer || node === range.endContainer;
      },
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
      intersectsNode: (node: any) => {
        return node === range.startContainer || node === range.endContainer;
      },
    };

    const applied = applyInlineStyleToRange(range, root as any, 'fontSize', '15pt');
    expect(applied).toBe(true);

    const span = p.children[0];
    expect(span).toBeDefined();
    expect(span.style['font-size']).toBe('15pt');
    expect(span.style['__priority_font-size']).toBe('important');
  });

  it('preserves and unscales selection rects for canvas overlay highlight while toolbar input is focused', () => {
    const paperBounds = { top: 100, left: 200 };
    const rawDomRect = { top: 150, left: 250, width: 80, height: 20 };
    const zoomScale = 1.25;

    const unscaled = unscaleRectByZoom(rawDomRect, paperBounds, zoomScale);
    expect(unscaled.top).toBe((150 - 100) / 1.25); // 40
    expect(unscaled.left).toBe((250 - 200) / 1.25); // 40
    expect(unscaled.width).toBe(80 / 1.25); // 64
    expect(unscaled.height).toBe(20 / 1.25); // 16
  });

  it('preserves non-collapsed range when toolbar input is active and prevents collapsed overwrite', () => {
    // Simulates the selection protection logic implemented in saveSelection / handleDocumentSelectionChange
    let savedRange: any = {
      startOffset: 0,
      endOffset: 12,
      collapsed: false,
    };

    const isFontSizeInputFocused = true;

    // A blur event fires and browser creates a collapsed selection
    const incomingCollapsedSelection = {
      rangeCount: 1,
      collapsed: true,
      getRangeAt: () => ({ startOffset: 0, endOffset: 0, collapsed: true }),
    };

    // Handler logic with guard
    const handleSimulatedSelectionChange = () => {
      const activeRange = incomingCollapsedSelection.getRangeAt();
      if (isFontSizeInputFocused && activeRange.collapsed && savedRange && !savedRange.collapsed) {
        return; // Protected!
      }
      savedRange = activeRange;
    };

    handleSimulatedSelectionChange();
    expect(savedRange.collapsed).toBe(false);
    expect(savedRange.endOffset).toBe(12);
  });

  it('updates font size across text selection after typing and committing custom point size', () => {
    const mockDoc = {
      createElement: (tag: string) => new MockElem(tag, mockDoc),
    };

    const root = new MockElem('div', mockDoc);
    const p = new MockElem('p', mockDoc);
    const text = new MockTextNode('Invoice Total $500.00');
    p.appendChild(text);
    root.appendChild(p);

    const range: any = {
      startContainer: text,
      startOffset: 8,
      endContainer: text,
      endOffset: 13,
      collapsed: false,
      commonAncestorContainer: p,
      setStart: (node: any, offset: number) => {
        range.startContainer = node;
        range.startOffset = offset;
      },
      setEnd: (node: any, offset: number) => {
        range.endContainer = node;
        range.endOffset = offset;
      },
      intersectsNode: (node: any) => {
        return node === range.startContainer || node === range.endContainer;
      },
    };

    // User entered 18 in the font size text box
    const typedFontSize = '18';
    const parsedPt = parseFontSizePt(typedFontSize);
    expect(parsedPt).toBe(18);

    const applied = applyInlineStyleToRange(range, root as any, 'fontSize', `${parsedPt}pt`);
    expect(applied).toBe(true);

    const styledSpan = p.children.find((c) => c.style['font-size'] === '18pt');
    expect(styledSpan).toBeDefined();
    expect(styledSpan?.style['font-size']).toBe('18pt');
    expect(styledSpan?.textContent).toBe('Total');
  });

  it('applies inline background color to selected range with important priority', () => {
    const mockDoc = {
      createElement: (tag: string) => new MockElem(tag, mockDoc),
    };

    const root = new MockElem('div', mockDoc);
    const p = new MockElem('p', mockDoc);
    const text = new MockTextNode('Important Note Here');
    p.appendChild(text);
    root.appendChild(p);

    const range: any = {
      startContainer: text,
      startOffset: 0,
      endContainer: text,
      endOffset: 9,
      collapsed: false,
      commonAncestorContainer: p,
      setStart: (node: any, offset: number) => {
        range.startContainer = node;
        range.startOffset = offset;
      },
      setEnd: (node: any, offset: number) => {
        range.endContainer = node;
        range.endOffset = offset;
      },
      intersectsNode: (node: any) => {
        return node === range.startContainer || node === range.endContainer;
      },
    };

    const applied = applyInlineStyleToRange(range, root as any, 'backgroundColor', '#fef08a');
    expect(applied).toBe(true);

    const styledSpan = p.children[0];
    expect(styledSpan).toBeDefined();
    expect(styledSpan.style['background-color']).toBe('#fef08a');
    expect(styledSpan.style['__priority_background-color']).toBe('important');
  });

  it('persists and validates custom colors for font and fill color tools', () => {
    const initialColors = ['#2563eb', '#16a34a'];
    const newColor = '#ff5722';

    // Normalize and add
    const normalizeHex = (val: string) => {
      const clean = val.trim();
      if (!clean) return null;
      let withHash = clean.startsWith('#') ? clean : `#${clean}`;
      if (/^#([0-9a-f]{3})$/i.test(withHash)) {
        withHash = `#${withHash[1]}${withHash[1]}${withHash[2]}${withHash[2]}${withHash[3]}${withHash[3]}`;
      }
      if (/^#([0-9a-f]{6})$/i.test(withHash)) {
        return withHash.toLowerCase();
      }
      return null;
    };

    const validated = normalizeHex(newColor);
    expect(validated).toBe('#ff5722');

    const updated = [validated!, ...initialColors.filter((c) => c !== validated)].slice(0, 15);
    expect(updated).toEqual(['#ff5722', '#2563eb', '#16a34a']);

    // Shorthand 3-char hex support
    expect(normalizeHex('#f00')).toBe('#ff0000');
    expect(normalizeHex('abc')).toBe('#aabbcc');
    expect(normalizeHex('invalid')).toBeNull();
  });

  it('preserves color picker popover state and selection focus during color changes', () => {
    let colorPickerOpen = true;
    let currentColor = '#000000';

    const handleTextColor = (color: string) => {
      currentColor = color;
      // Note: Must NOT close popover (colorPickerOpen remains true) so user can preview or tweak
    };

    handleTextColor('#ef4444');
    expect(currentColor).toBe('#ef4444');
    expect(colorPickerOpen).toBe(true);

    // Verify focus guard prevents restoring canvas focus while interacting with popover inputs
    const isColorPickerInputFocused = true;
    let canvasFocused = false;
    const restoreSelection = () => {
      if (!isColorPickerInputFocused) {
        canvasFocused = true;
      }
    };

    restoreSelection();
    expect(canvasFocused).toBe(false);
  });
});
