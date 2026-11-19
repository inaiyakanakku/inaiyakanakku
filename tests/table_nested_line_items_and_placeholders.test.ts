import { describe, it, expect } from 'vitest';
import {
  separateEmbeddedTables,
  ensureTableCellPlaceholders,
  getColumnPlaceholderHtml,
  hasNonPlaceholderContent,
  hasCellNonPlaceholderContent,
} from '../src/components/views/RichDocumentEditor';

// Mock DOM elements for server/headless test environment
class MockNode {
  nodeType = 1;
  tagName: string;
  children: MockNode[] = [];
  parentElement: MockNode | null = null;
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  _textContent: string = '';
  innerHTML: string = '';
  colSpan: number = 1;
  cellIndex: number = 0;

  get textContent(): string {
    if (this._textContent) return this._textContent;
    return this.children.map((c) => c.textContent).join('');
  }

  set textContent(val: string) {
    this._textContent = val;
  }

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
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

  appendChild(child: MockNode) {
    child.parentElement = this;
    this.children.push(child);
  }

  removeChild(child: MockNode) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      child.parentElement = null;
    }
  }

  remove() {
    if (this.parentElement) {
      this.parentElement.removeChild(this);
    }
  }

  replaceWith(newEl: MockNode) {
    if (!this.parentElement) return;
    const parent = this.parentElement;
    const idx = parent.children.indexOf(this);
    if (idx !== -1) {
      newEl.parentElement = parent;
      parent.children[idx] = newEl;
      this.parentElement = null;
    }
  }

  after(newEl: MockNode) {
    if (!this.parentElement) return;
    const parent = this.parentElement;
    const idx = parent.children.indexOf(this);
    if (idx !== -1) {
      newEl.parentElement = parent;
      parent.children.splice(idx + 1, 0, newEl);
    }
  }

  before(newEl: MockNode) {
    if (!this.parentElement) return;
    const parent = this.parentElement;
    const idx = parent.children.indexOf(this);
    if (idx !== -1) {
      newEl.parentElement = parent;
      parent.children.splice(idx, 0, newEl);
    }
  }

  closest(selector: string): MockNode | null {
    let curr: MockNode | null = this;
    const sel = selector.toLowerCase();
    while (curr) {
      const tag = curr.tagName.toLowerCase();
      if (sel.split(',').map((s) => s.trim()).includes(tag)) {
        return curr;
      }
      if (sel.includes('[data-block="line-items"]') && curr.getAttribute('data-block') === 'line-items') {
        return curr;
      }
      if (sel.includes('[data-line-items="true"]') && curr.getAttribute('data-line-items') === 'true') {
        return curr;
      }
      curr = curr.parentElement;
    }
    return null;
  }

  querySelector(selector: string): MockNode | null {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector: string): MockNode[] {
    const results: MockNode[] = [];
    const sel = selector.toLowerCase();
    const traverse = (node: MockNode) => {
      for (const child of node.children) {
        const tag = child.tagName.toLowerCase();
        if (sel === 'table' && tag === 'table') results.push(child);
        else if (sel.includes('td') && (tag === 'td' || tag === 'th')) results.push(child);
        else if (sel.includes('[data-column-placeholder="true"]') && child.getAttribute('data-column-placeholder') === 'true') results.push(child);
        else if (sel.includes('[data-block="image-placeholder"]') && child.getAttribute('data-block') === 'image-placeholder') results.push(child);
        else if (sel.includes('[data-image-uploader="true"]') && child.getAttribute('data-image-uploader') === 'true') results.push(child);
        traverse(child);
      }
    };
    traverse(this);
    return results;
  }

  contains(other: MockNode | null): boolean {
    if (!other) return false;
    let curr: MockNode | null = other;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentElement;
    }
    return false;
  }

  cloneNode(deep = true): MockNode {
    const clone = new MockNode(this.tagName);
    clone.textContent = this.textContent;
    clone.innerHTML = this.innerHTML;
    clone.attributes = { ...this.attributes };
    clone.style = { ...this.style };
    if (deep) {
      for (const child of this.children) {
        const childClone = child.cloneNode(true);
        clone.appendChild(childClone);
      }
    }
    return clone;
  }
}

