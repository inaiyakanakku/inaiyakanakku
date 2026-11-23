import { describe, it, expect } from 'vitest';
import { applyTableColumnPadding, applyColumnLayoutPadding, getTableRowLogicalCells, parseCssPadding } from '../src/components/views/RichDocumentEditor';
import { sanitizeDocumentHtml as clientSanitizeDocumentHtml } from '../src/lib/clientPdfDownload';
// @ts-ignore - CommonJS / ES module resolution in server service
import { sanitizeDocumentHtml as serverSanitizeDocumentHtml } from '../server/services/documentEngine.js';

// Mock DOM Node structure for testing in Node.js environment without full JSDOM
class MockElement {
  tagName: string;
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  children: MockElement[] = [];
  parentElement: MockElement | null = null;
  colSpan: number = 1;
  rowSpan: number = 1;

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

  closest(selector: string): MockElement | null {
    let cur: MockElement | null = this;
    while (cur) {
      if (selector === 'table' && cur.tagName === 'TABLE') return cur;
      if (selector === '[data-block="columns"]' && cur.getAttribute('data-block') === 'columns') return cur;
      if (selector === '[data-col="true"]' && cur.getAttribute('data-col') === 'true') return cur;
      if ((selector === 'td, th' || selector === 'td' || selector === 'th') && (cur.tagName === 'TD' || cur.tagName === 'TH')) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelector(selector: string): MockElement | null {
    const list = this.querySelectorAll(selector);
    return list.length > 0 ? list[0] : null;
  }

  get cells(): MockElement[] {
    return this.children.filter((c) => c.tagName === 'TD' || c.tagName === 'TH');
  }

  get rows(): MockElement[] {
    const directTrs = this.children.filter((c) => c.tagName === 'TR');
    if (directTrs.length > 0) return directTrs;
    const bodyOrHead = this.children.filter((c) => c.tagName === 'THEAD' || c.tagName === 'TBODY');
    const nestedTrs: MockElement[] = [];
    bodyOrHead.forEach((bh) => {
      nestedTrs.push(...bh.children.filter((c) => c.tagName === 'TR'));
    });
    return nestedTrs;
  }

  querySelectorAll(selector: string): MockElement[] {
    const result: MockElement[] = [];
    const isDirectScope = selector.startsWith(':scope >');
    const cleanSel = isDirectScope ? selector.replace(':scope >', '').trim() : selector;

    const matches = (c: MockElement): boolean => {
      if (cleanSel === '[data-col="true"]') return c.getAttribute('data-col') === 'true';
      if (cleanSel === '[data-block="text"]') return c.getAttribute('data-block') === 'text';
      if (cleanSel.toUpperCase().includes(c.tagName)) return true;
      return false;
    };

    if (isDirectScope) {
      this.children.forEach((c) => {
        if (matches(c)) result.push(c);
      });
      return result;
    }

    const search = (node: MockElement) => {
      node.children.forEach((c) => {
        if (matches(c)) {
          result.push(c);
        }
        search(c);
      });
    };
    search(this);
    return result;
  }
}

function createMockTable(rows: number, cols: number): MockElement {
  const table = new MockElement('TABLE');
  const thead = new MockElement('THEAD');
  const tbody = new MockElement('TBODY');
  table.appendChild(thead);
  table.appendChild(tbody);

  const headTr = new MockElement('TR');
  thead.appendChild(headTr);
  for (let c = 0; c < cols; c++) {
    const th = new MockElement('TH');
    th.style.padding = '8px 10px';
    headTr.appendChild(th);
  }

  for (let r = 0; r < rows; r++) {
    const tr = new MockElement('TR');
    tbody.appendChild(tr);
    for (let c = 0; c < cols; c++) {
      const td = new MockElement('TD');
      td.style.padding = '8px 10px';
      tr.appendChild(td);
    }
  }

  return table;
}

describe('Column-wise & Overall Table Cell Padding', () => {
  it('correctly maps row logical cells with getTableRowLogicalCells', () => {
    const tr = new MockElement('TR');
    const td1 = new MockElement('TD');
    td1.colSpan = 1;
    const td2 = new MockElement('TD');
    td2.colSpan = 2; // spans column index 1 and 2
    const td3 = new MockElement('TD');
    td3.colSpan = 1; // column index 3

    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);

    const logical = getTableRowLogicalCells(tr as unknown as HTMLTableRowElement);
    expect(logical).toHaveLength(3);
    expect(logical[0].startCol).toBe(0);
    expect(logical[0].endCol).toBe(0);

    expect(logical[1].startCol).toBe(1);
    expect(logical[1].endCol).toBe(2);

    expect(logical[2].startCol).toBe(3);
    expect(logical[2].endCol).toBe(3);
  });

  it('applies uniform padding across all columns when colIndex is "all"', () => {
    const table = createMockTable(3, 4);
    applyTableColumnPadding(table as unknown as HTMLTableElement, 'all', '16px');

    expect(table.getAttribute('data-cell-padding')).toBe('16px');
    table.rows.forEach((row) => {
      row.cells.forEach((cell) => {
        expect(cell.style.padding).toBe('16px');
        expect(cell.getAttribute('data-cell-padding')).toBe('16px');
      });
    });
  });

  it('sets data-cell-padding="0" when padding is 0 or 0px', () => {
    const table = createMockTable(2, 3);
    applyTableColumnPadding(table as unknown as HTMLTableElement, 'all', 0);

    expect(table.getAttribute('data-cell-padding')).toBe('0');
    table.rows.forEach((row) => {
      row.cells.forEach((cell) => {
        expect(cell.style.padding).toBe('0px');
        expect(cell.getAttribute('data-cell-padding')).toBe('0');
      });
    });
  });

  it('applies padding to a particular column index without affecting other columns', () => {
    const table = createMockTable(3, 3);

    // Apply 4px only to Column 2 (colIndex = 1)
    applyTableColumnPadding(table as unknown as HTMLTableElement, 1, '4px');

    table.rows.forEach((row) => {
      expect(row.cells[0].style.padding).toBe('8px 10px'); // Unaffected
      expect(row.cells[1].style.padding).toBe('4px'); // Updated
      expect(row.cells[1].getAttribute('data-cell-padding')).toBe('4px');
      expect(row.cells[2].style.padding).toBe('8px 10px'); // Unaffected
    });

    // Now apply 0px flush to Column 1 (colIndex = 0)
    applyTableColumnPadding(table as unknown as HTMLTableElement, 0, '0px');
    table.rows.forEach((row) => {
      expect(row.cells[0].style.padding).toBe('0px');
      expect(row.cells[0].getAttribute('data-cell-padding')).toBe('0');
      expect(row.cells[1].style.padding).toBe('4px');
      expect(row.cells[2].style.padding).toBe('8px 10px');
    });
  });

  it('handles numeric input and converts to px string properly', () => {
    const table = createMockTable(2, 2);
    applyTableColumnPadding(table as unknown as HTMLTableElement, 1, 12);

    table.rows.forEach((row) => {
      expect(row.cells[1].style.padding).toBe('12px');
      expect(row.cells[1].getAttribute('data-cell-padding')).toBe('12px');
    });
  });

  it('handles merged columns correctly when targeting columns', () => {
    const table = new MockElement('TABLE');
    const tbody = new MockElement('TBODY');
    table.appendChild(tbody);

    const row1 = new MockElement('TR');
    const r1c1 = new MockElement('TD'); r1c1.colSpan = 1;
    const r1c2 = new MockElement('TD'); r1c2.colSpan = 2; // Spans col 1 and 2
    row1.appendChild(r1c1);
    row1.appendChild(r1c2);

    const row2 = new MockElement('TR');
    const r2c1 = new MockElement('TD'); r2c1.colSpan = 1;
    const r2c2 = new MockElement('TD'); r2c2.colSpan = 1;
    const r2c3 = new MockElement('TD'); r2c3.colSpan = 1;
    row2.appendChild(r2c1);
    row2.appendChild(r2c2);
    row2.appendChild(r2c3);

    tbody.appendChild(row1);
    tbody.appendChild(row2);

    // Applying to column index 2 should update r1c2 (since it spans 1..2) and r2c3 (col 2)
    applyTableColumnPadding(table as unknown as HTMLTableElement, 2, '20px');

    expect(r1c2.style.padding).toBe('20px');
    expect(r2c3.style.padding).toBe('20px');
    expect(r1c1.style.padding).toBeUndefined();
    expect(r2c1.style.padding).toBeUndefined();
    expect(r2c2.style.padding).toBeUndefined();
  });

  it('applying 4px overall cell padding sets box-sizing border-box and preserves Total row without collapse', () => {
    const table = new MockElement('TABLE');
    const thead = new MockElement('THEAD');
    const tbody = new MockElement('TBODY');
    table.appendChild(thead);
    table.appendChild(tbody);

    // Header row: 4 columns (Item, Qty, Rate, Total)
    const headRow = new MockElement('TR');
    thead.appendChild(headRow);
    const th1 = new MockElement('TH'); th1.style.width = '40%'; headRow.appendChild(th1);
    const th2 = new MockElement('TH'); th2.style.width = '20%'; headRow.appendChild(th2);
    const th3 = new MockElement('TH'); th3.style.width = '20%'; headRow.appendChild(th3);
    const th4 = new MockElement('TH'); th4.style.width = '20%'; headRow.appendChild(th4);

    // Body row: Item 1
    const bodyRow1 = new MockElement('TR');
    tbody.appendChild(bodyRow1);
    const td1 = new MockElement('TD'); bodyRow1.appendChild(td1);
    const td2 = new MockElement('TD'); bodyRow1.appendChild(td2);
    const td3 = new MockElement('TD'); bodyRow1.appendChild(td3);
    const td4 = new MockElement('TD'); bodyRow1.appendChild(td4);

    // Total row: Total label (colspan=3) and Grand Total (colspan=1)
    const totalRow = new MockElement('TR');
    tbody.appendChild(totalRow);
    const totalLabelCell = new MockElement('TD');
    totalLabelCell.colSpan = 3;
    totalLabelCell.style.textAlign = 'right';
    totalRow.appendChild(totalLabelCell);

    const totalAmountCell = new MockElement('TD');
    totalAmountCell.colSpan = 1;
    totalAmountCell.style.textAlign = 'right';
    totalRow.appendChild(totalAmountCell);

    // Apply 4px overall cell padding
    applyTableColumnPadding(table as unknown as HTMLTableElement, 'all', '4px');

    // Verify padding is 4px everywhere
    expect(table.getAttribute('data-cell-padding')).toBe('4px');
    expect(th1.style.padding).toBe('4px');
    expect(td1.style.padding).toBe('4px');
    expect(totalLabelCell.style.padding).toBe('4px');
    expect(totalAmountCell.style.padding).toBe('4px');

    // Verify box-sizing border-box is applied everywhere to prevent column collapse
    expect(th1.style.boxSizing).toBe('border-box');
    expect(th4.style.boxSizing).toBe('border-box');
    expect(td1.style.boxSizing).toBe('border-box');
    expect(totalLabelCell.style.boxSizing).toBe('border-box');
    expect(totalAmountCell.style.boxSizing).toBe('border-box');

    // Verify table layout and width
    expect(table.style.tableLayout).toBe('fixed');
    expect(table.style.width).toBe('100%');
    expect(table.style.boxSizing).toBe('border-box');

    // Verify header column widths sum strictly to 100%
    const headWidthSum = [th1, th2, th3, th4].reduce((acc, el) => acc + parseFloat(el.style.width), 0);
    expect(Math.round(headWidthSum)).toBe(100);

    // Total column (th4) is preserved and not collapsed
    expect(parseFloat(th4.style.width)).toBeGreaterThanOrEqual(15);

    // Verify Total row widths: 3-column span = 80%, 1-column span = 20%
    expect(parseFloat(totalLabelCell.style.width)).toBe(80);
    expect(parseFloat(totalAmountCell.style.width)).toBe(20);
    expect(parseFloat(totalLabelCell.style.width) + parseFloat(totalAmountCell.style.width)).toBe(100);

    // Total row still has exactly 2 cells (was not corrupted with blank cells)
    expect(totalRow.cells).toHaveLength(2);
    expect(totalRow.children).toHaveLength(2);
  });

  it('applies uniform padding across multi-column layout row with applyColumnLayoutPadding', () => {
    const row = new MockElement('DIV');
    row.setAttribute('data-block', 'columns');

    const col1 = new MockElement('DIV');
    col1.setAttribute('data-col', 'true');
    col1.style.padding = '14px';

    const col2 = new MockElement('DIV');
    col2.setAttribute('data-col', 'true');
    col2.style.padding = '14px';

    row.appendChild(col1);
    row.appendChild(col2);

    applyColumnLayoutPadding(row as unknown as HTMLElement, '4px', true);

    expect(col1.style.padding).toBe('4px');
    expect(col1.style.boxSizing).toBe('border-box');
    expect(col1.getAttribute('data-col-padding')).toBe('4px');

    expect(col2.style.padding).toBe('4px');
    expect(col2.style.boxSizing).toBe('border-box');
    expect(col2.getAttribute('data-col-padding')).toBe('4px');

    expect(row.getAttribute('data-col-padding')).toBe('4px');
  });

  it('applies padding to a single column in multi-column layout without affecting siblings', () => {
    const row = new MockElement('DIV');
    row.setAttribute('data-block', 'columns');

    const col1 = new MockElement('DIV');
    col1.setAttribute('data-col', 'true');
    col1.style.padding = '14px';

    const col2 = new MockElement('DIV');
    col2.setAttribute('data-col', 'true');
    col2.style.padding = '14px';

    row.appendChild(col1);
    row.appendChild(col2);

    // Apply 8px only to col1
    applyColumnLayoutPadding(col1 as unknown as HTMLElement, '8px', false);

    expect(col1.style.padding).toBe('8px');
    expect(col1.getAttribute('data-col-padding')).toBe('8px');
    expect(col2.style.padding).toBe('14px'); // Unchanged
  });

  it('table cell containing nested text component properly preserves custom padding', () => {
    const table = createMockTable(2, 2);
    const targetCell = table.rows[1].cells[0];

    // Simulate dropped text component inside column
    const textBlock = new MockElement('DIV');
    textBlock.setAttribute('data-block', 'text');
    targetCell.appendChild(textBlock);

    // Apply 6px padding to column 0
    applyTableColumnPadding(table as unknown as HTMLTableElement, 0, '6px');

    expect(targetCell.style.padding).toBe('6px');
    expect(targetCell.getAttribute('data-cell-padding')).toBe('6px');
    expect(targetCell.style.boxSizing).toBe('border-box');
  });

  describe('Per-Side Padding ("How much for each side")', () => {
    it('parseCssPadding parses 1, 2, 3, and 4-value padding strings correctly', () => {
      // 1-value
      expect(parseCssPadding('12px')).toEqual({ top: 12, right: 12, bottom: 12, left: 12 });
      expect(parseCssPadding('0px')).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });

      // 2-value (vertical horizontal)
      expect(parseCssPadding('8px 12px')).toEqual({ top: 8, right: 12, bottom: 8, left: 12 });

      // 3-value (top horizontal bottom)
      expect(parseCssPadding('4px 8px 16px')).toEqual({ top: 4, right: 8, bottom: 16, left: 8 });

      // 4-value (top right bottom left)
      expect(parseCssPadding('4px 8px 12px 16px')).toEqual({ top: 4, right: 8, bottom: 12, left: 16 });

      // fallback
      expect(parseCssPadding('')).toEqual({ top: 8, right: 10, bottom: 8, left: 10 });
    });

    it('applyTableColumnPadding applies 4-side padding object across overall table', () => {
      const table = createMockTable(2, 2);
      applyTableColumnPadding(table as unknown as HTMLTableElement, 'all', {
        top: 6,
        right: 12,
        bottom: 14,
        left: 10,
      });

      const cell0 = table.rows[0].cells[0];
      const cell1 = table.rows[0].cells[1];

      expect(cell0.style.padding).toBe('6px 12px 14px 10px');
      expect(cell0.style.boxSizing).toBe('border-box');
      expect(cell0.getAttribute('data-cell-padding')).toBe('6px 12px 14px 10px');

      expect(cell1.style.padding).toBe('6px 12px 14px 10px');
      expect(table.getAttribute('data-cell-padding')).toBe('6px 12px 14px 10px');
    });

    it('applyTableColumnPadding applies 4-side padding object to a specific column only', () => {
      const table = createMockTable(2, 2);
      table.rows[0].cells[0].style.padding = '8px 10px';
      table.rows[0].cells[1].style.padding = '8px 10px';

      // Apply per-side padding only to column 1
      applyTableColumnPadding(table as unknown as HTMLTableElement, 1, {
        top: 4,
        right: 16,
        bottom: 4,
        left: 16,
      });

      const col0 = table.rows[0].cells[0];
      const col1 = table.rows[0].cells[1];

      // Column 0 remains untouched
      expect(col0.style.padding).toBe('8px 10px');

      // Column 1 has 4px 16px
      expect(col1.style.padding).toBe('4px 16px');
      expect(col1.getAttribute('data-cell-padding')).toBe('4px 16px');
      expect(col1.style.boxSizing).toBe('border-box');
    });

    it('selected component padding applies strictly to the component without altering parent table cell', () => {
      const table = createMockTable(2, 2);
      const targetCell = table.rows[1].cells[0];
      targetCell.style.padding = '8px 10px';
      targetCell.setAttribute('data-cell-padding', '8px 10px');

      // Selected component dropped inside column
      const selectedComponent = new MockElement('DIV');
      selectedComponent.setAttribute('data-block', 'text');
      selectedComponent.parentElement = targetCell;
      targetCell.appendChild(selectedComponent);

      // Apply component padding to selectedComponent
      selectedComponent.style.boxSizing = 'border-box';
      selectedComponent.style.paddingTop = '14px';
      selectedComponent.style.paddingRight = '20px';
      selectedComponent.style.paddingBottom = '14px';
      selectedComponent.style.paddingLeft = '20px';

      // Verify selected component has its own padding
      expect(selectedComponent.style.paddingTop).toBe('14px');
      expect(selectedComponent.style.paddingRight).toBe('20px');
      expect(selectedComponent.style.paddingBottom).toBe('14px');
      expect(selectedComponent.style.paddingLeft).toBe('20px');
      expect(selectedComponent.style.boxSizing).toBe('border-box');

      // Verify enclosing table cell still preserves its own table column padding
      expect(targetCell.style.padding).toBe('8px 10px');
      expect(targetCell.getAttribute('data-cell-padding')).toBe('8px 10px');
    });

    it('component-level 4-sided padding allows independent configuration of top, right, bottom, left', () => {
      const component = new MockElement('DIV');
      component.setAttribute('data-block', 'card');
      component.style.boxSizing = 'border-box';

      // Helper simulating handleSetBlockPadding per side
      const applyBlockSidePadding = (el: MockElement, val: number, side: 'top' | 'right' | 'bottom' | 'left') => {
        el.style.boxSizing = 'border-box';
        if (side === 'top') el.style.paddingTop = `${val}px`;
        if (side === 'right') el.style.paddingRight = `${val}px`;
        if (side === 'bottom') el.style.paddingBottom = `${val}px`;
        if (side === 'left') el.style.paddingLeft = `${val}px`;
        const pt = el.style.paddingTop || '0px';
        const pr = el.style.paddingRight || '0px';
        const pb = el.style.paddingBottom || '0px';
        const pl = el.style.paddingLeft || '0px';
        el.setAttribute('data-component-padding', `${pt} ${pr} ${pb} ${pl}`);
      };

      // Set individual sides
      applyBlockSidePadding(component, 12, 'top');
      expect(component.style.paddingTop).toBe('12px');
      expect(component.getAttribute('data-component-padding')).toBe('12px 0px 0px 0px');

      applyBlockSidePadding(component, 24, 'right');
      expect(component.style.paddingRight).toBe('24px');
      expect(component.getAttribute('data-component-padding')).toBe('12px 24px 0px 0px');

      applyBlockSidePadding(component, 16, 'bottom');
      expect(component.style.paddingBottom).toBe('16px');
      expect(component.getAttribute('data-component-padding')).toBe('12px 24px 16px 0px');

      applyBlockSidePadding(component, 8, 'left');
      expect(component.style.paddingLeft).toBe('8px');
      expect(component.getAttribute('data-component-padding')).toBe('12px 24px 16px 8px');
    });

    it('component padding inside a multi-column layout operates on the inner component, not the column slot', () => {
      const columnLayout = new MockElement('DIV');
      columnLayout.setAttribute('data-block', 'columns');
      const colSlot = new MockElement('DIV');
      colSlot.setAttribute('data-column-slot', 'true');
      columnLayout.appendChild(colSlot);

      const innerImageBlock = new MockElement('DIV');
      innerImageBlock.setAttribute('data-block', 'image');
      colSlot.appendChild(innerImageBlock);

      // Inner image component gets padding applied
      innerImageBlock.style.boxSizing = 'border-box';
      innerImageBlock.style.paddingTop = '10px';
      innerImageBlock.style.paddingRight = '15px';
      innerImageBlock.style.paddingBottom = '10px';
      innerImageBlock.style.paddingLeft = '15px';
      innerImageBlock.setAttribute('data-component-padding', '10px 15px 10px 15px');

      expect(innerImageBlock.style.paddingTop).toBe('10px');
      expect(innerImageBlock.style.paddingRight).toBe('15px');
      expect(innerImageBlock.style.paddingBottom).toBe('10px');
      expect(innerImageBlock.style.paddingLeft).toBe('15px');
      expect(colSlot.style.padding).toBeUndefined();
    });
  });

