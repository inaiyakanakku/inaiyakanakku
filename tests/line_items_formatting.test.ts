import { describe, it, expect } from 'vitest';
import {
  buildLineItemsTableBorders,
  resolveBorderPresetFromFlags,
  LINE_ITEMS_BORDER_PRESETS,
  LINE_ITEMS_THEME_STYLES,
  updateTemplateFontInCss,
  resolveCssFontFamily,
  scopeCssToCanvas,
  DEFAULT_LINE_ITEM_COLUMNS,
  LINE_ITEM_FIELD_OPTIONS,
  extractLineItemColumnsFromElement,
  formatLineItemColumnCellHtml,
  resolveLineItemTokenKey,
  resolveElementTextAlign,
} from '../src/components/views/RichDocumentEditor';
import { compileTemplateHtml, prepareHtmlForPdf, sanitizeDocumentHtml } from '../server/services/documentEngine.js';
import { calculateInvoiceTaxes } from '../server/services/taxEngine.js';

describe('Line Items Table Formatting Options & Alternating Row Colors', () => {
  it('Vertical Only mode hides horizontal row lines in between while keeping outer frame & column dividers', () => {
    const preset = LINE_ITEMS_BORDER_PRESETS.vertical;
    const result = buildLineItemsTableBorders({
      headerTheme: 'classic',
      ...preset,
      borderColor: '#334155',
    });

    expect(result.tableBorderCss).toBe('1px solid #334155');
    expect(result.curTheme.bg).toBe('#ffffff');

    // Header row has bottom line and vertical dividers (no right line on last column)
    const th0 = result.getThBorder(0, 4);
    const thLast = result.getThBorder(3, 4);
    expect(th0.borderBottom).toBe('1px solid #334155');
    expect(th0.borderRight).toBe('1px solid #334155');
    expect(thLast.borderRight).toBe('none');

    // Body rows have vertical column dividers ONLY — zero horizontal lines in between!
    const td0 = result.getTdBorder(0, 4);
    const tdLast = result.getTdBorder(3, 4);
    expect(td0.borderTop).toBe('none');
    expect(td0.borderBottom).toBe('none');
    expect(td0.borderLeft).toBe('none');
    expect(td0.borderRight).toBe('1px solid #334155');
    expect(tdLast.borderBottom).toBe('none');
    expect(tdLast.borderRight).toBe('none');
  });

  it('Outer Box Only mode draws outer frame and header underline with zero inner lines', () => {
    const preset = LINE_ITEMS_BORDER_PRESETS.outline;
    const result = buildLineItemsTableBorders({
      headerTheme: 'slate',
      ...preset,
      borderColor: '#0f172a',
    });

    expect(result.tableBorderCss).toBe('1px solid #0f172a');
    expect(result.getThBorder(0, 3).borderBottom).toBe('1px solid #0f172a');
    expect(result.getThBorder(0, 3).borderRight).toBe('none');

    const td = result.getTdBorder(1, 3);
    expect(td.borderTop).toBe('none');
    expect(td.borderBottom).toBe('none');
    expect(td.borderLeft).toBe('none');
    expect(td.borderRight).toBe('none');
  });

  it('Horizontal Only mode removes vertical dividers and outer border while keeping row lines', () => {
    const preset = LINE_ITEMS_BORDER_PRESETS.horizontal;
    const result = buildLineItemsTableBorders({
      headerTheme: 'navy',
      ...preset,
      borderColor: '#cbd5e1',
    });

    expect(result.tableBorderCss).toBe('none');
    const td = result.getTdBorder(0, 5);
    expect(td.borderBottom).toBe('1px solid #cbd5e1');
    expect(td.borderRight).toBe('none');
    expect(td.borderLeft).toBe('none');
  });

  it('Full Grid mode enables outer border, header line, column dividers, and row lines', () => {
    const preset = LINE_ITEMS_BORDER_PRESETS.grid;
    const result = buildLineItemsTableBorders({
      headerTheme: 'navy',
      ...preset,
      borderColor: '#1e293b',
    });

    expect(result.tableBorderCss).toBe('1px solid #1e293b');
    const th0 = result.getThBorder(0, 3);
    expect(th0.borderBottom).toBe('1px solid #1e293b');
    expect(th0.borderRight).toBe('1px solid #1e293b');

    const td0 = result.getTdBorder(0, 3);
    expect(td0.borderBottom).toBe('1px solid #1e293b');
    expect(td0.borderRight).toBe('1px solid #1e293b');
  });

  it('Borderless mode removes all outer and inner cell borders while keeping header underline', () => {
    const preset = LINE_ITEMS_BORDER_PRESETS.borderless;
    const result = buildLineItemsTableBorders({
      headerTheme: 'minimal',
      ...preset,
      borderColor: '#e2e8f0',
    });

    expect(result.tableBorderCss).toBe('none');
    const th0 = result.getThBorder(0, 3);
    expect(th0.borderBottom).toBe('1px solid #e2e8f0');
    expect(th0.borderRight).toBe('none');

    const td0 = result.getTdBorder(0, 3);
    expect(td0.borderTop).toBe('none');
    expect(td0.borderBottom).toBe('none');
    expect(td0.borderLeft).toBe('none');
    expect(td0.borderRight).toBe('none');
  });

  it('Custom granular line toggles allow turning off header bottom line and controlling row/col dividers', () => {
    // Turn off header bottom line
    const noHeaderLine = buildLineItemsTableBorders({
      headerTheme: 'slate',
      showOuterBorder: false,
      showHorizontalLines: false,
      showVerticalLines: false,
      showHeaderBottomBorder: false,
      borderColor: '#94a3b8',
    });
    expect(noHeaderLine.getThBorder(0, 2).borderBottom).toBe('none');
    expect(noHeaderLine.getTdBorder(0, 2).borderBottom).toBe('none');

    // Turn on only column dividers without outer borders or row lines
    const colOnly = buildLineItemsTableBorders({
      headerTheme: 'slate',
      showOuterBorder: false,
      showHorizontalLines: false,
      showVerticalLines: true,
      showHeaderBottomBorder: true,
      borderColor: '#94a3b8',
    });
    expect(colOnly.tableBorderCss).toBe('none');
    expect(colOnly.getTdBorder(0, 3).borderRight).toBe('1px solid #94a3b8');
    expect(colOnly.getTdBorder(0, 3).borderBottom).toBe('none');
    expect(colOnly.getTdBorder(2, 3).borderRight).toBe('none'); // last col has no right line without outer border
  });

  it('resolveBorderPresetFromFlags identifies named presets and custom combinations cleanly', () => {
    expect(resolveBorderPresetFromFlags(LINE_ITEMS_BORDER_PRESETS.vertical)).toBe('vertical');
    expect(resolveBorderPresetFromFlags(LINE_ITEMS_BORDER_PRESETS.grid)).toBe('grid');
    expect(resolveBorderPresetFromFlags(LINE_ITEMS_BORDER_PRESETS.horizontal)).toBe('horizontal');
    expect(resolveBorderPresetFromFlags(LINE_ITEMS_BORDER_PRESETS.outline)).toBe('outline');
    expect(resolveBorderPresetFromFlags(LINE_ITEMS_BORDER_PRESETS.borderless)).toBe('borderless');

    expect(
      resolveBorderPresetFromFlags({
        showOuterBorder: false,
        showHorizontalLines: false,
        showVerticalLines: true,
        showHeaderBottomBorder: true,
      })
    ).toBe('custom');
  });

  it('includes crisp white header theme alongside colored header themes', () => {
    expect(LINE_ITEMS_THEME_STYLES.classic).toBeDefined();
    expect(LINE_ITEMS_THEME_STYLES.classic.bg).toBe('#ffffff');
    expect(LINE_ITEMS_THEME_STYLES.classic.color).toBe('#0f172a');
  });

  it('compileTemplateHtml renders alternating row colors inside table when data-zebra="true"', () => {
    const templateHtml = `
      <table data-block="table" data-line-items="true" data-zebra="true" data-row-bg="#ffffff" data-alt-bg="#f1f5f9">
        <thead>
          <tr><th>#</th><th>Item</th><th>Amount</th></tr>
        </thead>
        <tbody>
          {{#lines}}
          <tr style="background-color: #ffffff;">
            <td>\${lines.item_number}</td>
            <td>\${lines.product_name}</td>
            <td>₹\${lines.line_total}</td>
          </tr>
          {{/lines}}
          <tr data-filler-row="true" style="background-color: #ffffff; height: 80px;">
            <td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>
          </tr>
        </tbody>
      </table>
    `;

    const compiled = compileTemplateHtml(templateHtml, '', {
      lines: [
        { item_number: 1, product_name: 'Pottukadai Laddu box', unit_price: '125.00', quantity: 2, line_total: '200.00' },
        { item_number: 2, product_name: 'Pachai Payaru Laddu Box', unit_price: '125.00', quantity: 2, line_total: '200.00' },
        { item_number: 3, product_name: 'Red Rice Aval Laddu Box', unit_price: '125.00', quantity: 2, line_total: '200.00' },
        { item_number: 4, product_name: 'Kollu Mixture 150g', unit_price: '90.00', quantity: 2, line_total: '144.00' },
      ],
    });

    const rowBgMatches = [...compiled.matchAll(/<tr\b(?![^>]*data-filler-row)[^>]*style="[^"]*background-color:\s*([^;"]+)[^"]*"[^>]*>/gi)].map((m) => m[1]);
    expect(rowBgMatches).toEqual(['#ffffff', '#f1f5f9', '#ffffff', '#f1f5f9']);
    expect(compiled).toContain('data-filler-row="true"');
    expect(compiled).toContain('print-color-adjust: exact');
  });

  it('compileTemplateHtml supports alternating row colors for Without-Table Card Rows mode', () => {
    const templateHtml = `
      <div data-line-items-cards="true" data-zebra="true" data-row-bg="#ffffff" data-alt-bg="#eff6ff">
        {{#lines}}
        <div style="padding: 8px; background-color: #ffffff;">\${lines.product_name}</div>
        {{/lines}}
      </div>
    `;

    const compiled = compileTemplateHtml(templateHtml, '', {
      lines: [
        { product_name: 'Item 1', unit_price: '10', quantity: 1, line_total: '10' },
        { product_name: 'Item 2', unit_price: '20', quantity: 1, line_total: '20' },
        { product_name: 'Item 3', unit_price: '30', quantity: 1, line_total: '30' },
      ],
    });

    expect(compiled).toContain('style="padding: 8px; background-color: #ffffff;');
    expect(compiled).toContain('style="padding: 8px; background-color: #eff6ff;');
  });

  it('buildLineItemsTableBorders respects custom color picker choices for header background and text', () => {
    const result = buildLineItemsTableBorders({
      headerTheme: 'custom',
      ...LINE_ITEMS_BORDER_PRESETS.grid,
      borderColor: '#065f46',
      headerBgColor: '#047857',
      headerTextColor: '#ffffff',
    });

    expect(result.curTheme.bg).toBe('#047857');
    expect(result.curTheme.color).toBe('#ffffff');
    expect(result.lineColor).toBe('#065f46');
    expect(result.tableBorderCss).toBe('1px solid #065f46');

    // Also verify when a standard preset theme like 'slate' is chosen but customized with picker colors:
    const overridden = buildLineItemsTableBorders({
      headerTheme: 'slate',
      ...LINE_ITEMS_BORDER_PRESETS.vertical,
      borderColor: '#334155',
      headerBgColor: '#7c3aed',
      headerTextColor: '#faf5ff',
    });

    expect(overridden.curTheme.bg).toBe('#7c3aed');
    expect(overridden.curTheme.color).toBe('#faf5ff');
  });

  it('compileTemplateHtml removes foster-parented/orphaned {{#lines}} {{/lines}} empty tags completely', () => {
    const templateHtml = `
      <div>Customer Info</div>
      {{#lines}} {{/lines}}
      <table data-block="table" data-line-items="true">
        <thead><tr><th>#</th><th>Description</th></tr></thead>
        <tbody>
          <tr data-line-row="true">
            <td>\${lines.item_number}</td>
            <td>\${lines.product_name}</td>
          </tr>
        </tbody>
      </table>
    `;

    const compiled = compileTemplateHtml(templateHtml, '', {
      lines: [
        { item_number: 1, product_name: 'Adhirasam 250g' },
        { item_number: 2, product_name: 'Murukku' },
      ],
    });

    expect(compiled).not.toContain('{{#lines}}');
    expect(compiled).not.toContain('{{/lines}}');
    expect(compiled).toContain('Adhirasam 250g');
    expect(compiled).toContain('Murukku');
  });

  it('prepareHtmlForPdf respects custom --document-margin: 0px and @page margin: 0px', () => {
    const rawZeroMargin = `
      <style>:root { --document-margin: 0px; }</style>
      <div class="invoice-container">Content</div>
    `;
    const pdfZero = prepareHtmlForPdf(rawZeroMargin, { pageSize: 'A4' });
    expect(pdfZero).toMatch(/margin:\s*0(?:px)?\s*!important/);

    const rawCustomPage = `
      <style>@page { margin: 15px; }</style>
      <div class="invoice-container">Content</div>
    `;
    const pdfCustom = prepareHtmlForPdf(rawCustomPage, { pageSize: 'A4' });
    expect(pdfCustom).toMatch(/margin:\s*0(?:px)?\s*!important/);
  });

  it('prepareHtmlForPdf enforces column wrapping and normalizes .td-item font-weight to inherit', () => {
    const rawHtml = `
      <style>.td-item { text-align: left; font-weight: 600; color: #000000; }</style>
      <div class="header-grid">
        <div class="company-col"><div class="company-brand"><div class="company-text">306B, Green lakes apartment, Urapakkam</div></div></div>
        <div class="customer-col">bakesh</div>
      </div>
      <table class="items-grid-table">
        <tbody>
          <tr><td class="td-item">murukku</td></tr>
        </tbody>
      </table>
    `;

    const pdfHtml = prepareHtmlForPdf(rawHtml, { pageSize: 'A4' });
    // Ensures content wraps properly and does not overwrite adjacent columns
    expect(pdfHtml).toContain('table-layout: fixed !important');
    expect(pdfHtml).toContain('word-break: break-word !important');
    expect(pdfHtml).toContain('overflow-wrap: break-word !important');
    expect(pdfHtml).toContain('min-width: 0 !important');
    // Normalizes font-weight: 600 in .td-item to font-weight: inherit
    expect(pdfHtml).toContain('.td-item { text-align: left; font-weight: inherit;');
    expect(pdfHtml).not.toContain('.td-item { text-align: left; font-weight: 600;');
  });

  it('updateTemplateFontInCss updates body font-family and ensures Google Fonts are imported', () => {
    const initialCss = `
      body {
        font-family: Arial, sans-serif;
        color: #0f172a;
      }
    `;
    const updated = updateTemplateFontInCss(initialCss, "'Poppins', sans-serif");
    expect(updated).toContain("font-family: 'Poppins', sans-serif;");
    expect(updated).not.toContain('font-family: Arial, sans-serif;');
    expect(updated).toContain('fonts.googleapis.com');
  });

  it('scopeCssToCanvas preserves @import rules at the top without mangling them with scoped selector', () => {
    const rawCss = `
      @import url('https://fonts.googleapis.com/css2?family=Poppins&display=swap');
      body { font-family: 'Poppins', sans-serif; }
      .title { font-weight: 700; }
    `;
    const scoped = scopeCssToCanvas(rawCss, '[data-canvas-paper]');
    expect(scoped).toContain("@import url('https://fonts.googleapis.com/css2?family=Poppins&display=swap');");
    expect(scoped).not.toContain("[data-canvas-paper] @import");
    expect(scoped).toContain("[data-canvas-paper] {");
    expect(scoped).toContain("[data-canvas-paper] .title {");
  });

  it('resolveCssFontFamily provides reliable web font fallbacks for Garamond, Baskerville, and Segoe UI', () => {
    expect(resolveCssFontFamily('Garamond')).toContain('EB Garamond');
    expect(resolveCssFontFamily('Baskerville')).toContain('Libre Baskerville');
    expect(resolveCssFontFamily('Segoe UI')).toContain('Inter');
    expect(resolveCssFontFamily('Consolas')).toContain('Fira Code');
  });

  it('prepareHtmlForPdf prevents column collision, excessive image sizes, and multi-page sheet spilling', () => {
    const rawHtml = `
      <div class="swipe-invoice-sheet">
        <table data-block="table" style="width: 1266px;">
          <tr>
            <td>
              <div data-block="image-text">
                <span style="font-family: Times New Roman;"></span>
                <div style="flex: 0 0 15%; width: 15%; height: 90px; min-width: 90px;">
                  <img src="test.png" style="width: 100%; float: left; margin: 0 18px 12px 0;" />
                </div>
                <span style="font-family: Times New Roman;"></span>
                <div style="flex: 0 0 85%;">
                  <h3>AK MILLET SNACKS</h3>
                  <p>306B, Green lakes apartment, Urapakkam</p>
                </div>
              </div>
            </td>
            <td><h4>Customer Details:</h4><p>bakesh</p></td>
          </tr>
        </table>
        <div data-block="line-items" data-totals-top-gap="24">
          <table data-block="table">
            <thead><tr><th>#</th><th>Description</th></tr></thead>
            <tbody><tr><td>1</td><td>Test Item</td></tr></tbody>
          </table>
          <div data-block="totals" style="margin-top: 24px;">Totals Block</div>
        </div>
      </div>
    `;

    const printable = prepareHtmlForPdf(rawHtml, { pageSize: 'A4', orientation: 'PORTRAIT' });
    expect(printable).toContain('overflow: hidden !important');
    expect(printable).toContain('max-width: 54px !important');
    expect(printable).toContain('data-image-col="true"');
    expect(printable).toContain('data-text-col="true"');
    expect(printable).toContain('white-space: normal !important');
    expect(printable).toContain('page-break-after: avoid !important');
    expect(printable).toContain('min-height: 0 !important');
    expect(printable).toContain('width: 100% !important');
    expect(printable).toContain('table-layout: fixed !important');
    expect(printable).toContain('margin-top: 16px !important');
  });

  it('compileTemplateHtml strips orphaned foster-parented {{#lines}} {{/lines}} tags outside table', () => {
    const htmlWithOrphanLines = `
      <div>{{#lines}} {{/lines}}</div>
      <table data-block="table">
        <tbody>
          <tr data-line-row="true"><td>\${lines.product_name}</td></tr>
        </tbody>
      </table>
    `;
    const compiled = compileTemplateHtml(htmlWithOrphanLines, '', {
      lines: [{ product_name: 'Item A' }],
    });
    expect(compiled).not.toContain('{{#lines}}');
    expect(compiled).not.toContain('{{/lines}}');
    expect(compiled).toContain('Item A');
  });

  it('compileTemplateHtml fills empty rows up to data-min-rows when invoice has fewer products', () => {
    const templateHtml = `
      <table data-block="table" data-line-items="true" data-min-rows="10" data-empty-rows-style="continuous" data-density="normal">
        <thead>
          <tr>
            <th style="width: 10%;">#</th>
            <th style="width: 50%;">Item Description</th>
            <th style="width: 20%;">Qty</th>
            <th style="width: 20%;">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr data-line-row="true">
            <td>\${lines.item_number}</td>
            <td>\${lines.product_name}</td>
            <td>\${lines.quantity}</td>
            <td>\${lines.line_total}</td>
          </tr>
          <tr data-filler-row="true" style="height: 40px;">
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
          </tr>
        </tbody>
      </table>
    `;

    // Test with only 2 items (8 missing rows)
    const compiledWith2Items = compileTemplateHtml(templateHtml, '', {
      lines: [
        { item_number: 1, product_name: 'Product 1', quantity: 2, line_total: '200.00' },
        { item_number: 2, product_name: 'Product 2', quantity: 1, line_total: '100.00' },
      ],
    });

    expect(compiledWith2Items).toContain('Product 1');
    expect(compiledWith2Items).toContain('Product 2');
    expect(compiledWith2Items).toContain('data-filler-row="true"');
    // 8 missing rows * 36px normal density = 288px
    expect(compiledWith2Items).toContain('height: 288px');

    // Test with 12 items (exceeds min-rows 10): should render all 12 and not add extra filler height
    const twelveItems = Array.from({ length: 12 }).map((_, i) => ({
      item_number: i + 1,
      product_name: `Product ${i + 1}`,
      quantity: 1,
      line_total: '10.00',
    }));
    const compiledWith12Items = compileTemplateHtml(templateHtml, '', { lines: twelveItems });
    expect(compiledWith12Items).toContain('Product 12');
    expect(compiledWith12Items).not.toContain('height: 288px');
  });

  it('compileTemplateHtml generates individual grid rows when data-empty-rows-style is grid', () => {
    const gridTemplateHtml = `
      <table data-block="table" data-line-items="true" data-min-rows="5" data-empty-rows-style="grid" data-density="normal">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
          </tr>
        </thead>
        <tbody>
          <tr data-line-row="true">
            <td>\${lines.product_name}</td>
            <td>\${lines.quantity}</td>
          </tr>
          <tr data-filler-row="true">
            <td>&nbsp;</td>
            <td>&nbsp;</td>
          </tr>
        </tbody>
      </table>
    `;

    // 2 items provided with min-rows=5 -> 3 empty rows generated
    const compiled = compileTemplateHtml(gridTemplateHtml, '', {
      lines: [
        { product_name: 'A', quantity: 1 },
        { product_name: 'B', quantity: 2 },
      ],
    });

    const fillerRowMatches = compiled.match(/<tr\b[^>]*data-filler-row=["']true["']/gi);
    expect(fillerRowMatches).toHaveLength(3);
  });

  it('honors table border radius, border width, and does not force 6px radius or 16px bottom margin', () => {
    // 1. Test buildLineItemsTableBorders with custom borderWidth (2px) and borderRadius
    const borders = buildLineItemsTableBorders({
      headerTheme: 'classic',
      showOuterBorder: true,
      showHorizontalLines: true,
      showVerticalLines: true,
      showHeaderBottomBorder: true,
      borderColor: '#0f172a',
      borderWidth: 2,
      borderRadius: 8,
    });
    expect(borders.tableBorderCss).toBe('2px solid #0f172a');
    expect(borders.getThBorder(0, 3).borderBottom).toBe('2px solid #0f172a');
    expect(borders.getTdBorder(0, 3, false).borderBottom).toBe('2px solid #0f172a');

    // 2. Test sanitizeDocumentHtml with 0 radius table stays border-collapse: collapse
    const sharpTable = '<table style="border-radius: 0px; margin-bottom: 0px;"><tbody><tr><td>A</td></tr></tbody></table>';
    const sanitizedSharp = sanitizeDocumentHtml(sharpTable);
    expect(sanitizedSharp).toContain('border-collapse: collapse;');
    expect(sanitizedSharp).not.toContain('border-collapse: separate;');

    // 3. Test sanitizeDocumentHtml with positive radius gets border-collapse: separate
    const roundedTable = '<table style="border-radius: 8px; margin-bottom: 0px;"><tbody><tr><td>A</td></tr></tbody></table>';
    const sanitizedRounded = sanitizeDocumentHtml(roundedTable);
    expect(sanitizedRounded).toContain('border-collapse: separate;');

    // 4. Test prepareHtmlForPdf does not contain hardcoded "border-radius: 6px !important" or "margin-bottom: 16px !important" on card tables
    const pdfHtml = prepareHtmlForPdf('<div class="swipe-invoice-sheet"><table data-block="table" style="margin-bottom: 0px;"><tbody><tr><td>Header Info</td></tr></tbody></table></div>');
    expect(pdfHtml).not.toContain('border-radius: 6px !important');
    expect(pdfHtml).not.toMatch(/table\[data-block="table"\][^{]*{[^}]*margin-bottom:\s*16px\s*!important/i);
  });

  it('supports per-side outer border toggles (Top / Right / Bottom / Left individually)', () => {
    // 1. Top border none while keeping Left, Right, Bottom outer borders
    const noTop = buildLineItemsTableBorders({
      headerTheme: 'classic',
      showOuterBorder: true,
      showOuterTop: false,
      showOuterRight: true,
      showOuterBottom: true,
      showOuterLeft: true,
      showHorizontalLines: false,
      showVerticalLines: true,
      showHeaderBottomBorder: true,
      borderColor: '#334155',
    });

    expect(noTop.outerTop).toBe(false);
    expect(noTop.outerRight).toBe(true);
    expect(noTop.outerBottom).toBe(true);
    expect(noTop.outerLeft).toBe(true);
    expect(noTop.hasAnyOuter).toBe(true);
    expect(noTop.allFourOuter).toBe(false);
    expect(noTop.tableBorderTopCss).toBe('none');
    expect(noTop.tableBorderLeftCss).toBe('1px solid #334155');
    expect(noTop.tableBorderRightCss).toBe('1px solid #334155');
    expect(noTop.tableBorderBottomCss).toBe('1px solid #334155');
    expect(noTop.tableOuterBorderStyleStr).toContain('border-top: none;');
    expect(noTop.tableOuterBorderStyleStr).toContain('border-left: 1px solid #334155;');

    // 2. Left border only
    const leftOnly = buildLineItemsTableBorders({
      headerTheme: 'slate',
      showOuterBorder: true,
      showOuterTop: false,
      showOuterRight: false,
      showOuterBottom: false,
      showOuterLeft: true,
      showHorizontalLines: false,
      showVerticalLines: false,
      showHeaderBottomBorder: true,
      borderColor: '#0f172a',
      borderWidth: 2,
    });
    expect(leftOnly.tableBorderLeftCss).toBe('2px solid #0f172a');
    expect(leftOnly.tableBorderTopCss).toBe('none');
    expect(leftOnly.tableBorderRightCss).toBe('none');
    expect(leftOnly.tableBorderBottomCss).toBe('none');

    // 3. resolveBorderPresetFromFlags returns 'custom' when outer sides are non-uniform
    expect(
      resolveBorderPresetFromFlags({
        showOuterBorder: true,
        showOuterTop: false,
        showOuterRight: true,
        showOuterBottom: true,
        showOuterLeft: true,
        showHorizontalLines: false,
        showVerticalLines: true,
        showHeaderBottomBorder: true,
      })
    ).toBe('custom');

    // 4. prepareHtmlForPdf includes explicit per-side outer border override CSS rules scoped cleanly
    const pdfHtml = prepareHtmlForPdf('<table data-line-items="true" data-outer-border="true" data-outer-top="false"><tbody><tr><td>Row</td></tr></tbody></table>');
    expect(pdfHtml).toContain('table[data-outer-top="false"]');
    expect(pdfHtml).toContain('table[data-line-items="true"][data-outer-top="false"]');
    expect(pdfHtml).toContain('table[data-line-items="true"][style*="border-top: none"]');
    expect(pdfHtml).toContain('table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"])');
    expect(pdfHtml).toContain('table[data-outer-right="false"]');
    expect(pdfHtml).toContain('table[data-outer-bottom="false"]');
    expect(pdfHtml).toContain('table[data-outer-left="false"]');
  });
});

interface MockNodeInit {
  attrs?: Record<string, string>;
  style?: Partial<Record<'textAlign' | 'width', string>>;
  className?: string;
  textContent?: string;
  innerHTML?: string;
}

function makeMockEl(tag: string, init: MockNodeInit = {}, children: any[] = []): any {
  const attrs: Record<string, string> = { ...(init.attrs || {}) };
  if (init.className && !attrs.class) attrs.class = init.className;
  const classTokens = new Set((init.className || '').split(/\s+/).filter(Boolean));
  const style = { textAlign: '', width: '', ...(init.style || {}) };

  const node: any = {
    tagName: tag.toUpperCase(),
    attrs,
    style,
    className: init.className || '',
    classList: {
      contains: (cls: string) => classTokens.has(cls),
    },
    children,
    previousElementSibling: null,
    firstElementChild: children[0] || null,
    get textContent() {
      if (init.textContent !== undefined) return init.textContent;
      return children.map((c) => c.textContent || '').join('');
    },
    get innerHTML() {
      if (init.innerHTML !== undefined) return init.innerHTML;
      return children.map((c) => c.innerHTML || c.textContent || '').join('');
    },
    hasAttribute: (name: string) => Object.prototype.hasOwnProperty.call(attrs, name),
    getAttribute: (name: string) => (Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null),
  };

  for (let i = 0; i < children.length; i++) {
    children[i].previousElementSibling = i > 0 ? children[i - 1] : null;
    children[i].parentElement = node;
  }

  const matchesSingle = (el: any, sel: string): boolean => {
    const s = sel.trim();
    if (!s) return false;
    // tag[attr="val"] or tag[attr] or [attr="val"] or [attr*="val"]
    const bracketMatch = s.match(/^([a-z0-9]*)?\[([^\]=*]+)(?:(\*?=)"([^"]*)")?\]$/i);
    if (bracketMatch) {
      const [, tName, attrName, op, expected] = bracketMatch;
      if (tName && el.tagName !== tName.toUpperCase()) return false;
      const actual = el.getAttribute(attrName);
      if (actual === null) return false;
      if (!op) return true;
      if (op === '=') return actual === expected;
      if (op === '*=') return actual.includes(expected);
      return false;
    }
    return el.tagName === s.toUpperCase();
  };

  const matchesChain = (el: any, chain: string): boolean => {
    const parts = chain.trim().split(/\s+/);
    if (parts.length === 1) return matchesSingle(el, parts[0]);
    if (!matchesSingle(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchesSingle(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  };

  node.querySelectorAll = (selector: string) => {
    const groups = selector.split(',').map((g) => g.trim()).filter(Boolean);
    const out: any[] = [];
    const walk = (cur: any) => {
      for (const ch of cur.children || []) {
        if (groups.some((g) => matchesChain(ch, g))) out.push(ch);
        walk(ch);
      }
    };
    walk(node);
    return out;
  };

  node.querySelector = (selector: string) => node.querySelectorAll(selector)[0] || null;
  return node;
}

describe('Line Item Alignment Preservation Across Modal Re-Opens & Edits', () => {
  it('Preserves header & body alignments when user aligns table cells or changes another setting', () => {
    const thNum = makeMockEl('th', { attrs: { 'data-col-id': 'item_number' }, style: { textAlign: 'left', width: '6%' }, textContent: '#' });
    const thName = makeMockEl('th', { attrs: { 'data-col-id': 'product_name' }, style: { textAlign: 'left', width: '34%' }, textContent: 'Item Description' });
    const thQty = makeMockEl('th', { attrs: { 'data-col-id': 'quantity' }, style: { textAlign: 'center', width: '10%' }, textContent: 'Qty' });
    const thTotal = makeMockEl('th', { attrs: { 'data-col-id': 'line_total' }, style: { textAlign: 'center', width: '16%' }, textContent: 'Total (₹)' });

    const tdNum = makeMockEl('td', { style: { textAlign: 'left' }, innerHTML: '${lines.item_number}' });
    // Alignment applied via inner <p> block inside <td> (contenteditable alignment toolbar)
    const tdNameInnerP = makeMockEl('p', { style: { textAlign: 'center' }, textContent: '${lines.product_name}' });
    const tdName = makeMockEl('td', { innerHTML: '<p style="text-align: center">${lines.product_name}</p>' }, [tdNameInnerP]);
    // <td> customized to right independently of centered <th>
    const tdQty = makeMockEl('td', { attrs: { 'data-col-id': 'quantity' }, style: { textAlign: 'right' }, innerHTML: '${lines.quantity}' });
    const tdTotal = makeMockEl('td', { style: { textAlign: 'center' }, innerHTML: '₹${lines.line_total}' });

    const table = makeMockEl('table', { attrs: { 'data-line-items': 'true' } }, [
      makeMockEl('thead', {}, [makeMockEl('tr', {}, [thNum, thName, thQty, thTotal])]),
      makeMockEl('tbody', {}, [makeMockEl('tr', {}, [tdNum, tdName, tdQty, tdTotal])]),
    ]);
    const block = makeMockEl('div', { attrs: { 'data-block': 'line-items' } }, [table]);

    const prevWithCustomDisabled = DEFAULT_LINE_ITEM_COLUMNS.map((c) =>
      c.id === 'discount' ? { ...c, enabled: false, align: 'center' as const, headerAlign: 'center' as const, cellAlign: 'center' as const } : c
    );

    const extracted = extractLineItemColumnsFromElement(block, prevWithCustomDisabled, DEFAULT_LINE_ITEM_COLUMNS);

    const colNum = extracted.find((c) => c.id === 'item_number')!;
    const colName = extracted.find((c) => c.id === 'product_name')!;
    const colQty = extracted.find((c) => c.id === 'quantity')!;
    const colTotal = extracted.find((c) => c.id === 'line_total')!;
    const colDisc = extracted.find((c) => c.id === 'discount')!;

    expect(colNum.align).toBe('left');
    expect(colName.align).toBe('center');
    expect(colQty.headerAlign).toBe('center');
    expect(colQty.cellAlign).toBe('right');
    expect(colQty.align).toBe('right');
    expect(colTotal.align).toBe('center');
    // Disabled column keeps user's previously chosen alignment
    expect(colDisc.enabled).toBe(false);
    expect(colDisc.align).toBe('center');
  });

  it('Recovers card-mode (without-table) column alignments when opening settings to edit other properties', () => {
    const hdrQty = makeMockEl('span', { attrs: { 'data-col-id': 'quantity' }, style: { textAlign: 'center' }, textContent: 'Qty' });
    const hdrTotal = makeMockEl('span', { attrs: { 'data-col-id': 'line_total' }, style: { textAlign: 'left' }, textContent: 'Total (₹)' });
    const headerBar = makeMockEl('div', {}, [
      makeMockEl('div', { textContent: 'Item & Description' }),
      makeMockEl('div', {}, [hdrQty, hdrTotal]),
    ]);

    const cardItemNum = makeMockEl('span', { attrs: { 'data-col-id': 'item_number' }, style: { textAlign: 'center' }, innerHTML: '${lines.item_number}' });
    const cardProdName = makeMockEl('span', { attrs: { 'data-col-id': 'product_name' }, style: { textAlign: 'right' }, innerHTML: '${lines.product_name}' });
    const cardQty = makeMockEl('span', { attrs: { 'data-col-id': 'quantity' }, style: { textAlign: 'center' }, innerHTML: '${lines.quantity}' });
    const cardTotal = makeMockEl('span', { attrs: { 'data-col-id': 'line_total' }, style: { textAlign: 'left' }, innerHTML: '₹${lines.line_total}' });

    const cardRow = makeMockEl('div', {}, [
      makeMockEl('div', {}, [makeMockEl('div', {}, [cardItemNum, cardProdName])]),
      makeMockEl('div', {}, [cardQty, cardTotal]),
    ]);
    const cardsEl = makeMockEl('div', { attrs: { 'data-line-items-cards': 'true' } }, [cardRow]);
    const block = makeMockEl('div', { attrs: { 'data-block': 'line-items', 'data-layout': 'without-table' } }, [headerBar, cardsEl]);

    const extracted = extractLineItemColumnsFromElement(block, DEFAULT_LINE_ITEM_COLUMNS, DEFAULT_LINE_ITEM_COLUMNS);
    expect(extracted.find((c) => c.id === 'product_name')?.align).toBe('right');
    expect(extracted.find((c) => c.id === 'quantity')?.align).toBe('center');
    expect(extracted.find((c) => c.id === 'line_total')?.align).toBe('left');
    expect(resolveElementTextAlign(makeMockEl('td', { attrs: { align: 'right' } }))).toBe('right');
  });

  it('Allows mapping Rate column to ${lines.selling_price}, emits/extracts mapped tokens, and resolves in template & tax engine', () => {
    const sellingOpt = LINE_ITEM_FIELD_OPTIONS.find((o) => o.token === '${lines.selling_price}');
    expect(sellingOpt).toBeDefined();
    expect(resolveLineItemTokenKey('${lines.selling_price}', 'unit_price')).toBe('selling_price');

    const rateCol = {
      ...DEFAULT_LINE_ITEM_COLUMNS.find((c) => c.id === 'unit_price')!,
      token: '${lines.selling_price}',
    };
    const cellHtml = formatLineItemColumnCellHtml(rateCol, false, false, false);
    expect(cellHtml).toBe('₹${lines.selling_price}');

    // Round-trip extraction preserves mapped ${lines.selling_price} token instead of resetting to ${lines.unit_price}
    const thRate = makeMockEl('th', { attrs: { 'data-col-id': 'unit_price' }, textContent: 'Rate (₹)' });
    const tdRate = makeMockEl('td', { attrs: { 'data-col-id': 'unit_price' }, innerHTML: cellHtml });
    const thead = makeMockEl('thead', {}, [makeMockEl('tr', {}, [thRate])]);
    const tbody = makeMockEl('tbody', {}, [makeMockEl('tr', { attrs: { 'data-line-row': 'true' } }, [tdRate])]);
    const tableEl = makeMockEl('table', { attrs: { 'data-line-items': 'true' } }, [thead, tbody]);
    const extracted = extractLineItemColumnsFromElement(tableEl, DEFAULT_LINE_ITEM_COLUMNS, DEFAULT_LINE_ITEM_COLUMNS);
    expect(extracted.find((c) => c.id === 'unit_price')?.token).toBe('${lines.selling_price}');

    // Document engine resolves both explicit selling_price and unit_price fallback
    const compiled = compileTemplateHtml(
      '<table><tbody><tr data-line-row="true"><td>${lines.product_name}</td><td>₹${lines.selling_price}</td></tr></tbody></table>',
      {
        lines: [
          { product_name: 'Millet Laddu', unit_price: 90, selling_price: 110, quantity: 2, line_total: 180 },
          { product_name: 'Legacy Item', unit_price: 75, quantity: 1, line_total: 75 },
        ],
      }
    );
    expect(compiled).toContain('₹110.00');
    expect(compiled).toContain('₹75.00');

    // Tax engine preserves catalog sellingPrice separately from overridden unitPrice
    const calc = calculateInvoiceTaxes({
      items: [{ productName: 'Millet Laddu', quantity: 2, unitPrice: 90, sellingPrice: 110, taxPercent: 5 }],
    });
    expect(calc.items[0].unitPrice).toBe(90);
    expect(calc.items[0].sellingPrice).toBe(110);
  });
});
