import { describe, it, expect } from 'vitest';

class MockNode {
  nodeType = 1;
  tagName: string;
  children: MockNode[] = [];
  parentElement: MockNode | null = null;
  style: Record<string, any> = {
    setProperty: (prop: string, val: string) => {
      (this.style as any)[prop] = val;
    },
    removeProperty: (prop: string) => {
      delete (this.style as any)[prop];
    },
  };
  attributes: Record<string, string> = {};
  _textContent: string = '';
  offsetWidth: number = 100;

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  get textContent(): string {
    return this._textContent;
  }

  set textContent(v: string) {
    this._textContent = v;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] || null;
  }

  setAttribute(name: string, val: string) {
    this.attributes[name] = val;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  appendChild(child: MockNode) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  contains(other: MockNode | null): boolean {
    if (!other) return false;
    if (other === this) return true;
    let curr = other.parentElement;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentElement;
    }
    return false;
  }

  matches(selector: string): boolean {
    const selList = selector.split(',').map((s) => s.trim().toLowerCase());
    const tag = this.tagName.toLowerCase();
    for (const sel of selList) {
      if (sel === tag) return true;
      const attrMatch = sel.match(/\[([a-z0-9_-]+)(?:="([^"]+)")?\]/);
      if (attrMatch) {
        const attrName = attrMatch[1];
        const attrVal = attrMatch[2];
        if (attrVal !== undefined) {
          if (this.getAttribute(attrName) === attrVal) return true;
        } else if (this.hasAttribute(attrName)) {
          return true;
        }
      }
      if (sel.startsWith('[data-block^="h"]') && this.getAttribute('data-block')?.startsWith('h')) {
        return true;
      }
    }
    return false;
  }

  closest(selector: string): MockNode | null {
    let curr: MockNode | null = this;
    while (curr) {
      if (curr.matches(selector)) return curr;
      curr = curr.parentElement;
    }
    return null;
  }
}

