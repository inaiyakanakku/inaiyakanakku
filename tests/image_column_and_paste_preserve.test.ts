import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  hasCellNonPlaceholderContent,
  hasNonPlaceholderContent,
  normalizeRangeToPreserveImages,
  resolveImagePlaceholderTarget,
  replaceImagePlaceholderNode,
  findEnclosingMediaNode,
  findEnclosingColumnContainer,
} from '../src/components/views/RichDocumentEditor';

class DomMockNode {
  nodeType: number = 1;
  tagName: string;
  attributes: Record<string, string> = {};
  children: DomMockNode[] = [];
  childNodes: DomMockNode[] = [];
  parentNode: DomMockNode | null = null;
  parentElement: DomMockNode | null = null;
  private _text: string = '';

  constructor(tagName: string, attrs: Record<string, string> = {}, text: string = '') {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this._text = text;
  }

  get textContent(): string {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }

  set textContent(v: string) {
    this._text = v;
  }

  appendChild(child: DomMockNode): DomMockNode {
    child.parentNode = this;
    child.parentElement = this;
    this.children.push(child);
    this.childNodes.push(child);
    return child;
  }

  replaceChild(newChild: DomMockNode, oldChild: DomMockNode): DomMockNode {
    const idx = this.children.indexOf(oldChild);
    if (idx === -1) throw new Error('Child not found');
    newChild.parentNode = this;
    newChild.parentElement = this;
    oldChild.parentNode = null;
    oldChild.parentElement = null;
    this.children[idx] = newChild;
    const cnIdx = this.childNodes.indexOf(oldChild);
    if (cnIdx !== -1) this.childNodes[cnIdx] = newChild;
    return oldChild;
  }

  remove(): void {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode.childNodes = this.parentNode.childNodes.filter((c) => c !== this);
    this.parentNode = null;
    this.parentElement = null;
  }

  cloneNode(deep?: boolean): DomMockNode {
    const cloned = new DomMockNode(this.tagName, { ...this.attributes }, this._text);
    if (deep) {
      for (const child of this.children) {
        cloned.appendChild(child.cloneNode(true));
      }
    }
    return cloned;
  }

