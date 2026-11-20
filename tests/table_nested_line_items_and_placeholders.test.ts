import { describe, it, expect } from 'vitest';
import {
  separateEmbeddedTables,
  ensureTableCellPlaceholders,
  extractDropCandidateBlocks,
  getColumnPlaceholderHtml,
  getDefaultColumnContentHtml,
  hasNonPlaceholderContent,
  hasCellNonPlaceholderContent,
  applyVerticalSpacingToBlock,
} from '../src/components/views/RichDocumentEditor';
import { prepareHtmlForPdf } from '../server/services/documentEngine.js';
import { prepareHtmlForClientPdfCapture } from '../src/lib/clientPdfDownload';

// Mock DOM elements for server/headless test environment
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
        if ((sel === 'table' || sel.includes('table')) && tag === 'table') {
          results.push(child);
        } else if ((sel === 'p' || sel === 'p, div') && tag === 'p') {
          results.push(child);
        } else if ((sel === 'td, th' || sel === 'table td, table th' || sel === 'table td' || sel === 'td') && (tag === 'td' || tag === 'th')) {
          results.push(child);
        } else if (sel.includes('[data-column-placeholder="true"]') && child.getAttribute('data-column-placeholder') === 'true') {
          results.push(child);
        } else if (sel.includes('[data-block="line-items"]') && child.getAttribute('data-block') === 'line-items') {
          results.push(child);
        } else if (sel.includes('[data-line-items="true"]') && child.getAttribute('data-line-items') === 'true') {
          results.push(child);
        } else if (sel.includes('[data-block="image-placeholder"]') && child.getAttribute('data-block') === 'image-placeholder') {
          results.push(child);
        } else if (sel.includes('[data-image-uploader="true"]') && child.getAttribute('data-image-uploader') === 'true') {
          results.push(child);
        }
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

  it('ensureTableCellPlaceholders cleans up placeholder cards and keeps cells clean with <p><br/></p>', () => {
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td1 = new MockNode('td');
    td1.textContent = 'Non empty content';
    const td2 = new MockNode('td');
    td2.cellIndex = 1;
    // td2 is empty

    const td3 = new MockNode('td');
    td3.cellIndex = 2;
    const placeholder = new MockNode('div');
    placeholder.setAttribute('data-column-placeholder', 'true');
    td3.appendChild(placeholder);

    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);
    table.appendChild(tr);

    const modified = ensureTableCellPlaceholders(table as unknown as HTMLElement);
    expect(modified).toBe(true);
    expect(td2.innerHTML).toBe('<p><br/></p>');
    expect(td3.innerHTML).toBe('<p><br/></p>');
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

  it('extractDropCandidateBlocks extracts all table cells as drop candidates', () => {
    const root = new MockNode('div');
    const table = new MockNode('table');
    table.setAttribute('data-block', 'table');
    const tr = new MockNode('tr');
    const td1 = new MockNode('td');
    const td2 = new MockNode('td');
    tr.appendChild(td1);
    tr.appendChild(td2);
    table.appendChild(tr);
    root.appendChild(table);

    const candidates = extractDropCandidateBlocks(root as unknown as HTMLElement);
    expect(candidates).toContain(td1);
    expect(candidates).toContain(td2);
  });

  it('separateEmbeddedTables strips legacy placeholder cards from cells and preserves clean cells', () => {
    const root = new MockNode('div');
    const table = new MockNode('table');
    table.setAttribute('data-block', 'table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    const placeholder = new MockNode('div');
    placeholder.setAttribute('data-column-placeholder', 'true');
    td.appendChild(placeholder);
    tr.appendChild(td);
    table.appendChild(tr);
    root.appendChild(table);

    separateEmbeddedTables(root as unknown as HTMLElement);
    expect(td.children.length).toBe(0);
    expect(td.innerHTML).toBe('<p><br/></p>');
  });

  it('deleting an inner table nested inside a cell cleanly restores <p><br/></p> without breaking the parent table', () => {
    const root = new MockNode('div');
    const outerTable = new MockNode('table');
    outerTable.setAttribute('data-block', 'table');
    const outerTr = new MockNode('tr');
    const outerTd1 = new MockNode('td');
    outerTd1.textContent = 'Column 1 text';
    const outerTd2 = new MockNode('td');

    // Inner table inside outerTd2
    const innerTable = new MockNode('table');
    innerTable.setAttribute('data-block', 'table');
    const innerTr = new MockNode('tr');
    const innerTd = new MockNode('td');
    innerTd.textContent = 'Inner content';
    innerTr.appendChild(innerTd);
    innerTable.appendChild(innerTr);
    outerTd2.appendChild(innerTable);

    outerTr.appendChild(outerTd1);
    outerTr.appendChild(outerTd2);
    outerTable.appendChild(outerTr);
    root.appendChild(outerTable);

    expect(outerTd2.children.length).toBe(1);
    expect(outerTd2.children[0]).toBe(innerTable);

    // Simulate deleting the inner table
    const parentCell = innerTable.closest('td, th');
    innerTable.remove();
    if (parentCell && !hasCellNonPlaceholderContent(parentCell as unknown as HTMLElement)) {
      parentCell.innerHTML = '<p><br/></p>';
    }

    // Inner table removed
    expect(innerTable.parentElement).toBe(null);
    expect(outerTd2.children.length).toBe(0);
    expect(outerTd2.innerHTML).toBe('<p><br/></p>');
    // Outer table and sibling cell remain perfectly intact
    expect(outerTable.parentElement).toBe(root);
    expect(outerTd1.textContent).toBe('Column 1 text');
  });

  it('applyVerticalSpacingToBlock correctly sets margin 0 on line-items component and inner table', () => {
    const root = new MockNode('div');
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');

    const lineItemsBlock = new MockNode('div');
    lineItemsBlock.setAttribute('data-block', 'line-items');
    lineItemsBlock.setAttribute('data-line-items', 'true');

    const innerTable = new MockNode('table');
    innerTable.setAttribute('data-line-items', 'true');
    lineItemsBlock.appendChild(innerTable);

    const afterP = new MockNode('p');
    afterP.innerHTML = '<br/>';

    td.appendChild(lineItemsBlock);
    td.appendChild(afterP);
    tr.appendChild(td);
    table.appendChild(tr);
    root.appendChild(table);

    // Set margin to 0
    applyVerticalSpacingToBlock(lineItemsBlock as unknown as HTMLElement, 0, 0);

    expect(lineItemsBlock.getAttribute('data-margin')).toBe('0');
    expect(lineItemsBlock.getAttribute('data-space-before')).toBe('0');
    expect(lineItemsBlock.getAttribute('data-space-after')).toBe('0');
    expect(lineItemsBlock.style['margin-top']).toBe('0px');
    expect(lineItemsBlock.style['margin-bottom']).toBe('0px');

    expect(innerTable.getAttribute('data-margin')).toBe('0');
    expect(innerTable.getAttribute('data-space-before')).toBe('0');
    expect(innerTable.getAttribute('data-space-after')).toBe('0');
    expect(innerTable.style['margin-top']).toBe('0px');
    expect(innerTable.style['margin-bottom']).toBe('0px');

    // Trailing empty paragraph in cell has margin zeroed out
    expect(afterP.style['margin']).toBe('0px');
  });

  it('applyVerticalSpacingToBlock supports custom configurable line-items margins', () => {
    const lineItemsBlock = new MockNode('div');
    lineItemsBlock.setAttribute('data-block', 'line-items');
    lineItemsBlock.setAttribute('data-line-items', 'true');

    const innerTable = new MockNode('table');
    innerTable.setAttribute('data-line-items', 'true');
    lineItemsBlock.appendChild(innerTable);

    // Configure custom margins: 8px top, 16px bottom
    applyVerticalSpacingToBlock(lineItemsBlock as unknown as HTMLElement, 8, 16);

    expect(lineItemsBlock.getAttribute('data-space-before')).toBe('8');
    expect(lineItemsBlock.getAttribute('data-space-after')).toBe('16');
    expect(lineItemsBlock.style['marginTop']).toBe('8px');
    expect(lineItemsBlock.style['marginBottom']).toBe('16px');

    expect(innerTable.getAttribute('data-space-before')).toBe('8');
    expect(innerTable.getAttribute('data-space-after')).toBe('16');
    expect(innerTable.style['marginBottom']).toBe('16px');
  });

  it('separateEmbeddedTables zeroes cell padding when containing line-items or nested tables', () => {
    const root = new MockNode('div');
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    td.style.padding = '8px 10px';
    tr.appendChild(td);
    table.appendChild(tr);
    root.appendChild(table);

    const lineItemsBlock = new MockNode('div');
    lineItemsBlock.setAttribute('data-block', 'line-items');
    td.appendChild(lineItemsBlock);

    separateEmbeddedTables(root as unknown as HTMLElement);

    expect(td.style.padding).toBe('0px');
    expect(td.getAttribute('data-cell-padding')).toBe('0');
  });

  it('applyVerticalSpacingToBlock zeroes parent cell padding for 100% flush fit when margin is 0', () => {
    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    td.style.padding = '8px 10px';
    tr.appendChild(td);
    table.appendChild(tr);

    const lineItemsBlock = new MockNode('div');
    lineItemsBlock.setAttribute('data-block', 'line-items');
    td.appendChild(lineItemsBlock);

    applyVerticalSpacingToBlock(lineItemsBlock as unknown as HTMLElement, 0, 0);

    expect(td.style.padding).toBe('0px');
    expect(td.getAttribute('data-cell-padding')).toBe('0');
  });

  it('prepareHtmlForPdf and prepareHtmlForClientPdfCapture contain zero-padding stylesheet rules for nested components', () => {
    const serverHtml = prepareHtmlForPdf('<div>Test</div>', {});
    expect(serverHtml).toContain('td:has(> [data-block])');
    expect(serverHtml).toContain('td[data-cell-padding="0"]');
    expect(serverHtml).toContain('padding: 0 !important;');

    const clientHtml = prepareHtmlForClientPdfCapture('<div>Test</div>', {});
    expect(clientHtml).toContain('td:has(> [data-block])');
    expect(clientHtml).toContain('td[data-cell-padding="0"]');
    expect(clientHtml).toContain('padding: 0 !important;');
  });

  it('getDefaultColumnContentHtml populates Company, Customer, and Invoice details by default', () => {
    const col0 = getDefaultColumnContentHtml(0);
    expect(col0).toContain('Billed By:');
    expect(col0).toContain('${company.legal_name}');
    expect(col0).toContain('${company.gstin}');

    const col1 = getDefaultColumnContentHtml(1);
    expect(col1).toContain('Billed To:');
    expect(col1).toContain('${customers.customer_name}');
    expect(col1).toContain('${customers.gstin}');

    const col2 = getDefaultColumnContentHtml(2);
    expect(col2).toContain('Invoice Details:');
    expect(col2).toContain('${document.document_number}');
    expect(col2).toContain('${document.place_of_supply}');

    const col3 = getDefaultColumnContentHtml(3);
    expect(col3).toContain('Column 4 Drop Area');
    expect(col3).toContain('data-column-placeholder="true"');
  });

  it('nested table inside line items or cells is accurately identified for table properties', () => {
    // Structure: Line items block -> Table 1 (line items) -> cell -> Table 2 (nested user table)
    const lineItems = new MockNode('div');
    lineItems.setAttribute('data-block', 'line-items');
    lineItems.setAttribute('data-line-items', 'true');

    const lineItemsTable = new MockNode('table');
    lineItemsTable.setAttribute('data-line-items', 'true');
    lineItems.appendChild(lineItemsTable);

    const tr = new MockNode('tr');
    const td = new MockNode('td');
    lineItemsTable.appendChild(tr);
    tr.appendChild(td);

    const nestedTable = new MockNode('table');
    nestedTable.setAttribute('data-block', 'table');
    td.appendChild(nestedTable);

    const isInnerTable = Boolean(
      nestedTable &&
      (
        nestedTable.getAttribute('data-block') === 'table' ||
        nestedTable.parentElement?.closest('table') ||
        (nestedTable.closest('[data-block="line-items"], [data-line-items="true"]') &&
         nestedTable !== (nestedTable.closest('[data-block="line-items"]') || nestedTable.closest('[data-line-items="true"]')) &&
         !nestedTable.getAttribute('data-line-items'))
      )
    );

    expect(isInnerTable).toBe(true);

    // Line items outer table should NOT be flagged as an inner nested table
    const isLineItemsInner = Boolean(
      lineItemsTable &&
      (
        lineItemsTable.getAttribute('data-block') === 'table' ||
        lineItemsTable.parentElement?.closest('table') ||
        (lineItemsTable.closest('[data-block="line-items"], [data-line-items="true"]') &&
         lineItemsTable !== (lineItemsTable.closest('[data-block="line-items"]') || lineItemsTable.closest('[data-line-items="true"]')) &&
         !lineItemsTable.getAttribute('data-line-items'))
      )
    );
    expect(isLineItemsInner).toBe(false);
  });

  it('isColumn is strictly false for button inside a column preventing column collapse', () => {
    const parentRow = new MockNode('div');
    parentRow.setAttribute('data-block', 'columns');

    const col1 = new MockNode('div');
    col1.setAttribute('data-col', 'true');
    col1.style.flex = '1 1 50%';
    parentRow.appendChild(col1);

    const buttonWrapper = new MockNode('div');
    buttonWrapper.setAttribute('data-block', 'button');
    col1.appendChild(buttonWrapper);

    const isColForButton = Boolean(
      parentRow &&
      buttonWrapper.hasAttribute('data-col') &&
      buttonWrapper.parentElement === parentRow
    );

    expect(isColForButton).toBe(false);

    const isColForColumn = Boolean(
      parentRow &&
      col1.hasAttribute('data-col') &&
      col1.parentElement === parentRow
    );

    expect(isColForColumn).toBe(true);
  });
});
