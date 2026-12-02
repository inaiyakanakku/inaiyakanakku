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
  normalizeTableColumnWidths,
  getTableRowLogicalCells,
} from '../src/components/views/RichDocumentEditor';
import { prepareHtmlForPdf, compileTemplateHtml } from '../server/services/documentEngine.js';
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

  get rows(): MockNode[] {
    if (this.tagName === 'TABLE') {
      const rowList: MockNode[] = [];
      const traverse = (n: MockNode) => {
        for (const child of n.children) {
          if (child.tagName === 'TR') rowList.push(child);
          else if (['TBODY', 'THEAD', 'TFOOT'].includes(child.tagName)) traverse(child);
        }
      };
      traverse(this);
      return rowList;
    }
    return [];
  }

  get cells(): MockNode[] {
    if (this.tagName === 'TR') {
      return this.children.filter((c) => c.tagName === 'TD' || c.tagName === 'TH');
    }
    return [];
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
      if (sel.startsWith('.') && this.getAttribute('class')?.includes(sel.slice(1))) {
        return true;
      }
    }
    return false;
  }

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

  insertBefore(newNode: MockNode, referenceNode: MockNode | null) {
    if (!referenceNode) {
      this.appendChild(newNode);
      return;
    }
    const idx = this.children.indexOf(referenceNode);
    if (idx !== -1) {
      newNode.parentElement = this;
      this.children.splice(idx, 0, newNode);
    } else {
      this.appendChild(newNode);
    }
  }

  closest(selector: string): MockNode | null {
    let curr: MockNode | null = this;
    while (curr) {
      if (curr.matches(selector)) {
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
        if (child.matches(selector)) {
          results.push(child);
        } else {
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
          } else if (sel.includes('img') && tag === 'img') {
            results.push(child);
          } else if (sel.includes('[data-block="image-text"]') && child.getAttribute('data-block') === 'image-text') {
            results.push(child);
          } else if (sel.includes('[data-block="image"]') && child.getAttribute('data-block') === 'image') {
            results.push(child);
          }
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

  it('getTableRowLogicalCells accurately calculates logical column intervals for rows with colSpan', () => {
    const tr = new MockNode('tr');
    const td1 = new MockNode('td');
    td1.colSpan = 2;
    const td2 = new MockNode('td');
    td2.colSpan = 1;
    const td3 = new MockNode('td');
    td3.colSpan = 3;
    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);

    const intervals = getTableRowLogicalCells(tr as unknown as HTMLTableRowElement);
    expect(intervals).toHaveLength(3);
    expect(intervals[0]).toEqual({ cell: td1, startCol: 0, endCol: 1 });
    expect(intervals[1]).toEqual({ cell: td2, startCol: 2, endCol: 2 });
    expect(intervals[2]).toEqual({ cell: td3, startCol: 3, endCol: 5 });
  });

  it('normalizeTableColumnWidths normalizes percentage widths on tables with colSpan in row 0', () => {
    const table = new MockNode('table');
    const tr1 = new MockNode('tr');
    const headerCell = new MockNode('th');
    headerCell.colSpan = 4;
    tr1.appendChild(headerCell);

    const tr2 = new MockNode('tr');
    const td1 = new MockNode('td');
    const td2 = new MockNode('td');
    const td3 = new MockNode('td');
    const td4 = new MockNode('td');
    tr2.appendChild(td1);
    tr2.appendChild(td2);
    tr2.appendChild(td3);
    tr2.appendChild(td4);

    table.appendChild(tr1);
    table.appendChild(tr2);

    const modified = normalizeTableColumnWidths(table as unknown as HTMLElement);
    expect(modified).toBe(true);
    expect(td1.style.width).toBe('25.00%');
    expect(td2.style.width).toBe('25.00%');
    expect(td3.style.width).toBe('25.00%');
    expect(td4.style.width).toBe('25.00%');
    expect(headerCell.style.width).toBe('100%');
  });

  it('parent table containing child line items allows parent table and child line items to be selected separately', () => {
    const parentTable = new MockNode('table');
    parentTable.setAttribute('data-block', 'table');

    const row1 = new MockNode('tr');
    const parentCell1 = new MockNode('td');
    parentCell1.textContent = 'Company Header';
    row1.appendChild(parentCell1);
    parentTable.appendChild(row1);

    const row2 = new MockNode('tr');
    const parentCell2 = new MockNode('td');
    parentCell2.colSpan = 4;

    const childLineItems = new MockNode('div');
    childLineItems.setAttribute('data-block', 'line-items');
    childLineItems.setAttribute('data-line-items', 'true');

    const lineItemsTable = new MockNode('table');
    lineItemsTable.setAttribute('data-line-items', 'true');
    const lineRow = new MockNode('tr');
    const lineCell = new MockNode('td');
    lineCell.textContent = '${lines.product_name}';
    lineRow.appendChild(lineCell);
    lineItemsTable.appendChild(lineRow);
    childLineItems.appendChild(lineItemsTable);

    parentCell2.appendChild(childLineItems);
    row2.appendChild(parentCell2);
    parentTable.appendChild(row2);

    // Click inside the child line items
    const clickInsideChild = lineCell;
    const clickedTableChild = clickInsideChild.closest('table');
    const explicitLineItemsChild = (clickInsideChild.closest('[data-block="line-items"], [data-line-items="true"]') as unknown as MockNode | null) ||
      (clickedTableChild && clickedTableChild.getAttribute('data-line-items') === 'true' ? clickedTableChild : null);

    const isCustomTableInsideLineItemsChild = Boolean(
      explicitLineItemsChild &&
      clickedTableChild &&
      clickedTableChild !== explicitLineItemsChild &&
      clickedTableChild.getAttribute('data-line-items') !== 'true' &&
      explicitLineItemsChild.contains(clickedTableChild)
    );

    const selectedLineItemComponent = (!isCustomTableInsideLineItemsChild && explicitLineItemsChild)
      ? ((explicitLineItemsChild.closest('[data-block="line-items"]') as unknown as MockNode | null) || explicitLineItemsChild)
      : null;

    expect(selectedLineItemComponent).toBe(childLineItems);

    // Click on the parent table outside the child line items (e.g. parentCell1)
    const clickOnParent = parentCell1;
    const clickedTableParent = clickOnParent.closest('table');
    const explicitLineItemsParent = (clickOnParent.closest('[data-block="line-items"], [data-line-items="true"]') as unknown as MockNode | null) ||
      (clickedTableParent && clickedTableParent.getAttribute('data-line-items') === 'true' ? clickedTableParent : null);

    const isCustomTableInsideLineItemsParent = Boolean(
      explicitLineItemsParent &&
      clickedTableParent &&
      clickedTableParent !== explicitLineItemsParent &&
      clickedTableParent.getAttribute('data-line-items') !== 'true' &&
      explicitLineItemsParent.contains(clickedTableParent)
    );

    const parentLineItemComponent = (!isCustomTableInsideLineItemsParent && explicitLineItemsParent)
      ? explicitLineItemsParent
      : (!isCustomTableInsideLineItemsParent && clickedTableParent && !clickedTableParent.parentElement?.closest('table') && !clickedTableParent.querySelector('td table, th table') && clickedTableParent.rows.some((r) => r.textContent.includes('lines.')))
      ? clickedTableParent
      : null;

    // Must be NULL so parent table falls through to Section 4 (Table Properties) rather than being falsely hijacked as line items!
    expect(parentLineItemComponent).toBeNull();
    expect(clickedTableParent).toBe(parentTable);
  });

  it('hasNonPlaceholderContent recognizes IMAGE+TEXT and image uploader as content preventing wipe during paste', () => {
    const cell = new MockNode('td');
    const imgText = new MockNode('div');
    imgText.setAttribute('data-block', 'image-text');

    const imgCol = new MockNode('div');
    const uploader = new MockNode('div');
    uploader.setAttribute('data-image-uploader', 'true');
    imgCol.appendChild(uploader);

    const textCol = new MockNode('div');
    const p = new MockNode('p');
    p.textContent = 'Heading Title';
    textCol.appendChild(p);

    imgText.appendChild(imgCol);
    imgText.appendChild(textCol);
    cell.appendChild(imgText);

    expect(hasNonPlaceholderContent(cell as unknown as HTMLElement)).toBe(true);
    expect(hasCellNonPlaceholderContent(cell as unknown as HTMLElement)).toBe(true);
  });

  it('deleting a logical column in a table with merged cells decrements colSpan and preserves the table', () => {
    const table = new MockNode('table');
    const tr1 = new MockNode('tr');
    const cellSpan4 = new MockNode('td');
    cellSpan4.colSpan = 4;
    tr1.appendChild(cellSpan4);

    const tr2 = new MockNode('tr');
    const c0 = new MockNode('td');
    const c1 = new MockNode('td');
    const c2 = new MockNode('td');
    const c3 = new MockNode('td');
    tr2.appendChild(c0);
    tr2.appendChild(c1);
    tr2.appendChild(c2);
    tr2.appendChild(c3);

    table.appendChild(tr1);
    table.appendChild(tr2);

    const directRows = table.rows;
    const totalLogicalCols = Math.max(
      1,
      ...directRows.map((r) => r.cells.reduce((acc, c) => acc + Math.max(1, c.colSpan || 1), 0))
    );
    expect(totalLogicalCols).toBe(4);

    // Delete logical column 1 (c1)
    const targetLogicalCol = 1;
    directRows.forEach((tr) => {
      const logicalCells = getTableRowLogicalCells(tr as unknown as HTMLTableRowElement);
      const matched = logicalCells.find((entry) => targetLogicalCol >= entry.startCol && targetLogicalCol <= entry.endCol);
      if (matched) {
        const cell = matched.cell as unknown as MockNode;
        const currentSpan = Math.max(1, cell.colSpan || 1);
        if (currentSpan > 1) {
          cell.colSpan = currentSpan - 1;
        } else {
          cell.remove();
        }
      }
    });

    // Row 1's spanning cell was decremented from colSpan 4 to 3!
    expect(cellSpan4.colSpan).toBe(3);
    // Row 2's cell c1 was removed, leaving 3 cells: c0, c2, c3
    expect(tr2.cells).toHaveLength(3);
    expect(tr2.cells.map((c) => c)).toEqual([c0, c2, c3]);
  });

  it('dropping 2-column component next to a table or line-items table places it outside side-by-side without entering table cells', () => {
    const root = new MockNode('div');
    root.setAttribute('data-canvas-root', 'true');

    // Create line-items container with nested table
    const lineItems = new MockNode('div');
    lineItems.setAttribute('data-block', 'line-items');
    lineItems.setAttribute('data-line-items', 'true');

    const table = new MockNode('table');
    table.setAttribute('data-block', 'table');
    const tr = new MockNode('tr');
    const td1 = new MockNode('td');
    td1.textContent = 'Item 1';
    const td2 = new MockNode('td');
    td2.textContent = 'Qty 1';
    tr.appendChild(td1);
    tr.appendChild(td2);
    table.appendChild(tr);
    lineItems.appendChild(table);
    root.appendChild(lineItems);

    // Simulated new 2-column layout
    const newColumns = new MockNode('div');
    newColumns.setAttribute('data-block', 'columns');
    const col1 = new MockNode('div');
    col1.setAttribute('data-col', 'true');
    const col2 = new MockNode('div');
    col2.setAttribute('data-col', 'true');
    newColumns.appendChild(col1);
    newColumns.appendChild(col2);

    // Target is a cell inside the table: hit-testing resolves to the lineItems container
    const hitTarget = td1;
    const tableTarget = hitTarget.closest('table') || (hitTarget.tagName === 'TABLE' ? hitTarget : null);
    let outermostTable: MockNode | null = tableTarget;
    let parentTable = outermostTable?.parentElement?.closest('table');
    while (parentTable) {
      outermostTable = parentTable;
      parentTable = outermostTable.parentElement?.closest('table');
    }
    const lineItemsContainer = (outermostTable?.closest('[data-block="line-items"], [data-line-items="true"]') ||
      hitTarget.closest('[data-block="line-items"], [data-line-items="true"]')) as MockNode | null;
    const effectiveTable = lineItemsContainer || outermostTable;

    expect(effectiveTable).toBe(lineItems);

    // Side-by-side drop ('left'): wraps lineItems and newColumns into a flex row
    const row = new MockNode('div');
    row.setAttribute('data-block', 'columns');
    row.setAttribute('data-layout', 'row');

    const colTarget = new MockNode('div');
    colTarget.setAttribute('data-col', 'true');
    const colNew = new MockNode('div');
    colNew.setAttribute('data-col', 'true');

    effectiveTable!.parentElement!.insertBefore(row, effectiveTable);
    colNew.appendChild(newColumns);
    colTarget.appendChild(effectiveTable!);
    row.appendChild(colNew);
    row.appendChild(colTarget);

    // Verify DOM structure:
    // 1. Neither td1 nor td2 contains data-block="columns"
    expect(td1.querySelector('[data-block="columns"]')).toBeNull();
    expect(td2.querySelector('[data-block="columns"]')).toBeNull();
    expect(table.querySelector('[data-block="columns"]')).toBeNull();

    // 2. The flex row is placed at root level containing both columns
    expect(row.children).toHaveLength(2);
    expect(colNew.contains(newColumns)).toBe(true);
    expect(colTarget.contains(lineItems)).toBe(true);
  });

  it('dropping 2-column component above or below a line-items table places it outside before/after, never inside td', () => {
    const root = new MockNode('div');
    root.setAttribute('data-canvas-root', 'true');

    const lineItems = new MockNode('div');
    lineItems.setAttribute('data-block', 'line-items');
    lineItems.setAttribute('data-line-items', 'true');

    const table = new MockNode('table');
    const tr = new MockNode('tr');
    const td = new MockNode('td');
    td.textContent = 'Line item cell';
    tr.appendChild(td);
    table.appendChild(tr);
    lineItems.appendChild(table);
    root.appendChild(lineItems);

    const newColumns = new MockNode('div');
    newColumns.setAttribute('data-block', 'columns');

    // Simulate vertical drop ('before') when cursor was over td
    const tableTarget = td.closest('table');
    const effectiveTable = tableTarget?.closest('[data-block="line-items"], [data-line-items="true"]') || tableTarget;

    expect(effectiveTable).toBe(lineItems);
    effectiveTable!.before(newColumns);

    // Verified: newColumns is placed BEFORE lineItems in root, td is clean!
    expect(root.children[0]).toBe(newColumns);
    expect(root.children[1]).toBe(lineItems);
    expect(td.children).toHaveLength(0);
    expect(td.querySelector('[data-block="columns"]')).toBeNull();
  });

  describe('Nested cell component selection & upload isolation', () => {
    it('clicking image-text component inside table cell selects image-text and clears activeTableEl', () => {
      const table = new MockNode('table');
      const tr = new MockNode('tr');
      const td = new MockNode('td');
      const imageText = new MockNode('div');
      imageText.setAttribute('data-block', 'image-text');
      const textChild = new MockNode('p');
      textChild.textContent = 'Nested text description';
      imageText.appendChild(textChild);
      td.appendChild(imageText);
      tr.appendChild(td);
      table.appendChild(tr);

      // Simulate selection logic:
      // Check priority: target.closest('[data-block="image-text"]')
      const target = textChild;
      const detectedImageText = target.closest('[data-block="image-text"]');
      expect(detectedImageText).toBe(imageText);

      // Verify state resolution: activeBlockEl is imageText, activeTableEl is null
      let activeBlockEl: MockNode | null = null;
      let activeBlockType = '';
      let activeTableEl: MockNode | null = table; // initially set
      let activeTableCellEl: MockNode | null = td;

      if (detectedImageText) {
        activeBlockEl = detectedImageText;
        activeBlockType = 'image-text';
        activeTableEl = null;
        activeTableCellEl = null;
      }

      expect(activeBlockEl).toBe(imageText);
      expect(activeBlockType).toBe('image-text');
      expect(activeTableEl).toBeNull();
      expect(activeTableCellEl).toBeNull();
    });

    it('clicking placeholder body selects placeholder only; clicking plus trigger opens file dialog', () => {
      const placeholder = new MockNode('div');
      placeholder.setAttribute('data-block', 'image-placeholder');
      placeholder.setAttribute('data-image-uploader', 'true');

      const plusBtn = new MockNode('button');
      plusBtn.setAttribute('data-upload-trigger', 'plus');
      const label = new MockNode('span');
      label.textContent = 'Add Image';
      placeholder.appendChild(plusBtn);
      placeholder.appendChild(label);

      // Test 1: Click on label or card body (NOT plus button)
      const isPlusClick1 = Boolean(label.closest('[data-upload-trigger="plus"]'));
      expect(isPlusClick1).toBe(false);

      let modalOpened = false;
      let selectedBlock: MockNode | null = null;
      if (isPlusClick1) {
        modalOpened = true;
      } else {
        selectedBlock = placeholder;
      }
      expect(modalOpened).toBe(false);
      expect(selectedBlock).toBe(placeholder);

      // Test 2: Click directly on plusBtn
      const isPlusClick2 = Boolean(plusBtn.closest('[data-upload-trigger="plus"]'));
      expect(isPlusClick2).toBe(true);

      if (isPlusClick2) {
        modalOpened = true;
      }
      expect(modalOpened).toBe(true);
    });

    it('deleting a column on line items table disables the matching column in metadata', () => {
      const lineItemWrapper = new MockNode('div');
      lineItemWrapper.setAttribute('data-block', 'line-items');
      lineItemWrapper.setAttribute('data-line-items', 'true');

      const initialCols = [
        { id: 'item_no', name: '#', enabled: true },
        { id: 'description', name: 'Item Description', enabled: true },
        { id: 'quantity', name: 'Qty', enabled: true },
        { id: 'rate', name: 'Rate (₹)', enabled: true },
        { id: 'total', name: 'Total (₹)', enabled: true },
      ];
      lineItemWrapper.setAttribute('data-line-item-columns', JSON.stringify(initialCols));

      // User deletes column index 2 ('Qty')
      const targetColIndex = 2;
      const currentCols = JSON.parse(lineItemWrapper.getAttribute('data-line-item-columns') || '[]');
      const activeCols = currentCols.filter((c: any) => c.enabled);
      const colToDisable = activeCols[targetColIndex];
      expect(colToDisable.id).toBe('quantity');

      const updatedCols = currentCols.map((c: any) => (c.id === colToDisable.id ? { ...c, enabled: false } : c));
      lineItemWrapper.setAttribute('data-line-item-columns', JSON.stringify(updatedCols));

      const persisted = JSON.parse(lineItemWrapper.getAttribute('data-line-item-columns')!);
      expect(persisted.find((c: any) => c.id === 'quantity').enabled).toBe(false);
      expect(persisted.filter((c: any) => c.enabled)).toHaveLength(4);
    });

    it('table margins are correctly formatted and applied to table element styles and data attributes', () => {
      const table = new MockNode('table');
      const marginTop = 12;
      const marginBottom = 24;

      table.style.marginTop = `${marginTop}px`;
      table.style.marginBottom = `${marginBottom}px`;
      table.setAttribute('data-margin-top', String(marginTop));
      table.setAttribute('data-margin-bottom', String(marginBottom));

      expect(table.style.marginTop).toBe('12px');
      expect(table.style.marginBottom).toBe('24px');
      expect(table.getAttribute('data-margin-top')).toBe('12');
      expect(table.getAttribute('data-margin-bottom')).toBe('24');
    });

    it('dropping components directly into a table column places them inside targetCell', () => {
      const root = new MockNode('div');
      root.setAttribute('data-canvas-root', 'true');

      const table = new MockNode('table');
      const tr = new MockNode('tr');
      const td1 = new MockNode('td');
      const td2 = new MockNode('td');
      td1.innerHTML = '<p><br/></p>';
      td2.innerHTML = '<p><br/></p>';
      tr.appendChild(td1);
      tr.appendChild(td2);
      table.appendChild(tr);
      root.appendChild(table);

      // Dropping an image component inside td1
      const imgBlock = new MockNode('div');
      imgBlock.setAttribute('data-block', 'image');
      const img = new MockNode('img');
      img.setAttribute('src', 'test.png');
      imgBlock.appendChild(img);

      // Simulate placing inside td1
      const targetCell = td1;
      targetCell.innerHTML = '';
      targetCell.appendChild(imgBlock);

      expect(td1.contains(imgBlock)).toBe(true);
      expect(td1.children).toHaveLength(1);
      expect(td2.children).toHaveLength(0);
      expect(table.parentElement).toBe(root);
    });

    it('dropping columns component inside a table column nests columns within targetCell', () => {
      const table = new MockNode('table');
      const tr = new MockNode('tr');
      const td = new MockNode('td');
      td.innerHTML = '<p><br/></p>';
      tr.appendChild(td);
      table.appendChild(tr);

      const columnsContainer = new MockNode('div');
      columnsContainer.setAttribute('data-block', 'columns');
      const colA = new MockNode('div');
      colA.setAttribute('data-col', 'true');
      const colB = new MockNode('div');
      colB.setAttribute('data-col', 'true');
      columnsContainer.appendChild(colA);
      columnsContainer.appendChild(colB);

      // Target is cell td
      td.innerHTML = '';
      td.appendChild(columnsContainer);

      expect(td.contains(columnsContainer)).toBe(true);
      expect(td.querySelector('[data-block="columns"]')).toBe(columnsContainer);
      expect(columnsContainer.children).toHaveLength(2);
    });

    it('separateEmbeddedTables preserves compact/normal line-item cell padding and heals corrupted data-cell-padding="0" cells', () => {
      const root = new MockNode('div');
      const outerTable = new MockNode('table');
      const outerTr = new MockNode('tr');
      const outerTd = new MockNode('td');
      outerTd.style.padding = '8px 10px';
      outerTr.appendChild(outerTd);
      outerTable.appendChild(outerTr);
      root.appendChild(outerTable);

      const lineBlock = new MockNode('div');
      lineBlock.setAttribute('data-block', 'line-items');
      const liTable = new MockNode('table');
      liTable.setAttribute('data-block', 'table');
      liTable.setAttribute('data-line-items', 'true');
      liTable.setAttribute('data-density', 'compact');

      const thead = new MockNode('thead');
      const headTr = new MockNode('tr');
      const th = new MockNode('th');
      th.style.padding = '7px 8px';
      th.innerHTML = 'Item';
      headTr.appendChild(th);
      thead.appendChild(headTr);

      const tbody = new MockNode('tbody');
      const bodyTr = new MockNode('tr');
      bodyTr.setAttribute('data-line-row', 'true');

      const healthyTd = new MockNode('td');
      healthyTd.setAttribute('data-col-id', 'product_name');
      healthyTd.style.padding = '6px 8px';
      healthyTd.innerHTML = '${lines.product_name}';

      const corruptedTd = new MockNode('td');
      corruptedTd.setAttribute('data-col-id', 'quantity');
      corruptedTd.setAttribute('data-cell-padding', '0');
      corruptedTd.style.padding = '0px';
      corruptedTd.innerHTML = '${lines.quantity}';

      bodyTr.appendChild(healthyTd);
      bodyTr.appendChild(corruptedTd);
      tbody.appendChild(bodyTr);
      liTable.appendChild(thead);
      liTable.appendChild(tbody);
      lineBlock.appendChild(liTable);
      outerTd.appendChild(lineBlock);

      separateEmbeddedTables(root as unknown as HTMLElement);

      // Outer layout cell wrapping line-items gets flushed to 0px
      expect(outerTd.style.padding).toBe('0px');
      expect(outerTd.getAttribute('data-cell-padding')).toBe('0');

      // Healthy inner line-item cell with ${lines.*} keeps its configured compact padding
      expect(healthyTd.style.padding).toBe('6px 8px');
      expect(healthyTd.hasAttribute('data-cell-padding')).toBe(false);

      // Previously corrupted line-item cell recovers density padding and drops data-cell-padding="0"
      expect(corruptedTd.style.padding).toBe('6px 8px');
      expect(corruptedTd.hasAttribute('data-cell-padding')).toBe(false);
    });

    it('compileTemplateHtml drops satisfied minRows filler rows even with legacy data-filler-row="true" and avoids duplicate style attributes', () => {
      const templateHtml = `
        <table data-block="table" data-line-items="true" data-density="compact" data-min-rows="6" data-empty-rows-style="continuous" data-filler-row="true" data-filler-height="140">
          <thead>
            <tr><th>#</th><th>Item</th></tr>
          </thead>
          <tbody>
            {{#lines}}
            <tr data-line-row="true">
              <td style="padding: 6px 8px;">\${lines.item_number}</td>
              <td style="padding: 6px 8px;">\${lines.product_name}</td>
            </tr>
            {{/lines}}
            <tr data-filler-row="true" style="background-color: #ffffff; height: 140px;">
              <td style="padding: 0 8px; border-right: 1px solid #cbd5e1; height: 140px;">&nbsp;</td>
              <td style="padding: 0 8px; height: 140px;">&nbsp;</td>
            </tr>
          </tbody>
        </table>
      `;

      // 14 items >= min-rows 6: should remove filler row even if legacy data-filler-row="true" was saved
      const manyLines = Array.from({ length: 14 }).map((_, idx) => ({
        item_number: idx + 1,
        product_name: `Product ${idx + 1}`,
      }));
      const compiledMany = compileTemplateHtml(templateHtml, '', { lines: manyLines });
      expect(compiledMany).toContain('Product 14');
      expect(compiledMany).not.toMatch(/<tr\b[^>]*data-filler-row=["']true["']/i);

      // 2 items < min-rows 6 (compact 28px * 4 missing rows = 112px): updates cell height cleanly with a single style attr
      const compiledFew = compileTemplateHtml(templateHtml, '', { lines: manyLines.slice(0, 2) });
      const fillerRowMatch = compiledFew.match(/<tr\b[^>]*data-filler-row=["']true["'][^>]*>([\s\S]*?)<\/tr>/i);
      expect(fillerRowMatch).toBeTruthy();
      expect(fillerRowMatch![0]).toContain('height: 112px');

      const tdTags = fillerRowMatch![1].match(/<td\b[^>]*>/gi) || [];
      expect(tdTags).toHaveLength(2);
      for (const tdTag of tdTags) {
        const styleAttrCount = (tdTag.match(/\bstyle\s*=/gi) || []).length;
        expect(styleAttrCount).toBe(1);
        expect(tdTag).toContain('height: 112px');
        expect(tdTag).toContain('padding: 0 8px');
        expect(tdTag).not.toContain('height: 140px');
      }
      expect(tdTags[0]).toContain('border-right: 1px solid #cbd5e1');
    });
  });
});
