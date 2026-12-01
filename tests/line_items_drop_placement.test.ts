import { describe, it, expect } from 'vitest';
import {
  getSheetContentContainer,
  isFlexOrGridContainer,
  resolveFullRowDropTarget,
} from '../src/components/views/RichDocumentEditor.tsx';

function makeEl(tag: string, { attrs = {}, styles = {}, className = '', children = [] }: {
  attrs?: Record<string, string>;
  styles?: Record<string, string>;
  className?: string;
  children?: any[];
} = {}) {
  const el: any = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    className,
    style: { ...styles },
    children: [],
    parentElement: null as any,
    parentNode: null as any,
    get firstElementChild() {
      return this.children[0] || null;
    },
    getAttribute(k: string) {
      return attrs[k] ?? null;
    },
    hasAttribute(k: string) {
      return Object.prototype.hasOwnProperty.call(attrs, k);
    },
    contains(target: any): boolean {
      if (!target) return false;
      if (target === el) return true;
      return el.children.some((c: any) => c.contains(target));
    },
    closest(selector: string) {
      const selectors = selector.split(',').map((s) => s.trim());
      let cur: any = el;
      while (cur) {
        for (const s of selectors) {
          if (s === 'table' && cur.tagName === 'TABLE') return cur;
          if (s === 'td' && cur.tagName === 'TD') return cur;
          if (s === 'th' && cur.tagName === 'TH') return cur;
          if (s === '[data-block="line-items"]' && cur.getAttribute('data-block') === 'line-items') return cur;
          if (s === '[data-line-items="true"]' && cur.getAttribute('data-line-items') === 'true') return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    },
    appendChild(child: any) {
      child.parentElement = el;
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
  };
  for (const c of children) {
    el.appendChild(c);
  }
  return el;
}

describe('RichDocumentEditor Full-Row Drop Target Resolution (Line Items & Flex/Table Sections)', () => {
  it('promotes inner flex children (.header-grid / .totals-bank-grid / display:flex / [data-block="columns"]) to the full-row section container inside .swipe-invoice-sheet', () => {
    const leftCol = makeEl('div', { className: 'company-col', children: [makeEl('p')] });
    const rightCol = makeEl('div', { className: 'invoice-meta-col', children: [makeEl('p')] });
    const headerGrid = makeEl('div', {
      className: 'header-grid',
      styles: { display: 'flex' },
      attrs: { style: 'display: flex; gap: 20px;' },
      children: [leftCol, rightCol],
    });

    const totalsLeft = makeEl('div', { className: 'left-pane', children: [makeEl('p')] });
    const totalsRight = makeEl('div', { className: 'right-pane', children: [makeEl('div')] });
    const totalsGrid = makeEl('div', {
      className: 'totals-bank-grid',
      attrs: { 'data-block': 'totals', style: 'display: flex;' },
      children: [totalsLeft, totalsRight],
    });

    const colLeft = makeEl('div', { attrs: { 'data-col': 'true' }, children: [makeEl('p')] });
    const colRight = makeEl('div', { attrs: { 'data-col': 'true' }, children: [makeEl('p')] });
    const columnsRow = makeEl('div', {
      attrs: { 'data-block': 'columns', style: 'display: flex;' },
      children: [colLeft, colRight],
    });

    const sheet = makeEl('div', {
      className: 'swipe-invoice-sheet',
      children: [headerGrid, columnsRow, totalsGrid],
    });
    const root = makeEl('div', {
      attrs: { 'data-canvas-root': 'true' },
      children: [sheet],
    });

    expect(getSheetContentContainer(root)).toBe(sheet);
    expect(isFlexOrGridContainer(headerGrid)).toBe(true);
    expect(isFlexOrGridContainer(totalsGrid)).toBe(true);
    expect(isFlexOrGridContainer(columnsRow)).toBe(true);

    // Dropping Line Items on top of the left flex child must resolve to the full section container (NOT leftCol)
    expect(resolveFullRowDropTarget(leftCol, root)).toBe(headerGrid);
    expect(resolveFullRowDropTarget(leftCol.children[0], root)).toBe(headerGrid);
    expect(resolveFullRowDropTarget(totalsLeft, root)).toBe(totalsGrid);
    expect(resolveFullRowDropTarget(colLeft.children[0], root)).toBe(columnsRow);
  });

  it('escapes HTML layout tables (td/tr/table) so full-row drops sit above/below the section table rather than inside the left cell', () => {
    const innerPara = makeEl('p');
    const leftCell = makeEl('td', { children: [innerPara] });
    const rightCell = makeEl('td', { children: [makeEl('p')] });
    const tr = makeEl('tr', { children: [leftCell, rightCell] });
    const tbody = makeEl('tbody', { children: [tr] });
    const layoutTable = makeEl('table', { children: [tbody] });
    const footerSection = makeEl('div', { attrs: { 'data-block': 'footer' } });

    const sheet = makeEl('div', {
      className: 'swipe-invoice-sheet',
      children: [layoutTable, footerSection],
    });
    const root = makeEl('div', {
      attrs: { 'data-canvas-root': 'true' },
      children: [sheet],
    });

    expect(resolveFullRowDropTarget(innerPara, root)).toBe(layoutTable);
    expect(resolveFullRowDropTarget(leftCell, root)).toBe(layoutTable);
    expect(resolveFullRowDropTarget(footerSection, root)).toBe(footerSection);
  });
});
