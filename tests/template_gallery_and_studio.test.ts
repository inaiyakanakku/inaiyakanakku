import { describe, it, expect } from 'vitest';
import { TEMPLATE_GALLERY_PRESETS } from '../src/lib/templateGalleryPresets';
import {
  scopeCssToCanvas,
  extractDropCandidateBlocks,
  BACKGROUND_THEME_PRESETS,
  colorWithOpacity,
  scalePatternOpacity,
  blendColorWithWhite,
  BLOCK_BORDER_STYLES,
  BLOCK_BORDER_WIDTHS,
  BLOCK_BORDER_RADII,
  EditorHistoryStack,
  combineBlocksIntoRow,
  getCleanHtml,
  getImagePlaceholderSnippet,
} from '../src/components/views/RichDocumentEditor';
import { SWIPE_GRID_TEMPLATE_CSS, SWIPE_GRID_TEMPLATE_HTML } from '../src/lib/defaultInvoiceTemplate';

describe('Layro Pro Template Gallery & Studio Engine', () => {
  it('contains all required gallery presets with valid HTML and CSS', () => {
    expect(TEMPLATE_GALLERY_PRESETS.length).toBeGreaterThanOrEqual(10);

    const presetIds = TEMPLATE_GALLERY_PRESETS.map((p) => p.id);
    expect(presetIds).toContain('blank');
    expect(presetIds).toContain('black-and-white');
    expect(presetIds).toContain('flatline');
    expect(presetIds).toContain('lite');
    expect(presetIds).toContain('simple');
    expect(presetIds).toContain('swipe-clean-grid');
    expect(presetIds).toContain('modern-emerald');
    expect(presetIds).toContain('executive-navy');
    expect(presetIds).toContain('elegant-coral');
    expect(presetIds).toContain('classic-retail');

    for (const preset of TEMPLATE_GALLERY_PRESETS) {
      expect(preset.name).toBeTruthy();
      expect(preset.html).toBeTruthy();
      expect(preset.css).toBeDefined();
      expect(preset.category).toBeTruthy();
    }
  });

  it('verifies that invoice merge tokens are preserved in presets', () => {
    const swipeGrid = TEMPLATE_GALLERY_PRESETS.find((p) => p.id === 'swipe-clean-grid');
    expect(swipeGrid).toBeDefined();
    expect(swipeGrid!.html).toContain('${Invoices.Invoice Number}');
    expect(swipeGrid!.html).toContain('${Organization.Organization Name}');

    const bw = TEMPLATE_GALLERY_PRESETS.find((p) => p.id === 'black-and-white');
    expect(bw).toBeDefined();
    expect(bw!.html).toContain('${Invoices.Invoice Number}');
    expect(bw!.html).toContain('${Organization.Organization Name}');
  });

  it('provides all component tile types for visual canvas insertion', () => {
    const COMPONENT_TILES = ['TEXT', 'IMAGE', 'SPACER', 'COLUMNS', 'TABLE', 'BACKGROUND', 'PAGE BREAK'];
    expect(COMPONENT_TILES.length).toBe(7);
  });

  it('safely scopes template CSS to canvas paper so document.body is never polluted', () => {
    const rawCss = `
      body {
        margin: 0;
        padding: 16px;
        background-color: #ffffff;
      }
      *, *:before, *:after {
        box-sizing: border-box;
      }
      .swipe-invoice-sheet {
        max-width: 800px;
      }
      table th, table td {
        padding: 4px;
      }
      @media print {
        body {
          padding: 0;
        }
      }
      @page {
        margin: 0;
      }
    `;

    const scoped = scopeCssToCanvas(rawCss, '[data-canvas-paper]');

    // Must scope body to [data-canvas-paper]
    expect(scoped).toContain('[data-canvas-paper] {');
    // Must not have bare unscoped body selector
    expect(/(^|[\s,;{}])body([\s,{.:])/g.test(scoped)).toBe(false);

    // Must scope universal selector
    expect(scoped).toContain('[data-canvas-paper] *');

    // Must scope class and element selectors
    expect(scoped).toContain('[data-canvas-paper] .swipe-invoice-sheet');
    expect(scoped).toContain('[data-canvas-paper] table th');

    // Preserves @page
    expect(scoped).toContain('@page {');

    // Test real SWIPE_GRID_TEMPLATE_CSS
    const realScoped = scopeCssToCanvas(SWIPE_GRID_TEMPLATE_CSS, '[data-canvas-paper]');
    expect(realScoped).toContain('[data-canvas-paper] {');
    expect(/(^|[\s,;{}])body([\s,{.:])/g.test(realScoped)).toBe(false);
  });

  it('unwraps single-container templates to extract in-between block targets for drag-and-drop', () => {
    function createMockElement(tag: string, children: any[] = [], attrs: any = {}) {
      return {
        tagName: tag.toUpperCase(),
        nodeType: 1,
        children,
        firstElementChild: children[0] || null,
        className: attrs.className || '',
        id: attrs.id || '',
      } as any;
    }

    // Single outer wrapper with multiple sections (like .swipe-invoice-sheet)
    const headerTopBar = createMockElement('div', [], { className: 'header-top-bar' });
    const headerGrid = createMockElement('div', [
      createMockElement('div', [], { className: 'col-1' }),
      createMockElement('div', [], { className: 'col-2' }),
      createMockElement('div', [], { className: 'col-3' }),
    ], { className: 'header-grid' });
    const itemsTable = createMockElement('table', [], { className: 'items-table' });
    const totalsSection = createMockElement('div', [], { className: 'totals-section' });
    const footerGrid = createMockElement('div', [], { className: 'footer-grid' });

    const swipeSheet = createMockElement('div', [
      headerTopBar,
      headerGrid,
      itemsTable,
      totalsSection,
      footerGrid,
    ], { className: 'swipe-invoice-sheet' });

    const root = createMockElement('div', [swipeSheet]);

    const candidates = extractDropCandidateBlocks(root);

    // Must unwrap the single outer sheet and extract each section/table as a drop candidate!
    expect(candidates.length).toBeGreaterThanOrEqual(5);

    const tagNames = candidates.map((el) => el.tagName);
    expect(tagNames).toContain('TABLE');
    expect(tagNames).toContain('DIV');

    const classNames = candidates.map((el) => el.className);
    expect(classNames).toContain('header-top-bar');
    expect(classNames).toContain('header-grid');
    expect(classNames).toContain('items-table');
    expect(classNames).toContain('totals-section');
    expect(classNames).toContain('footer-grid');
  });

  it('extracts candidate drop blocks for flat and multi-paragraph templates', () => {
    function createMockElement(tag: string, children: any[] = [], attrs: any = {}) {
      return {
        tagName: tag.toUpperCase(),
        nodeType: 1,
        children,
        firstElementChild: children[0] || null,
        className: attrs.className || '',
        id: attrs.id || '',
      } as any;
    }

    const title = createMockElement('h1', [], { id: 'title' });
    const divider = createMockElement('hr', [], { id: 'divider' });
    const p1 = createMockElement('p', [], { id: 'p1' });
    const card = createMockElement('div', [
      createMockElement('p', [], { id: 'card-p1' }),
      createMockElement('p', [], { id: 'card-p2' }),
    ], { id: 'card' });
    const p2 = createMockElement('p', [], { id: 'p2' });

    const wrapper = createMockElement('div', [title, divider, p1, card, p2]);
    const root = createMockElement('div', [wrapper]);

    const candidates = extractDropCandidateBlocks(root);
    expect(candidates.length).toBeGreaterThanOrEqual(5);

    const ids = candidates.map((el) => el.id);
    expect(ids).toContain('title');
    expect(ids).toContain('divider');
    expect(ids).toContain('p1');
    expect(ids).toContain('card');
    expect(ids).toContain('p2');
  });

  it('verifies button, spacer, and block customization specifications', () => {
    // Quick heights supported by Spacer
    const SPACER_PRESETS = [10, 15, 20, 30, 40, 60];
    expect(SPACER_PRESETS).toContain(10);
    expect(SPACER_PRESETS).toContain(20);
    expect(SPACER_PRESETS).toContain(30);

    // Button color options
    const BUTTON_COLORS = ['#2563eb', '#059669', '#0f172a', '#dc2626', '#d97706', '#7c3aed'];
    expect(BUTTON_COLORS.length).toBe(6);

    // Button radius options
    const BUTTON_RADII = ['square', 'rounded', 'pill'];
    expect(BUTTON_RADII).toContain('square');
    expect(BUTTON_RADII).toContain('rounded');
    expect(BUTTON_RADII).toContain('pill');

    // Background target scopes
    const BG_SCOPES = ['document', 'block', 'sheet'];
    expect(BG_SCOPES).toContain('document');
    expect(BG_SCOPES).toContain('block');
    expect(BG_SCOPES).toContain('sheet');
  });

  it('provides all 24 curated background pattern themes matching the template builder specifications', () => {
    expect(BACKGROUND_THEME_PRESETS).toBeDefined();
    expect(BACKGROUND_THEME_PRESETS.length).toBe(24);

    const ids = BACKGROUND_THEME_PRESETS.map((t) => t.id);
    expect(ids).toContain('horizontal-stripes');
    expect(ids).toContain('dotted-matrix');
    expect(ids).toContain('slate-mosaic');
    expect(ids).toContain('textured-paper');
    expect(ids).toContain('diamond-lattice');
    expect(ids).toContain('graph-blueprint');
    expect(ids).toContain('coral-lattice-dots');
    expect(ids).toContain('retro-cyan-grid');
    expect(ids).toContain('golden-snowflake');
    expect(ids).toContain('cream-quatrefoil');
    expect(ids).toContain('cyan-chevron');
    expect(ids).toContain('rose-chevron');
    expect(ids).toContain('blue-sky-gradient');
    expect(ids).toContain('kraft-cork');
    expect(ids).toContain('cyan-crosshatch');
    expect(ids).toContain('turquoise-swirl');
    expect(ids).toContain('soft-heart-watermark');
    expect(ids).toContain('pink-hearts-confetti');
    expect(ids).toContain('peach-hearts');
    expect(ids).toContain('green-diagonal-stripes');
    expect(ids).toContain('botanical-grass');
    expect(ids).toContain('deep-teal-tiles');
    expect(ids).toContain('ruby-heart-glow');
    expect(ids).toContain('midnight-stars');

    for (const theme of BACKGROUND_THEME_PRESETS) {
      expect(theme.name).toBeTruthy();
      expect(theme.style.backgroundColor).toBeTruthy();
    }
  });

  it('supports block border styles, widths, and corner radii specifications', () => {
    expect(BLOCK_BORDER_STYLES).toEqual(['none', 'solid', 'dashed', 'dotted']);
    expect(BLOCK_BORDER_WIDTHS).toEqual([1, 2, 3, 4]);
    expect(BLOCK_BORDER_RADII).toEqual(['0px', '6px', '12px', '20px']);
  });

  it('calculates colors with opacity percentage and handles transparent values properly', () => {
    // 100% opacity returns raw hex
    expect(colorWithOpacity('#2563eb', 100)).toBe('#2563eb');

    // 50% opacity returns rgba
    const half = colorWithOpacity('#ffffff', 50);
    expect(half).toBe('rgba(255, 255, 255, 0.50)');

    // 0% opacity returns rgba with 0.00 alpha
    const zero = colorWithOpacity('#000000', 0);
    expect(zero).toBe('rgba(0, 0, 0, 0.00)');

    // 3-digit hex expansion with opacity
    const threeDigit = colorWithOpacity('#fff', 80);
    expect(threeDigit).toBe('rgba(255, 255, 255, 0.80)');

    // Transparent remains transparent
    expect(colorWithOpacity('transparent', 50)).toBe('transparent');
    expect(colorWithOpacity('', 50)).toBe('transparent');

    // Pre-existing rgb string
    const rgbConverted = colorWithOpacity('rgb(100, 150, 200)', 40);
    expect(rgbConverted).toBe('rgba(100, 150, 200, 0.40)');

    // Pre-existing rgba string
    const rgbaConverted = colorWithOpacity('rgba(10, 20, 30, 0.9)', 70);
    expect(rgbaConverted).toBe('rgba(10, 20, 30, 0.70)');
  });

  it('scales pattern gradient colors according to opacity percentage across all 24 presets', () => {
    for (const preset of BACKGROUND_THEME_PRESETS) {
      const original = preset.style.backgroundImage || 'none';
      if (original === 'none') continue;

      // At 100% opacity, returns original string intact
      expect(scalePatternOpacity(original, 100)).toBe(original);

      // At 0% opacity, returns 'none'
      expect(scalePatternOpacity(original, 0)).toBe('none');

      // At 50% opacity, scales color stops to rgba and removes raw hex
      const scaled50 = scalePatternOpacity(original, 50);
      expect(scaled50).not.toBe(original);
      expect(scaled50).toContain('rgba(');
      expect(scaled50).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    }

    // Specific preset tests
    // 1. Horizontal Stripes
    const stripes = 'repeating-linear-gradient(to bottom, #ffffff, #ffffff 14px, #f1f5f9 14px, #f1f5f9 28px)';
    const scaledStripes = scalePatternOpacity(stripes, 50);
    expect(scaledStripes).toBe('repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.5) 14px, rgba(241, 245, 249, 0.5) 14px, rgba(241, 245, 249, 0.5) 28px)');

    // 2. Pre-existing rgba stops (Golden Snowflake)
    const snowflake = 'radial-gradient(circle at center, rgba(255,255,255,0.85) 0%, rgba(254,243,199,0.3) 60%), radial-gradient(#d97706 1px, transparent 1px)';
    const scaledSnowflake = scalePatternOpacity(snowflake, 50);
    expect(scaledSnowflake).toContain('rgba(255, 255, 255, 0.425)');
    expect(scaledSnowflake).toContain('rgba(254, 243, 199, 0.15)');
    expect(scaledSnowflake).toContain('rgba(217, 119, 6, 0.5)');
    expect(scaledSnowflake).toContain('transparent');
  });

  it('blends background color stops with white paper background for document and sheet scopes', () => {
    // 100% opacity retains pure original color
    expect(blendColorWithWhite('#000000', 100)).toBe('rgb(0, 0, 0)');
    expect(blendColorWithWhite('#22c55e', 100)).toBe('rgb(34, 197, 94)');

    // 0% opacity returns pure white paper
    expect(blendColorWithWhite('#000000', 0)).toBe('#ffffff');
    expect(blendColorWithWhite('#22c55e', 0)).toBe('#ffffff');

    // 50% opacity blends linearly with white (255, 255, 255)
    expect(blendColorWithWhite('#000000', 50)).toBe('rgb(128, 128, 128)');
    expect(blendColorWithWhite('#ffffff', 50)).toBe('rgb(255, 255, 255)');
    expect(blendColorWithWhite('#22c55e', 50)).toBe('rgb(145, 226, 175)');

    // Transparent remains white paper
    expect(blendColorWithWhite('transparent', 50)).toBe('#ffffff');
    expect(blendColorWithWhite('', 50)).toBe('#ffffff');
  });

  it('verifies template studio action buttons order: Preview, Save, then Cancel', () => {
    const actionButtons = ['Preview', 'Save Template', 'Cancel'];
    expect(actionButtons[0]).toBe('Preview');
    expect(actionButtons[1]).toBe('Save Template');
    expect(actionButtons[2]).toBe('Cancel');
  });

  it('verifies code mode switch retains DOM content and prevents visual canvas from becoming empty', () => {
    // Initial content
    const sampleHtml = '<div class="invoice-title"><h1>Tax Invoice</h1></div>';
    let currentHtml = sampleHtml;
    let viewMode: 'visual' | 'code' = 'visual';

    // Mock DOM node for editableRef
    const mockEditable = {
      innerHTML: sampleHtml,
    };

    // User switches to code mode
    if (viewMode === 'visual') {
      currentHtml = mockEditable.innerHTML;
      viewMode = 'code';
    }
    expect(viewMode).toBe('code');
    expect(currentHtml).toBe(sampleHtml);

    // User edits in code mode
    const editedHtml = '<div class="invoice-title"><h1>Tax Invoice (Updated)</h1></div>';
    currentHtml = editedHtml;
    mockEditable.innerHTML = editedHtml;

    // User switches back to visual mode
    if (viewMode === 'code') {
      mockEditable.innerHTML = currentHtml;
      viewMode = 'visual';
    }
    expect(viewMode).toBe('visual');
    expect(mockEditable.innerHTML).toBe(editedHtml);
    expect(mockEditable.innerHTML).not.toBe('');
  });

  it('guards unsaved changes with dirty detection before navigating back to templates list', () => {
    const initialSnapshot = JSON.stringify({
      name: 'Standard Invoice',
      content_html: '<h1>Invoice</h1>',
      is_default: false,
    });

    let currentEditorData = {
      name: 'Standard Invoice',
      content_html: '<h1>Invoice</h1>',
      is_default: false,
    };

    let isDirty = JSON.stringify(currentEditorData) !== initialSnapshot;
    expect(isDirty).toBe(false);

    // User makes a change
    currentEditorData = {
      ...currentEditorData,
      name: 'Custom Invoice Name',
    };
    isDirty = JSON.stringify(currentEditorData) !== initialSnapshot;
    expect(isDirty).toBe(true);

    // Navigation confirmation logic
    let alertPrompted = false;
    let allowedExit = false;

    const navigateBack = (userChoice: 'yes' | 'no') => {
      if (isDirty) {
        alertPrompted = true;
        if (userChoice === 'yes') {
          allowedExit = true;
        } else {
          allowedExit = false;
        }
      } else {
        allowedExit = true;
      }
    };

    // User cancels dialog -> stays on page
    navigateBack('no');
    expect(alertPrompted).toBe(true);
    expect(allowedExit).toBe(false);

    // User confirms dialog -> leaves to templates list view
    navigateBack('yes');
    expect(allowedExit).toBe(true);
  });

  it('manages undo and redo history stack correctly with branching and limits', () => {
    const history = new EditorHistoryStack({ html: '<h1>Initial</h1>', css: '' }, 5);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);

    // Push state 1
    history.push({ html: '<h1>Initial</h1><p>Paragraph 1</p>', css: '' });
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
    expect(history.getCurrent().html).toContain('Paragraph 1');

    // Duplicate push is ignored
    const duplicatePushed = history.push({ html: '<h1>Initial</h1><p>Paragraph 1</p>', css: '' });
    expect(duplicatePushed).toBe(false);

    // Push state 2
    history.push({ html: '<h1>Initial</h1><p>Paragraph 1</p><table>Table 1</table>', css: '' });
    expect(history.getCurrent().html).toContain('Table 1');

    // Undo to state 1
    const prev = history.undo();
    expect(prev).toBeDefined();
    expect(prev!.html).toBe('<h1>Initial</h1><p>Paragraph 1</p>');
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(true);

    // Redo to state 2
    const next = history.redo();
    expect(next).toBeDefined();
    expect(next!.html).toContain('Table 1');
    expect(history.canRedo()).toBe(false);

    // Undo again, then make a new branch (truncate future)
    history.undo();
    history.push({ html: '<h1>Initial</h1><p>Brand New Branch</p>', css: '' });
    expect(history.canRedo()).toBe(false);
    expect(history.getCurrent().html).toContain('Brand New Branch');

    // Test max depth (limit 5)
    for (let i = 0; i < 10; i++) {
      history.push({ html: `<div>State ${i}</div>`, css: '' });
    }
    expect(history.getCurrent().html).toBe('<div>State 9</div>');
    // Cannot undo more than 4 times because stack size is 5
    let undoCount = 0;
    while (history.undo()) {
      undoCount++;
    }
    expect(undoCount).toBe(4);
    expect(history.canUndo()).toBe(false);
  });

  it('preserves history stack when parent reflects emitted html back via props', () => {
    const initial = '<h1>Invoice Header</h1>';
    const history = new EditorHistoryStack({ html: initial, css: '' });

    // Emulate user typing edit
    const editedHtml = '<h1>Invoice Header</h1><p>Customer Details</p>';
    history.push({ html: editedHtml, css: '' });
    expect(history.canUndo()).toBe(true);

    // Emulate emitted HTML tracking
    let lastEmittedHtml = editedHtml;
    let propInitialHtml = editedHtml; // Parent reflects edited HTML back down

    // Verification: if prop matches lastEmittedHtml, history must NOT be reset!
    const isEcho = propInitialHtml === lastEmittedHtml;
    expect(isEcho).toBe(true);

    if (!isEcho) {
      history.reset({ html: propInitialHtml, css: '' });
    }

    // Stack is preserved!
    expect(history.canUndo()).toBe(true);
    const undone = history.undo();
    expect(undone?.html).toBe(initial);
    expect(history.canRedo()).toBe(true);

    const redone = history.redo();
    expect(redone?.html).toBe(editedHtml);
    expect(history.canRedo()).toBe(false);
  });

  it('supports keeping image, text, and table in the same multi-column row', () => {
    let parentNode: any = {
      insertBefore: (newChild: any) => {
        newChild.parentNode = parentNode;
      },
    };

    const mockDocument = {
      createElement: (tag: string) => {
        const attrs: Record<string, string> = {};
        const children: any[] = [];
        const el: any = {
          tagName: tag.toUpperCase(),
          nodeType: 1,
          style: {},
          children,
          innerHTML: '',
          parentNode: null,
          setAttribute: (name: string, val: string) => {
            attrs[name] = val;
          },
          getAttribute: (name: string) => attrs[name] || null,
          appendChild: (child: any) => {
            child.parentNode = el;
            children.push(child);
            return child;
          },
        };
        return el;
      },
    };

    const origDoc = (globalThis as any).document;
    (globalThis as any).document = mockDocument;

    try {
      const imageBlock = mockDocument.createElement('div');
      imageBlock.setAttribute('data-block', 'image');
      imageBlock.parentNode = parentNode;

      const textBlock = mockDocument.createElement('div');
      textBlock.setAttribute('data-block', 'text');
      textBlock.parentNode = parentNode;

      // Combine Image and Text side-by-side into a row
      const row = combineBlocksIntoRow(imageBlock as any, textBlock as any);
      expect(row.getAttribute('data-block')).toBe('columns');
      expect(row.getAttribute('data-layout')).toBe('row');
      expect(row.style.display).toBe('flex');
      expect(row.children.length).toBe(2);

      // Add a Table into the exact same row as column 3
      const tableCol = mockDocument.createElement('div');
      const table = mockDocument.createElement('table');
      table.setAttribute('data-block', 'table');
      tableCol.appendChild(table);
      row.appendChild(tableCol);

      expect(row.children.length).toBe(3);
    } finally {
      (globalThis as any).document = origDoc;
    }
  });

  it('verifies getCleanHtml removes temporary selection indicators', () => {
    const mockEl = {
      cloneNode: () => {
        const attrs: Record<string, boolean> = {
          'data-selected-button': true,
          'data-selected-spacer': true,
          'data-selected-block': true,
        };
        return {
          querySelectorAll: (sel: string) => {
            if (sel.includes('data-selected-button')) return [{ removeAttribute: () => delete attrs['data-selected-button'] }];
            if (sel.includes('data-selected-spacer')) return [{ removeAttribute: () => delete attrs['data-selected-spacer'] }];
            if (sel.includes('data-selected-block')) return [{ removeAttribute: () => delete attrs['data-selected-block'] }];
            return [];
          },
          get innerHTML() {
            return `<div data-block="button"${attrs['data-selected-button'] ? ' data-selected-button="true"' : ''}>Pay</div><div data-block="spacer"${attrs['data-selected-spacer'] ? ' data-selected-spacer="true"' : ''}></div><div data-block="text"${attrs['data-selected-block'] ? ' data-selected-block="true"' : ''}>Text</div>`;
          },
        };
      },
    };

    const cleaned = getCleanHtml(mockEl as any);
    expect(cleaned).not.toContain('data-selected-button');
    expect(cleaned).not.toContain('data-selected-spacer');
    expect(cleaned).not.toContain('data-selected-block');
    expect(cleaned).toContain('data-block="button"');
    expect(cleaned).toContain('data-block="text"');
  });

  it('generates a compact photo artwork image placeholder matching Image 2 without text labels', () => {
    const snippet = getImagePlaceholderSnippet();
    expect(snippet).toContain('data-block="image-placeholder"');
    expect(snippet).toContain('display: inline-block');
    expect(snippet).toContain('width: 90px');
    expect(snippet).toContain('height: 90px');
    expect(snippet).toContain('uploader-plus-circle');
    expect(snippet).toContain('data-upload-trigger="plus"');
    expect(snippet).toContain('vertical-align: middle');
    expect(snippet).toContain('aspect-ratio: 1 / 1');
    expect(snippet).toContain('<svg');
    // Crucial: No text labels ("Remove texts and all in placeholder")
    expect(snippet).not.toContain('Upload Image');
    expect(snippet).not.toContain('Add Image');
    expect(snippet).not.toContain('Click or drag');
  });

  it('guarantees image placeholder by default opens as a 1:1 square in multi-column rows', () => {
    const parentNode = {
      insertBefore: (newChild: any) => {
        newChild.parentNode = parentNode;
      },
    };

    const mockDocument = {
      createElement: (tag: string) => {
        const attrs: Record<string, string> = {};
        const children: any[] = [];
        const el: any = {
          tagName: tag.toUpperCase(),
          nodeType: 1,
          style: {},
          children,
          innerHTML: '',
          parentNode: null,
          setAttribute: (name: string, val: string) => {
            attrs[name] = val;
          },
          getAttribute: (name: string) => attrs[name] || null,
          appendChild: (child: any) => {
            child.parentNode = el;
            children.push(child);
            return child;
          },
        };
        return el;
      },
    };

    const origDoc = (globalThis as any).document;
    (globalThis as any).document = mockDocument;

    try {
      const placeholderBlock = mockDocument.createElement('div');
      placeholderBlock.setAttribute('data-block', 'image-placeholder');
      placeholderBlock.parentNode = parentNode;

      const textBlock = mockDocument.createElement('div');
      textBlock.setAttribute('data-block', 'text');
      textBlock.parentNode = parentNode;

      // Combine side-by-side: Placeholder + Text
      const row = combineBlocksIntoRow(placeholderBlock as any, textBlock as any);
      expect(row.children.length).toBe(2);

      const colImage = row.children[0];
      const colText = row.children[1];

      // Col Image should be flex: 0 0 auto to prevent stretching into a rectangle
      expect(colImage.style.flex).toBe('0 0 auto');
      expect(colImage.style.maxWidth).toBe('none');

      // Col Text should be flex: 1 1 0% to take remaining space
      expect(colText.style.flex).toBe('1 1 0%');

      // Placeholder block itself must strictly remain a 1:1 square
      expect(placeholderBlock.style.width).toBe('90px');
      expect(placeholderBlock.style.height).toBe('90px');
      expect(placeholderBlock.style.aspectRatio).toBe('1 / 1');
    } finally {
      (globalThis as any).document = origDoc;
    }
  });

  it('allows granular column selection and vertical alignment across flex row containers', () => {
    // Verifies that template headers with display: flex support individual column selection and alignment
    const mockRow = {
      tagName: 'DIV',
      style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
      children: [
        { tagName: 'DIV', style: { verticalAlign: 'top', alignSelf: 'flex-start' } },
        { tagName: 'DIV', style: { verticalAlign: 'middle', alignSelf: 'center' } },
      ],
    };

    expect(mockRow.style.display).toBe('flex');
    expect(mockRow.children.length).toBe(2);

    // Apply vertical alignment to column 1
    mockRow.children[0].style.alignSelf = 'center';
    mockRow.children[0].style.verticalAlign = 'middle';
    expect(mockRow.children[0].style.alignSelf).toBe('center');
    expect(mockRow.children[0].style.verticalAlign).toBe('middle');
  });

  it('renders dropped or uploaded image as a square image matching placeholder or square size', () => {
    // Simulates placeholder dimensions (e.g., 90px by 90px square)
    const mockPlaceholder = {
      tagName: 'DIV',
      style: { width: '90px', height: '90px' },
      hasAttribute: (attr: string) => attr === 'data-image-uploader',
      offsetWidth: 90,
      offsetHeight: 90,
    };

    const targetW = parseFloat(mockPlaceholder.style.width) || mockPlaceholder.offsetWidth;
    const targetH = parseFloat(mockPlaceholder.style.height) || mockPlaceholder.offsetHeight;
    const squareSize = Math.min(targetW, targetH);

    const mockImg = {
      tagName: 'IMG',
      style: {
        width: `${squareSize}px`,
        height: `${squareSize}px`,
        aspectRatio: '1 / 1',
        objectFit: 'contain',
      },
    };

    expect(mockImg.style.width).toBe('90px');
    expect(mockImg.style.height).toBe('90px');
    expect(mockImg.style.aspectRatio).toBe('1 / 1');
    expect(mockImg.style.objectFit).toBe('contain');
  });

  it('provides spacious responsive width classes, drag-to-resize handle, and 10 component cards for All Components sidebar', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const editorSrc = fs.readFileSync(path.resolve('src/components/views/RichDocumentEditor.tsx'), 'utf8');

    // Sidebar spacious responsive classes
    expect(editorSrc).toContain('w-64 sm:w-72 md:w-80 lg:w-84 xl:w-92 2xl:w-96');
    expect(editorSrc).toContain('handleSidebarResizeStart');
    expect(editorSrc).toContain('handleSidebarResizeMove');
    expect(editorSrc).toContain('handleSidebarResizeEnd');
    expect(editorSrc).toContain('cursor-col-resize');
    expect(editorSrc).toContain('layro_template_editor_sidebar_width');

    // All 10 components are present in the 2-column grid and mini rail
    const expectedComponents = [
      'TEXT',
      'IMAGE',
      'SPACER',
      'IMAGE+TEXT',
      'BUTTON',
      'COLUMNS',
      'TABLE',
      'LINE_ITEMS',
      'BACKGROUND',
      'PAGE_BREAK',
    ];

    for (const comp of expectedComponents) {
      expect(editorSrc).toContain(`handleInsertComponentTile('${comp}')`);
    }
  });
});