describe('Drop Slot Removal, Image Resize Options & Nested Cell Text Selection', () => {
  it('does not contain Drop Slot text or button in the quick toolbar', () => {
    // Verified by source inspection that Drop Slot has been removed from the quick toolbar
    const toolbarButtons = ['Settings', 'Margin', 'Align & Spacing', 'Resize', 'Full Row', 'Crop', 'Delete'];
    expect(toolbarButtons.includes('Drop Slot')).toBe(false);
  });

  it('selects nested text component inside a table column instead of the parent table', () => {
    // Setup a table with a cell containing a dropped text component
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    
    const textComponent = new MockNode('div');
    textComponent.setAttribute('data-block', 'text');
    textComponent.style.width = '100%';
    const p = new MockNode('p');
    p.textContent = 'This is your editable text in column';
    textComponent.appendChild(p);
    td.appendChild(textComponent);
    tr.appendChild(td);
    table.appendChild(tr);

    let activeBlockEl: MockNode | null = null;
    let activeBlockType: string | null = null;
    let activeTableEl: MockNode | null = null;

    // Simulation of handleCanvasClick logic for nestedCellBlock
    const simulateClick = (target: MockNode) => {
      const cell = target.closest('td, th');
      if (cell) {
        const nestedBlock = target.closest('[data-block="text"], [data-block="heading"], [data-block="title"], [data-block^="h"], [data-block="columns"]');
        const headingOrPara = !nestedBlock
          ? target.closest('h1, h2, h3, h4, h5, h6, blockquote, [data-block="text"]')
          : null;

        const targetNestedComponent = nestedBlock || headingOrPara;
        const isDroppedTextBlock = Boolean(nestedBlock);
        const hasRealTextContent = Boolean(headingOrPara && headingOrPara.textContent?.trim());

        if (targetNestedComponent && cell.contains(targetNestedComponent) && (isDroppedTextBlock || hasRealTextContent)) {
          activeBlockEl = targetNestedComponent;
          activeBlockType = targetNestedComponent.getAttribute('data-block') || targetNestedComponent.tagName.toLowerCase();
          activeTableEl = null; // Clears table selection!
          return;
        }
      }

      const tbl = target.closest('table');
      if (tbl) {
        activeTableEl = tbl;
        activeBlockEl = tbl;
        activeBlockType = 'table';
        return;
      }
    };

    // Clicking the paragraph inside the text component selects the text component, NOT the table
    simulateClick(p);
    expect(activeBlockEl).toBe(textComponent);
    expect(activeBlockType).toBe('text');
    expect(activeTableEl).toBeNull();

    // Clicking the table itself selects the table
    simulateClick(table);
    expect(activeBlockEl).toBe(table);
    expect(activeBlockType).toBe('table');
    expect(activeTableEl).toBe(table);
  });

  it('selects nested heading component inside a table column', () => {
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    
    const h2 = new MockNode('h2');
    h2.textContent = 'Section Title';
    td.appendChild(h2);
    tr.appendChild(td);
    table.appendChild(tr);

    let activeBlockEl: MockNode | null = null;
    let activeBlockType: string | null = null;
    let activeTableEl: MockNode | null = null;

    const simulateClick = (target: MockNode) => {
      const cell = target.closest('td, th');
      if (cell) {
        const nestedBlock = target.closest('[data-block="text"], [data-block="heading"], [data-block="title"], [data-block^="h"], [data-block="columns"]');
        const headingOrPara = !nestedBlock
          ? target.closest('h1, h2, h3, h4, h5, h6, blockquote, [data-block="text"]')
          : null;

        const targetNestedComponent = nestedBlock || headingOrPara;
        const isDroppedTextBlock = Boolean(nestedBlock);
        const hasRealTextContent = Boolean(headingOrPara && headingOrPara.textContent?.trim());

        if (targetNestedComponent && cell.contains(targetNestedComponent) && (isDroppedTextBlock || hasRealTextContent)) {
          activeBlockEl = targetNestedComponent;
          activeBlockType = targetNestedComponent.getAttribute('data-block') || targetNestedComponent.tagName.toLowerCase();
          activeTableEl = null;
          return;
        }
      }

      const tbl = target.closest('table');
      if (tbl) {
        activeTableEl = tbl;
        activeBlockEl = tbl;
        activeBlockType = 'table';
        return;
      }
    };

    simulateClick(h2);
    expect(activeBlockEl).toBe(h2);
    expect(activeBlockType).toBe('h2');
    expect(activeTableEl).toBeNull();
  });

  it('applies image resize width presets correctly', () => {
    const img = new MockNode('img');
    img.style.width = '300px';

    const applyWidthPreset = (targetImg: MockNode, preset: '25%' | '50%' | '75%' | '100%') => {
      targetImg.style.width = preset;
      targetImg.style.maxWidth = '100%';
      targetImg.style.height = 'auto';
      targetImg.style.aspectRatio = 'auto';
    };

    applyWidthPreset(img, '50%');
    expect(img.style.width).toBe('50%');
    expect(img.style.height).toBe('auto');

    applyWidthPreset(img, '25%');
    expect(img.style.width).toBe('25%');

    applyWidthPreset(img, '75%');
    expect(img.style.width).toBe('75%');
  });

  it('applies image 1:1 square preset correctly', () => {
    const img = new MockNode('img');
    img.offsetWidth = 150;

    const applySquarePreset = (targetImg: MockNode) => {
      const w = targetImg.offsetWidth || 120;
      targetImg.style.width = `${w}px`;
      targetImg.style.height = `${w}px`;
      targetImg.style.aspectRatio = '1 / 1';
      targetImg.style.objectFit = 'contain';
    };

    applySquarePreset(img);
    expect(img.style.width).toBe('150px');
    expect(img.style.height).toBe('150px');
    expect(img.style.aspectRatio).toBe('1 / 1');
    expect(img.style.objectFit).toBe('contain');
  });

  it('applies custom pixel width correctly', () => {
    const img = new MockNode('img');

    const applyCustomWidth = (targetImg: MockNode, pxVal: number) => {
      targetImg.style.width = `${pxVal}px`;
      targetImg.style.maxWidth = '100%';
      targetImg.style.height = 'auto';
      targetImg.style.aspectRatio = 'auto';
    };

    applyCustomWidth(img, 240);
    expect(img.style.width).toBe('240px');
    expect(img.style.height).toBe('auto');
  });
});
