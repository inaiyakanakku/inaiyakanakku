import { describe, it, expect } from 'vitest';
import {
  hasCellNonPlaceholderContent,
  normalizeRangeToPreserveImages,
  resolveImagePlaceholderTarget,
  replaceImagePlaceholderNode,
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
});

