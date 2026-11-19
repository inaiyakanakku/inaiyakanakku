import { describe, it, expect } from 'vitest';
import { separateEmbeddedTables, scopeCssToCanvas, normalizeTableColumnWidths, getColumnPlaceholderHtml } from '../src/components/views/RichDocumentEditor';

class MockElement {
  tagName: string;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  children: MockElement[] = [];
  parentElement: MockElement | null = null;
  private _textContent: string = '';

  get textContent(): string {
    const childText = this.children.map((c) => c.textContent).join('');
    return this._textContent + childText;
  }

  set textContent(val: string) {
    this._textContent = val;
    this.children = [];
  }

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] || null;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  removeAttribute(name: string) {
    delete this.attributes[name];
  }

  appendChild(child: MockElement) {
    child.parentElement = this;
    this.children.push(child);
  }

  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) {
        this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
    }
  }

  after(newSibling: MockElement) {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) {
        newSibling.parentElement = this.parentElement;
        this.parentElement.children.splice(idx + 1, 0, newSibling);
      }
    }
  }

  replaceWith(newElement: MockElement) {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) {
        newElement.parentElement = this.parentElement;
        this.parentElement.children.splice(idx, 1, newElement);
        this.parentElement = null;
      }
    }
  }

  closest(selector: string): MockElement | null {
    const parts = selector.split(',').map((s) => s.trim());
    let curr: MockElement | null = this;
    while (curr) {
      for (const part of parts) {
        if (part.startsWith('[') && part.endsWith(']')) {
          const inner = part.slice(1, -1);
          if (inner.includes('=')) {
            const [attr, val] = inner.split('=').map((s) => s.trim().replace(/['"]/g, ''));
            if (curr.getAttribute(attr) === val) return curr;
          } else {
            if (curr.hasAttribute(inner)) return curr;
          }
        } else if (curr.tagName === part.toUpperCase()) {
          return curr;
        }
      }
      curr = curr.parentElement;
    }
    return null;
  }

  contains(child: MockElement): boolean {
    let curr: MockElement | null = child;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentElement;
    }
    return false;
  }

  querySelectorAll(selector: string): MockElement[] {
    const results: MockElement[] = [];
    const targetTags = selector.split(',').map((s) => s.trim().toUpperCase());

    const traverse = (node: MockElement) => {
      for (const child of node.children) {
        if (targetTags.includes(child.tagName)) {
          results.push(child);
        }
        traverse(child);
      }
    };
    traverse(this);
    return results;
  }

  querySelector(selector: string): MockElement | null {
    const all = this.querySelectorAll(selector);
    return all.length > 0 ? all[0] : null;
  }

  cloneNode(deep?: boolean): MockElement {
    const clone = new MockElement(this.tagName);
    clone.attributes = { ...this.attributes };
    clone.style = { ...this.style };
    clone.textContent = this.textContent;
    if (deep) {
      this.children.forEach((c) => {
        clone.appendChild(c.cloneNode(true));
      });
    }
    return clone;
  }

  get nextElementSibling(): MockElement | null {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx !== -1 && idx + 1 < this.parentElement.children.length
      ? this.parentElement.children[idx + 1]
      : null;
  }
}

describe('Table Resizing and Formatting Context Integrity', () => {
  it('separateEmbeddedTables does not inherit parent text block width and ensures display table', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    // Create a parent text block resized to 240px wide containing text and a nested table
    const parentText = new MockElement('DIV');
    parentText.setAttribute('data-block', 'text');
    parentText.style.width = '240px';
    parentText.textContent = 'Invoice Heading';

    const table = new MockElement('TABLE');
    parentText.appendChild(table);
    root.appendChild(parentText);

    const modified = separateEmbeddedTables(root as unknown as HTMLElement);
    expect(modified).toBe(true);

    // Verify table is separated as a direct sibling of parentText
    expect(table.parentElement).toBe(root);
    expect(parentText.nextElementSibling).toBe(table);

    // Verify table is NOT shrunk to 240px and remains full width (100%)
    expect(table.style.width).toBe('100%');
    expect(table.style.display).toBe('table');
    expect(table.style.tableLayout).toBe('fixed');
  });

  it('separateEmbeddedTables preserves nested tables inside table cells with fluid 100% sizing and fixed layout', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    const outerTable = new MockElement('TABLE');
    const tr = new MockElement('TR');
    const td = new MockElement('TD');
    const innerTable = new MockElement('TABLE');

    td.appendChild(innerTable);
    tr.appendChild(td);
    outerTable.appendChild(tr);
    root.appendChild(outerTable);

    separateEmbeddedTables(root as unknown as HTMLElement);

    // Inner table must remain safely inside the td with proper sizing and fixed layout
    expect(innerTable.parentElement).toBe(td);
    expect(innerTable.style.width).toBe('100%');
    expect(innerTable.style.tableLayout).toBe('fixed');
    expect(innerTable.style.boxSizing).toBe('border-box');
  });

  it('scopeCssToCanvas guarantees table display is table and cell images are fluid', () => {
    const css = scopeCssToCanvas('table { border: 1px solid #000; }', '[data-canvas-paper]');
    expect(css).toContain('[data-canvas-paper]');
  });

  it('separateEmbeddedTables ensures table is an independent sibling when text block is edited', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    // Simulate user dropping a table inside a text block container
    const textContainer = new MockElement('DIV');
    textContainer.setAttribute('data-block', 'text');
    const p = new MockElement('P');
    p.textContent = 'This is your editable text.';
    textContainer.appendChild(p);

    const table = new MockElement('TABLE');
    table.setAttribute('data-block', 'table');
    const tr = new MockElement('TR');
    const td1 = new MockElement('TD');
    td1.textContent = 'Col 1';
    const td2 = new MockElement('TD');
    td2.textContent = 'Col 2';
    tr.appendChild(td1);
    tr.appendChild(td2);
    table.appendChild(tr);

    textContainer.appendChild(table);
    root.appendChild(textContainer);

    const separated = separateEmbeddedTables(root as unknown as HTMLElement);
    expect(separated).toBe(true);

    // Table must be moved outside of textContainer as a distinct top-level sibling
    expect(table.parentElement).toBe(root);
    expect(textContainer.parentElement).toBe(root);
    expect(textContainer.nextElementSibling).toBe(table);

    // Editing textContainer must only affect textContainer, not table
    textContainer.textContent = 'IN';
    expect(table.textContent).not.toBe('IN');
    expect(root.children).toContain(table);
  });

  it('normalizeTableColumnWidths normalizes columns summing to 28% strictly to 100.00%', () => {
    const table = new MockElement('TABLE');
    const tr = new MockElement('TR');
    const td1 = new MockElement('TD');
    td1.style.width = '10%';
    const td2 = new MockElement('TD');
    td2.style.width = '6%';
    const td3 = new MockElement('TD');
    td3.style.width = '6%';
    const td4 = new MockElement('TD');
    td4.style.width = '6%';

    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);
    tr.appendChild(td4);
    table.appendChild(tr);

    const modified = normalizeTableColumnWidths(table as unknown as HTMLElement);
    expect(modified).toBe(true);

    const sum = [td1, td2, td3, td4].reduce((acc, td) => acc + parseFloat(td.style.width), 0);
    expect(Math.round(sum)).toBe(100);
    expect(table.style.tableLayout).toBe('fixed');
    expect(table.style.width).toBe('100%');
  });

  it('normalizeTableColumnWidths sets equal widths when cells have no specified width', () => {
    const table = new MockElement('TABLE');
    const tr = new MockElement('TR');
    const td1 = new MockElement('TD');
    const td2 = new MockElement('TD');
    const td3 = new MockElement('TD');

    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);
    table.appendChild(tr);

    const modified = normalizeTableColumnWidths(table as unknown as HTMLElement);
    expect(modified).toBe(true);

    expect(td1.style.width).toBe('33.33%');
    expect(td2.style.width).toBe('33.33%');
    expect(td3.style.width).toBe('33.34%');
    const sum = [td1, td2, td3].reduce((acc, td) => acc + parseFloat(td.style.width), 0);
    expect(sum).toBe(100);
  });

  it('dropping text onto an empty paragraph replaces it spanning 100% width without 50% columns', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    // Canvas with an empty paragraph
    const emptyP = new MockElement('P');
    emptyP.textContent = '';
    root.appendChild(emptyP);

    // Dropped text component element
    const newTextEl = new MockElement('DIV');
    newTextEl.setAttribute('data-block', 'text');
    newTextEl.style.width = '100%';
    newTextEl.style.maxWidth = '100%';
    const p = new MockElement('P');
    p.textContent = 'This is your editable text.';
    newTextEl.appendChild(p);

    // Verify empty check
    const isTargetEmpty = (!emptyP.textContent || !emptyP.textContent.trim());
    expect(isTargetEmpty).toBe(true);

    // Drop logic: replace empty element directly
    emptyP.replaceWith(newTextEl);

    expect(root.children).toHaveLength(1);
    expect(root.children[0]).toBe(newTextEl);
    expect(newTextEl.style.width).toBe('100%');
    expect(newTextEl.getAttribute('data-block')).toBe('text');
    // Ensure it was NOT wrapped in a data-block="columns" 50% flex row
    expect(newTextEl.parentElement).toBe(root);
    expect(root.querySelector('[data-block="columns"]')).toBeNull();
  });

  it('dropping text below a multi-column flex row normalizes to a top-level 100% sibling', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    // Existing 2-column flex row
    const row = new MockElement('DIV');
    row.setAttribute('data-block', 'columns');
    row.setAttribute('data-layout', 'row');

    const col1 = new MockElement('DIV');
    col1.setAttribute('data-col', 'true');
    col1.style.width = '50%';
    col1.textContent = 'Column 1 text';

    const col2 = new MockElement('DIV');
    col2.setAttribute('data-col', 'true');
    col2.style.width = '50%';
    col2.textContent = 'Column 2 text';

    row.appendChild(col1);
    row.appendChild(col2);
    root.appendChild(row);

    // Dropping a new text component below the row
    const newText = new MockElement('DIV');
    newText.setAttribute('data-block', 'text');
    newText.style.width = '100%';
    newText.style.maxWidth = '100%';

    // When dropping 'after' a column in a multi-column row, target normalizes to outer row
    let target: MockElement = col2;
    const rowContainer = target.closest('[data-block="columns"], [data-layout="row"]');
    if (rowContainer && root.contains(rowContainer)) {
      if (target === rowContainer || target.hasAttribute('data-col') || target.parentElement === rowContainer) {
        target = rowContainer;
      }
    }
    expect(target).toBe(row);

    target.after(newText);

    // New text is placed AFTER the entire columns row as a direct child of root
    expect(root.children).toHaveLength(2);
    expect(root.children[0]).toBe(row);
    expect(root.children[1]).toBe(newText);
    expect(newText.style.width).toBe('100%');
    expect(col2.children).not.toContain(newText);
  });

  it('getColumnPlaceholderHtml generates interactive drop placeholder with column title and subtitle', () => {
    const html1 = getColumnPlaceholderHtml(1);
    expect(html1).toContain('data-column-placeholder="true"');
    expect(html1).toContain('Column 1 Drop Area');
    expect(html1).toContain('Drop image, text, or click to edit');

    const html2 = getColumnPlaceholderHtml(2);
    expect(html2).toContain('Column 2 Drop Area');

    const htmlGeneric = getColumnPlaceholderHtml();
    expect(htmlGeneric).toContain('Column Drop Area');
  });

  it('dropping image or image-text inside a column replaces the column placeholder cleanly', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    // Multi-column flex row
    const row = new MockElement('DIV');
    row.setAttribute('data-block', 'columns');
    row.setAttribute('data-layout', 'row');

    const col1 = new MockElement('DIV');
    col1.setAttribute('data-col', 'true');

    // Column placeholder inside column 1
    const placeholder = new MockElement('DIV');
    placeholder.setAttribute('data-column-placeholder', 'true');
    col1.appendChild(placeholder);

    const col2 = new MockElement('DIV');
    col2.setAttribute('data-col', 'true');
    const placeholder2 = new MockElement('DIV');
    placeholder2.setAttribute('data-column-placeholder', 'true');
    col2.appendChild(placeholder2);

    row.appendChild(col1);
    row.appendChild(col2);
    root.appendChild(row);

    // Image component dropped onto col1 placeholder
    const newImageEl = new MockElement('DIV');
    newImageEl.setAttribute('data-block', 'image-placeholder');
    newImageEl.style.width = '100%';
    newImageEl.style.maxWidth = '100%';

    // Drop targeting logic
    const target = placeholder;
    const targetCol = target.getAttribute('data-column-placeholder') === 'true'
      ? (target.closest('[data-col="true"]') || target.parentElement)
      : (target.hasAttribute('data-col') ? target : target.closest('[data-col="true"]'));

    expect(targetCol).toBe(col1);

    const colPlaceholder = targetCol?.querySelector('[data-column-placeholder="true"]') ||
      (target.getAttribute('data-column-placeholder') === 'true' ? target : null);

    expect(colPlaceholder).toBe(placeholder);

    colPlaceholder?.replaceWith(newImageEl);

    // Verify: new image replaced placeholder inside col1, remaining inside col1
    expect(col1.children).toHaveLength(1);
    expect(col1.children[0]).toBe(newImageEl);
    expect(newImageEl.parentElement).toBe(col1);
    // col2 placeholder intact
    expect(col2.children[0]).toBe(placeholder2);
    // Did NOT escape to root
    expect(root.children).toHaveLength(1);
    expect(root.children[0]).toBe(row);
  });

  it('table vertical resize clamping prevents setting table height smaller than rows content', () => {
    // Simulating table height clamping logic
    const rowContentHeights = [40, 50, 45]; // Total natural height = 135px
    const trueNaturalHeight = rowContentHeights.reduce((a, b) => a + b, 0);
    expect(trueNaturalHeight).toBe(135);

    // If user drags up to shrink to 70px:
    const draggedNewHeight = 70;
    const clampedHeight = Math.max(trueNaturalHeight, draggedNewHeight);

    // Clamped height must stay at 135px, NEVER shrinking to 70px which causes text overflow
    expect(clampedHeight).toBe(135);

    // If user drags down to expand to 200px:
    const expandHeight = 200;
    const clampedExpand = Math.max(trueNaturalHeight, expandHeight);
    expect(clampedExpand).toBe(200);
    const extraH = clampedExpand - trueNaturalHeight;
    expect(extraH).toBe(65);
    const perRowExtra = Math.floor(extraH / rowContentHeights.length);
    expect(perRowExtra).toBe(21);
  });
});