  getAttribute(name: string): string | null {
    return name in this.attributes ? this.attributes[name] : null;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  private matchesSelectorPart(sel: string): boolean {
    const s = sel.trim();
    const attrMatch = s.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
    if (attrMatch) {
      const [, attr, val] = attrMatch;
      return val !== undefined ? this.getAttribute(attr) === val : this.hasAttribute(attr);
    }
    return this.tagName.toLowerCase() === s.toLowerCase();
  }

  matchesSelector(selectorList: string): boolean {
    return selectorList.split(',').some((s) => this.matchesSelectorPart(s));
  }

  closest(selectorList: string): DomMockNode | null {
    let curr: DomMockNode | null = this;
    while (curr) {
      if (curr.matchesSelector(selectorList)) return curr;
      curr = curr.parentElement;
    }
    return null;
  }

  querySelectorAll(selectorList: string): DomMockNode[] {
    const results: DomMockNode[] = [];
    for (const child of this.children) {
      if (child.matchesSelector(selectorList)) results.push(child);
      results.push(...child.querySelectorAll(selectorList));
    }
    return results;
  }

  querySelector(selectorList: string): DomMockNode | null {
    return this.querySelectorAll(selectorList)[0] || null;
  }
}

describe('Column Image Upload & Paste Preservation', () => {
  it('detects existing images inside table cells even when textContent is empty', () => {
    const emptyCell = new DomMockNode('td', {}, 'Data 1,1');
    expect(hasCellNonPlaceholderContent(emptyCell as unknown as HTMLElement)).toBe(false);

    const uploaderOnlyCell = new DomMockNode('td');
    const uploader = new DomMockNode('div', { 'data-image-uploader': 'true' });
    uploader.appendChild(new DomMockNode('svg'));
    uploaderOnlyCell.appendChild(uploader);
    expect(hasCellNonPlaceholderContent(uploaderOnlyCell as unknown as HTMLElement)).toBe(false);

    const imageOnlyCell = new DomMockNode('td');
    imageOnlyCell.appendChild(new DomMockNode('img', { src: '/api/v1/templates/images/logo.png' }));
    expect(hasCellNonPlaceholderContent(imageOnlyCell as unknown as HTMLElement)).toBe(true);

    const imageTextCell = new DomMockNode('td');
    const imageTextBlock = new DomMockNode('div', { 'data-block': 'image-text' });
    const slot = new DomMockNode('div');
    slot.appendChild(new DomMockNode('div', { 'data-image-uploader': 'true' }));
    const contentCol = new DomMockNode('div');
    contentCol.appendChild(new DomMockNode('h3', {}, 'Heading Title'));
    contentCol.appendChild(new DomMockNode('p', {}, 'Company Address Details'));
    imageTextBlock.appendChild(slot);
    imageTextBlock.appendChild(contentCol);
    imageTextCell.appendChild(imageTextBlock);
    expect(hasCellNonPlaceholderContent(imageTextCell as unknown as HTMLElement)).toBe(true);
  });

  it('targets the uploader slot itself rather than wrapping container so sibling content survives upload', () => {
    const imageTextBlock = new DomMockNode('div', { 'data-block': 'image-text' });
    const imgSlotCol = new DomMockNode('div');
    const uploader = new DomMockNode('div', { 'data-image-uploader': 'true' });
    const plusIcon = new DomMockNode('div', { 'data-upload-trigger': 'plus' }, '+');
    uploader.appendChild(plusIcon);
    imgSlotCol.appendChild(uploader);

    const contentCol = new DomMockNode('div');
    const heading = new DomMockNode('h3', {}, 'AK MILLET SNACKS');
    const para = new DomMockNode('p', {}, 'GSTIN: 33ABCDE1234F1Z5');
    contentCol.appendChild(heading);
    contentCol.appendChild(para);

    imageTextBlock.appendChild(imgSlotCol);
    imageTextBlock.appendChild(contentCol);

    const resolved = resolveImagePlaceholderTarget(plusIcon as unknown as HTMLElement);
    expect(resolved).toBe(uploader);

    const uploadedBlock = new DomMockNode('div', { 'data-block': 'image' });
    uploadedBlock.appendChild(new DomMockNode('img', { src: '/api/v1/templates/images/uploaded.png' }));

    const replaced = replaceImagePlaceholderNode(resolved!, uploadedBlock as unknown as HTMLElement);
    expect(replaced).toBe(true);
    expect(imageTextBlock.querySelector('img')?.getAttribute('src')).toBe('/api/v1/templates/images/uploaded.png');
    expect(imageTextBlock.textContent).toContain('AK MILLET SNACKS');
    expect(imageTextBlock.textContent).toContain('GSTIN: 33ABCDE1234F1Z5');
  });

  it('collapses non-collapsed image selections and exits contenteditable=false media wrappers before paste', () => {
    const cell = new DomMockNode('td');
    const imgBlock = new DomMockNode('div', { 'data-block': 'image', contenteditable: 'false' });
    const img = new DomMockNode('img', { src: '/logo.png' });
    imgBlock.appendChild(img);
    cell.appendChild(imgBlock);

    const collapseCalls: boolean[] = [];
    let startAfterNode: any = null;
    const mockRange: any = {
      collapsed: false,
      startContainer: img,
      cloneContents: () => imgBlock,
      collapse: (toStart: boolean) => {
        mockRange.collapsed = true;
        collapseCalls.push(toStart);
      },
      setStartAfter: (node: any) => {
        startAfterNode = node;
      },
    };

    const normalized = normalizeRangeToPreserveImages(mockRange as Range);
    expect(collapseCalls).toEqual([false, true]);
    expect(normalized.collapsed).toBe(true);
    expect(startAfterNode).toBe(imgBlock);
  });

  it('preserves images inside mixed text+media selections (e.g. double-clicked table cells) and moves bare-img carets', () => {
    const bareImg = new DomMockNode('img', { src: '/logo.png' });
    expect(findEnclosingMediaNode(bareImg as unknown as Node)).toBe(bareImg);

    const colPlaceholderCell = new DomMockNode('td');
    colPlaceholderCell.appendChild(new DomMockNode('div', { 'data-column-placeholder': 'true' }, 'Column 1 Drop Area'));
    expect(hasNonPlaceholderContent(colPlaceholderCell as unknown as HTMLElement)).toBe(false);

    // Simulate mixed selection over <td><img />Old Text</td> with TreeWalker + intersectsNode
    const td = new DomMockNode('td');
    const imgBlock = new DomMockNode('div', { 'data-block': 'image', contenteditable: 'false' });
    const img = new DomMockNode('img', { src: '/logo.png' });
    imgBlock.appendChild(img);
    const textNode: any = {
      nodeType: 3,
      data: 'Old Text',
      isConnected: true,
      parentNode: td,
      parentElement: td,
      get textContent() {
        return this.data;
      },
      set textContent(v: string) {
        this.data = v;
      },
    };
    td.appendChild(imgBlock);
    td.childNodes.push(textNode);

    const prevDoc = (globalThis as any).document;
    (globalThis as any).document = {
      createTreeWalker: () => {
        const list = [textNode];
        let idx = 0;
        return { nextNode: () => list[idx++] || null };
      },
    };
    try {
      let startTarget: any = null;
      let startOff = -1;
      const mixedRange: any = {
        collapsed: false,
        commonAncestorContainer: td,
        startContainer: td,
        startOffset: 0,
        endContainer: td,
        endOffset: 2,
        intersectsNode: (n: any) => n === imgBlock || n === img || n === textNode,
        cloneContents: () => {
          const frag = new DomMockNode('div');
          frag.appendChild(imgBlock.cloneNode(true));
          frag.appendChild(new DomMockNode('span', {}, 'Old Text'));
          return frag;
        },
        collapse: () => {
          mixedRange.collapsed = true;
        },
        setStart: (node: any, off: number) => {
          startTarget = node;
          startOff = off;
        },
        setStartAfter: (node: any) => {
          startTarget = node;
        },
      };

      const res = normalizeRangeToPreserveImages(mixedRange as Range);
      expect(res.collapsed).toBe(true);
      // Selected text was cleared while imgBlock stayed intact in td
      expect(textNode.textContent).toBe('');
      expect(td.querySelector('img')).toBeTruthy();
      expect(startTarget).toBe(textNode);
      expect(startOff).toBe(0);
    } finally {
      (globalThis as any).document = prevDoc;
    }
  });

  it('detects both explicit and flex-based column containers without dropping column text', () => {
    const flexRow = new DomMockNode('div');
    flexRow.attributes.style = 'display: flex; gap: 16px;';
    (flexRow as any).style = { display: 'flex' };
    const col1 = new DomMockNode('div');
    const col2 = new DomMockNode('div');
    const img = new DomMockNode('img', { src: '/logo.png' });
    col1.appendChild(img);
    col1.appendChild(new DomMockNode('p', {}, 'Column 1 Details'));
    flexRow.appendChild(col1);
    flexRow.appendChild(col2);

    const detected = findEnclosingColumnContainer(img as unknown as HTMLElement, null);
    expect(detected).toBe(col1);

    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/views/RichDocumentEditor.tsx'),
      'utf8'
    );
    expect(src).toContain('!hasNonPlaceholderContent(directCol)');
    expect(src).toContain('if (copiedImg && copiedBodyText.length === 0)');
    expect(src).toContain('clearTimeout(debounceTimerRef.current)');
  });

  it('provides Image Margins & Vertical Spacing controls inside Image Properties Modal', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/views/RichDocumentEditor.tsx'),
      'utf8'
    );

    // States and handlers for image margins
    expect(src).toContain('const [imageMarginTop, setImageMarginTop] = useState<number>(0);');
    expect(src).toContain('const [imageMarginBottom, setImageMarginBottom] = useState<number>(0);');
    expect(src).toContain('setImageMarginTop');
    expect(src).toContain('setImageMarginBottom');

    // UI card in Image Properties Modal
    expect(src).toContain('Image Margins &amp; Vertical Spacing');
    expect(src).toContain('Top Margin (px)');
    expect(src).toContain('Bottom Margin (px)');

    // Persistence to data attributes and styles
    expect(src).toContain("img.setAttribute('data-margin-top', String(imageMarginTop));");
    expect(src).toContain("img.setAttribute('data-margin-bottom', String(imageMarginBottom));");
  });
});