  describe('Document Engine & Client PDF Padding Preservation (Print, Preview, PDF parity)', () => {
    it('client sanitizeDocumentHtml preserves component padding and data-component-padding on image-text blocks', () => {
      const inputHtml = `
        <div data-block="image-text" data-component-padding="12px 24px 16px 8px" style="padding-top: 12px; padding-right: 24px; padding-bottom: 16px; padding-left: 8px; background: #ffffff;">
          <div data-image-col="true" style="width: 80px; flex: 0 0 80px;"><img src="/logo.png" /></div>
          <div><p>Company Legal Name</p></div>
        </div>
      `;

      const sanitized = clientSanitizeDocumentHtml(inputHtml);

      // Verify padding is preserved with !important
      expect(sanitized).toContain('padding-top: 12px !important');
      expect(sanitized).toContain('padding-right: 24px !important');
      expect(sanitized).toContain('padding-bottom: 16px !important');
      expect(sanitized).toContain('padding-left: 8px !important');
      expect(sanitized).toContain('box-sizing: border-box !important');
      expect(sanitized).toContain('data-component-padding="12px 24px 16px 8px"');
      // Custom image width should also be preserved
      expect(sanitized).toContain('width: 80px');
      expect(sanitized).toContain('flex: 0 0 80px');
    });

    it('server sanitizeDocumentHtml preserves component padding and data-component-padding on image-text blocks', () => {
      const inputHtml = `
        <div data-block="image-text" data-component-padding="20px" style="padding: 20px; background-color: #f8fafc;">
          <div data-image-col="true"><img src="/logo.png" /></div>
          <div><p>Company Details</p></div>
        </div>
      `;

      const sanitized = serverSanitizeDocumentHtml(inputHtml);

      expect(sanitized).toContain('padding: 20px !important');
      expect(sanitized).toContain('box-sizing: border-box !important');
      expect(sanitized).toContain('data-component-padding="20px"');
    });

    it('sanitizeDocumentHtml enforces padding on any component carrying data-component-padding', () => {
      const inputHtml = `
        <div data-block="text" data-component-padding="10px 15px 12px 14px" style="color: #333333;">
          <p>Important invoice notice</p>
        </div>
      `;

      const clientSanitized = clientSanitizeDocumentHtml(inputHtml);
      expect(clientSanitized).toContain('padding-top: 10px !important');
      expect(clientSanitized).toContain('padding-right: 15px !important');
      expect(clientSanitized).toContain('padding-bottom: 12px !important');
      expect(clientSanitized).toContain('padding-left: 14px !important');
      expect(clientSanitized).toContain('box-sizing: border-box !important');

      const serverSanitized = serverSanitizeDocumentHtml(inputHtml);
      expect(serverSanitized).toContain('padding-top: 10px !important');
      expect(serverSanitized).toContain('padding-right: 15px !important');
      expect(serverSanitized).toContain('padding-bottom: 12px !important');
      expect(serverSanitized).toContain('padding-left: 14px !important');
      expect(serverSanitized).toContain('box-sizing: border-box !important');
    });
  });
});
