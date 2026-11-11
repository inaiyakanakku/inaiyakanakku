import { describe, it, expect } from 'vitest';
import {
  classifyClipboardHtml,
  findCaretLeafLine,
} from '../src/components/views/RichDocumentEditor';

class PasteMockElement {
  nodeType = 1;
  tagName: string;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  children: PasteMockElement[] = [];
  childNodes: PasteMockElement[] = [];
  parentElement: PasteMockElement | null = null;

  constructor(tagName: string, attrs: Record<string, string> = {}, style: Record<string, string> = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this.style = { ...style };
    if (Object.keys(style).length > 0 && !this.attributes.style) {
      this.attributes.style = Object.entries(style)
        .map(([k, v]) => `${k}: ${v}`)
        .join('; ');
    }
  }

  appendChild(child: PasteMockElement): PasteMockElement {
    child.parentElement = this;
    this.children.push(child);
    this.childNodes.push(child);
    return child;
  }

  getAttribute(name: string): string | null {
    return name in this.attributes ? this.attributes[name] : null;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  private matchesSimpleSelector(selector: string): boolean {
    const s = selector.trim();
    if (!s) return false;
    if (s.startsWith('[') && s.endsWith(']')) {
      const inner = s.slice(1, -1);
      const eqIdx = inner.indexOf('=');
      if (eqIdx === -1) {
        return this.hasAttribute(inner.trim());
      }
      const attr = inner.slice(0, eqIdx).trim();
      const val = inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      return this.getAttribute(attr) === val;
    }
    return this.tagName === s.toUpperCase();
  }

  querySelectorAll(selectorString: string): PasteMockElement[] {
    const selectors = selectorString.split(',').map((s) => s.trim()).filter(Boolean);
    const results: PasteMockElement[] = [];
    const walk = (el: PasteMockElement) => {
      for (const child of el.children) {
        if (selectors.some((sel) => sel === '*' || child.matchesSimpleSelector(sel))) {
          results.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return results;
  }

  querySelector(selectorString: string): PasteMockElement | null {
    return this.querySelectorAll(selectorString)[0] || null;
  }
}

describe('Canvas Paste Classification & Bank Details Containment', () => {
  it('treats inline cut Bank Details fragment (<strong> + <span>) as inline-only so it pastes at cursor', () => {
    const body = new PasteMockElement('BODY');
    body.appendChild(new PasteMockElement('STRONG'));
    body.appendChild(new PasteMockElement('SPAN'));

    const res = classifyClipboardHtml(body as unknown as HTMLElement, {
      isAtTop: false,
      hasCursorInCanvas: true,
    });

    expect(res.hasTable).toBe(false);
    expect(res.hasStructuralBlock).toBe(false);
    expect(res.isInlineOnly).toBe(true);
    expect(res.shouldSplitAsRootComponents).toBe(false);
  });

  it('treats two inline bank spans (.b-lbl + .b-val from grid template) as inline-only', () => {
    const body = new PasteMockElement('BODY');
    body.appendChild(new PasteMockElement('SPAN', { class: 'b-lbl' }));
    body.appendChild(new PasteMockElement('SPAN', { class: 'b-val' }));

    const res = classifyClipboardHtml(body as unknown as HTMLElement, {
      isAtTop: false,
      hasCursorInCanvas: true,
    });

    expect(res.isInlineOnly).toBe(true);
    expect(res.shouldSplitAsRootComponents).toBe(false);
  });

  it('does NOT hijack residual data-block="block" inline elements as structural components', () => {
    const body = new PasteMockElement('BODY');
    body.appendChild(new PasteMockElement('STRONG', { 'data-block': 'block' }));
    body.appendChild(new PasteMockElement('SPAN', { 'data-block': 'block' }));

    const res = classifyClipboardHtml(body as unknown as HTMLElement, {
      isAtTop: false,
      hasCursorInCanvas: true,
    });

    expect(res.hasStructuralBlock).toBe(false);
    expect(res.isInlineOnly).toBe(true);
    expect(res.shouldSplitAsRootComponents).toBe(false);
  });

  it('keeps multi-paragraph bank details paste inside container when cursor is active on canvas', () => {
    const body = new PasteMockElement('BODY');
    body.appendChild(new PasteMockElement('P'));
    body.appendChild(new PasteMockElement('P'));

    const res = classifyClipboardHtml(body as unknown as HTMLElement, {
      isAtTop: false,
      hasCursorInCanvas: true,
    });

    expect(res.hasTable).toBe(false);
    expect(res.hasStructuralBlock).toBe(false);
    expect(res.shouldSplitAsRootComponents).toBe(false);
  });

  it('keeps data-block="text" paragraphs scoped to cursor inside Bank Details instead of escaping', () => {
    const body = new PasteMockElement('BODY');
    const b1 = new PasteMockElement('DIV', { 'data-block': 'text' });
    b1.appendChild(new PasteMockElement('P'));
    const b2 = new PasteMockElement('DIV', { 'data-block': 'text' });
    b2.appendChild(new PasteMockElement('P'));
    body.appendChild(b1);
    body.appendChild(b2);

    const res = classifyClipboardHtml(body as unknown as HTMLElement, {
      isAtTop: false,
      hasCursorInCanvas: true,
    });

    expect(res.hasStructuralBlock).toBe(false);
    expect(res.shouldSplitAsRootComponents).toBe(false);
  });

  it('classifies pasted <table> as structural so separateEmbeddedTables protects nesting', () => {
    const body = new PasteMockElement('BODY');
    body.appendChild(new PasteMockElement('H2'));
    body.appendChild(new PasteMockElement('TABLE'));

    const res = classifyClipboardHtml(body as unknown as HTMLElement, {
      isAtTop: false,
      hasCursorInCanvas: true,
    });

    expect(res.hasTable).toBe(true);
    expect(res.shouldSplitAsRootComponents).toBe(true);
  });

  it('classifies explicit layout widgets (columns, line-items, spacer, button) as structural blocks', () => {
    for (const blockType of ['columns', 'line-items', 'totals', 'spacer', 'button', 'image']) {
      const body = new PasteMockElement('BODY');
      body.appendChild(new PasteMockElement('DIV', { 'data-block': blockType }));

      const res = classifyClipboardHtml(body as unknown as HTMLElement, {
        isAtTop: false,
        hasCursorInCanvas: true,
      });

      expect(res.hasStructuralBlock).toBe(true);
      expect(res.shouldSplitAsRootComponents).toBe(true);
    }
  });
});

describe('findCaretLeafLine inside Bank Details & Nested Containers', () => {
  it('resolves caret inside Bank Details <p> and stops without climbing to line-items wrapper', () => {
    const root = new PasteMockElement('DIV', { 'data-canvas-root': 'true' });
    const lineItems = new PasteMockElement('DIV', { 'data-block': 'line-items' });
    const totals = new PasteMockElement('DIV', { 'data-block': 'totals' }, { display: 'flex' });
    const bankCard = new PasteMockElement(
      'DIV',
      {},
      { flex: '1 1 0%', background: '#f8fafc', border: '1px solid #e2e8f0' }
    );
    const flexRow = new PasteMockElement('DIV', {}, { display: 'flex' });
    const linesWrap = new PasteMockElement('DIV', {}, { flex: '1' });
    const bankLine = new PasteMockElement('P');
    const strong = new PasteMockElement('STRONG');

    bankLine.appendChild(strong);
    linesWrap.appendChild(bankLine);
    flexRow.appendChild(linesWrap);
    bankCard.appendChild(flexRow);
    totals.appendChild(bankCard);
    lineItems.appendChild(totals);
    root.appendChild(lineItems);

    const found = findCaretLeafLine(
      strong as unknown as Node,
      root as unknown as HTMLElement
    );
    expect(found).toBe(bankLine as unknown as HTMLElement);
  });

  it('resolves Enter-created empty <div><br></div> directly inside Bank Card as a replaceable line', () => {
    const root = new PasteMockElement('DIV', { 'data-canvas-root': 'true' });
    const totals = new PasteMockElement('DIV', { 'data-block': 'totals' }, { display: 'flex' });
    const bankCard = new PasteMockElement(
      'DIV',
      {},
      { flex: '1 1 0%', background: '#f8fafc', border: '1px solid #e2e8f0' }
    );
    const heading = new PasteMockElement('H4');
    const emptyEnterDiv = new PasteMockElement('DIV');
    emptyEnterDiv.appendChild(new PasteMockElement('BR'));
    const flexRow = new PasteMockElement('DIV', {}, { display: 'flex' });
    flexRow.appendChild(new PasteMockElement('DIV', {}, { flex: '1' }));

    bankCard.appendChild(heading);
    bankCard.appendChild(emptyEnterDiv);
    bankCard.appendChild(flexRow);
    totals.appendChild(bankCard);
    root.appendChild(totals);

    const found = findCaretLeafLine(
      emptyEnterDiv as unknown as Node,
      root as unknown as HTMLElement
    );
    expect(found).toBe(emptyEnterDiv as unknown as HTMLElement);
  });

  it('returns null rather than treating flex-child linesWrap container as a replaceable line when emptied', () => {
    const root = new PasteMockElement('DIV', { 'data-canvas-root': 'true' });
    const bankCard = new PasteMockElement('DIV', {}, { background: '#f8fafc' });
    const flexRow = new PasteMockElement('DIV', {}, { display: 'flex' });
    const linesWrap = new PasteMockElement('DIV', {}, { flex: '1' });
    const br = new PasteMockElement('BR');

    linesWrap.appendChild(br);
    flexRow.appendChild(linesWrap);
    bankCard.appendChild(flexRow);
    root.appendChild(bankCard);

    const found = findCaretLeafLine(
      linesWrap as unknown as Node,
      root as unknown as HTMLElement
    );
    expect(found).toBeNull();
  });

  it('returns null rather than treating .bank-details-box container itself as a leaf line', () => {
    const root = new PasteMockElement('DIV', { 'data-canvas-root': 'true' });
    const box = new PasteMockElement('DIV', { class: 'bank-details-box' });
    const br = new PasteMockElement('BR');
    box.appendChild(br);
    root.appendChild(box);

    const found = findCaretLeafLine(
      box as unknown as Node,
      root as unknown as HTMLElement
    );
    expect(found).toBeNull();
  });
});