describe('Nested Tables, Line Items in Cells, and Flexible Column Placeholders', () => {
  it('preserves outer 2-row table when line-items component is placed inside Row 2 cell', () => {
    const root = new MockNode('div');
    root.setAttribute('data-canvas-root', 'true');

    // Build 2-row table (Row 1: 4 columns, Row 2: 1 merged/wide cell)
    const outerTable = new MockNode('table');
    outerTable.setAttribute('data-block', 'table');

    const row1 = new MockNode('tr');
    for (let i = 0; i < 4; i++) {
      const td = new MockNode('td');
      td.textContent = `Header Col ${i + 1}`;
      row1.appendChild(td);
    }
    outerTable.appendChild(row1);

    const row2 = new MockNode('tr');
    const row2Cell = new MockNode('td');
    row2Cell.colSpan = 4;
    row2.appendChild(row2Cell);
    outerTable.appendChild(row2);
    root.appendChild(outerTable);

    // Simulate inserting Line Items into row2Cell
    const lineItemsWrap = new MockNode('div');
    lineItemsWrap.setAttribute('data-block', 'line-items');
    const lineItemsTable = new MockNode('table');
    lineItemsTable.setAttribute('data-line-items', 'true');
    lineItemsWrap.appendChild(lineItemsTable);
    row2Cell.appendChild(lineItemsWrap);

    // Run separateEmbeddedTables
    separateEmbeddedTables(root as unknown as HTMLElement);

    // Outer table MUST remain in the root with both rows intact
    expect(outerTable.parentElement).toBe(root);
    expect(outerTable.children.length).toBe(2);
    expect(row1.children.length).toBe(4);
    expect(row2.children.length).toBe(1);
    expect(row2Cell.contains(lineItemsWrap)).toBe(true);
    expect(lineItemsWrap.parentElement).toBe(row2Cell);
    expect(lineItemsTable.style.width).toBe('100%');
    expect(lineItemsTable.style.tableLayout).toBe('fixed');
  });

  it('preserves nested layout table inside a table cell without ejecting it outside', () => {
    const root = new MockNode('div');
    root.setAttribute('data-canvas-root', 'true');

    const outerTable = new MockNode('table');
    outerTable.setAttribute('data-block', 'table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    tr.appendChild(td);
    outerTable.appendChild(tr);
    root.appendChild(outerTable);

    // Add nested table inside td
    const nestedTable = new MockNode('table');
    nestedTable.setAttribute('data-block', 'table');
    td.appendChild(nestedTable);

    separateEmbeddedTables(root as unknown as HTMLElement);

    // Nested table MUST stay inside td and be fixed 100% width
    expect(nestedTable.parentElement).toBe(td);
    expect(nestedTable.style.width).toBe('100%');
    expect(nestedTable.style.tableLayout).toBe('fixed');
    expect(nestedTable.style.boxSizing).toBe('border-box');
  });

  it('ensureTableCellPlaceholders adds interactive drop placeholder to empty cells', () => {
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td1 = new MockNode('td');
    td1.textContent = 'Non empty content';
    const td2 = new MockNode('td');
    td2.cellIndex = 1;
    // td2 is empty

    tr.appendChild(td1);
    tr.appendChild(td2);
    table.appendChild(tr);

    const modified = ensureTableCellPlaceholders(table as unknown as HTMLElement);
    expect(modified).toBe(true);
    expect(td2.innerHTML).toContain('data-column-placeholder="true"');
    expect(td2.innerHTML).toContain('Column 2 Drop Area');
    // td1 with content should not be overwritten
    expect(td1.textContent).toBe('Non empty content');
  });

  it('getColumnPlaceholderHtml supports customizable labels and colNum', () => {
    const htmlDefault = getColumnPlaceholderHtml(1);
    expect(htmlDefault).toContain('Column 1 Drop Area');
    expect(htmlDefault).toContain('data-column-placeholder="true"');

    const htmlCustom = getColumnPlaceholderHtml(2, 'Row 2 Line Items Slot');
    expect(htmlCustom).toContain('Row 2 Line Items Slot');
    expect(htmlCustom).toContain('data-column-placeholder="true"');
  });

  it('hasNonPlaceholderContent and hasCellNonPlaceholderContent recognize placeholders as non-content', () => {
    const cell = new MockNode('td');
    const placeholder = new MockNode('div');
    placeholder.setAttribute('data-column-placeholder', 'true');
    placeholder.textContent = 'Column 1 Drop Area';
    cell.appendChild(placeholder);

    expect(hasNonPlaceholderContent(cell as unknown as HTMLElement)).toBe(false);
    expect(hasCellNonPlaceholderContent(cell as unknown as HTMLElement)).toBe(false);

    // When real text is added
    const p = new MockNode('p');
    p.textContent = 'Invoice Description';
    cell.appendChild(p);

    expect(hasNonPlaceholderContent(cell as unknown as HTMLElement)).toBe(true);
    expect(hasCellNonPlaceholderContent(cell as unknown as HTMLElement)).toBe(true);
  });
});
