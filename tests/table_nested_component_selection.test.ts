import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { prepareHtmlForPdf } from '../server/services/documentEngine.js';
import { prepareHtmlForClientPdfCapture } from '../src/lib/clientPdfDownload';

describe('Table Nested Component Selection, Isolation & Cell Customization', () => {
  const editorCode = fs.readFileSync(
    path.resolve(__dirname, '../src/components/views/RichDocumentEditor.tsx'),
    'utf-8'
  );

  it('detects any nested block component inside table cells and keeps cell reference without hijacking activeBlockEl', () => {
    // Canvas click handler detects [data-block] components inside td/th
    expect(editorCode).toContain("const nestedBlock = target.closest('[data-block]:not([data-block=\"table\"]):not([data-block=\"line-items\"])') as HTMLElement | null;");
    expect(editorCode).toContain("setActiveBlockEl(targetNestedComponent);");
    expect(editorCode).toContain("setActiveBlockType(blockType);");
    expect(editorCode).toContain("setActiveTableEl(null);");
    expect(editorCode).toContain("setActiveTableCellEl(cell);");
  });

  it('prevents child components inside table cells from activating table quick toolbar or tableTarget', () => {
    // isExplicitComponent guards against table hijack
    expect(editorCode).toContain("const isExplicitComponent = Boolean(");
    expect(editorCode).toContain("activeBlockType === 'image-text' ||");
    expect(editorCode).toContain("const tableTarget = isExplicitComponent");
    expect(editorCode).toContain("? null");
    expect(editorCode).toContain("const isTable = activeBlockType === 'table' || (");
    expect(editorCode).toContain("!isLineItems && (activeBlockEl?.tagName === 'TABLE' || !!tableTarget)");
  });

  it('renders dedicated component tools and settings for image-text component', () => {
    // image-text has its own contextual toolbar buttons
    expect(editorCode).toContain("activeBlockType === 'image-text' && (");
    expect(editorCode).toContain("title=\"Image Settings & Upload\"");
    expect(editorCode).toContain("title=\"Text Typography & Content Settings\"");
    
    // Unified settings icon routes image-text to image or text settings
    expect(editorCode).toContain("} else if (activeBlockType === 'image-text') {");
    expect(editorCode).toContain("openImageSettingsForElement(img)");
    expect(editorCode).toContain("openTextSettingsForElement(activeBlockEl)");
  });

  it('provides a Cell jump button in quick toolbar when component is inside a table cell', () => {
    // Allows user to click Cell pill next to component badge to select the enclosing cell
    expect(editorCode).toContain("activeTableCellEl && !isTable && (");
    expect(editorCode).toContain("title=\"Select parent Table Cell for cell-level customization\"");
    expect(editorCode).toContain("setActiveTableEl(parentTable);");
    expect(editorCode).toContain("setActiveBlockType('table');");
  });

  it('prevents component resizing from shrinking or mutating the parent table', () => {
    // Only actual table elements populate tableTarget in handleStartBlockResize
    expect(editorCode).toContain("const isTableBlock = activeBlockEl.tagName === 'TABLE' || activeBlockEl.getAttribute('data-block') === 'table';");
    expect(editorCode).toContain("const tableTarget = isTableBlock ? (activeBlockEl as HTMLTableElement) : null;");

    // Preserves display: flex for image-text so it does not collapse into display: block
    expect(editorCode).toContain("const isFlexContainer = currentBlockType === 'image-text' || currentBlockType === 'columns' || activeBlockEl.style.display === 'flex';");
    expect(editorCode).toContain("} else if (isFlexContainer) {");
    expect(editorCode).toContain("activeBlockEl.style.display = 'flex';");

    // handleSetBlockWidth does not resize parent table when resizing a nested component
    expect(editorCode).toContain("const resizeTable = isTableBlock ? (activeBlockEl as HTMLTableElement) : null;");
  });

  it('enables cell-level customization when table cell is active', () => {
    // Badge shows Table Cell when activeTableCellEl exists
    expect(editorCode).toContain("{isLineItems ? 'Line Items' : (isTable ? (activeTableCellEl ? 'Table Cell' : 'Table') :");

    // Cell background fill menu is available in table toolbar
    expect(editorCode).toContain("data-toolbar-dropdown=\"cell-bg\"");
    expect(editorCode).toContain("title=\"Cell Background Color / Fill\"");
    expect(editorCode).toContain("activeTableCellEl.style.backgroundColor = c.val;");

    // Horizontal align directly aligns text inside activeTableCellEl
    expect(editorCode).toContain("if (activeTableCellEl && (activeBlockType === 'table' || rawTarget.tagName === 'TABLE' || rawTarget.tagName === 'TD' || rawTarget.tagName === 'TH')) {");
    expect(editorCode).toContain("activeTableCellEl.style.setProperty('text-align', align, 'important');");
  });

  it('selects image alone inside image-text component and activates image resize overlay and controls', () => {
    // 0.04 Check for image click anywhere on canvas before block intercept
    expect(editorCode).toContain("const clickedImg = (target.closest('img') as HTMLImageElement | null) ||");
    expect(editorCode).toContain("setSelectedImageEl(clickedImg);");
    expect(editorCode).toContain("setActiveBlockType('image');");
    expect(editorCode).toContain("setImageOverlayRect(freshImgRect);");

    // Dynamic parentCol and textCol adaptation when resizing image inside image-text
    expect(editorCode).toContain("const isInsideImageText = Boolean(imageTextRow);");
    expect(editorCode).toContain("syncImageTextColumnLayout(imageTextRow, parentCol, textCol, `${newWidth}px`");
    expect(editorCode).toContain("row.setAttribute('data-custom-resized', 'true');");
    expect(editorCode).toContain('[data-block="image-text"]:not([data-custom-resized="true"])');

    // Column splitter syncs both image-text columns and refreshes selected image overlay
    expect(editorCode).toContain("if (isImageTextRow) {");
    expect(editorCode).toContain("syncImageTextColumnLayout(row, col1, col2, `${leftPct}%`");
    expect(editorCode).toContain("if (selectedImageEl && row.contains(selectedImageEl)) {");

    // Dedicated image resize dropdown and 4 corner handles are provided
    expect(editorCode).toContain("onPointerDown={(e) => handleStartResize(e, 'nw')}");
    expect(editorCode).toContain("onPointerDown={(e) => handleStartResize(e, 'se')}");
    expect(editorCode).toContain("data-toolbar-dropdown=\"image-resize\"");
  });

  it('preserves user-resized image and column widths inside image-text blocks for preview & PDF output', () => {
    const customImageTextHtml = `
      <div data-block="image-text" data-custom-resized="true" style="display: flex; gap: 12px; width: 100%;">
        <div data-image-col="true" data-custom-width="35%" style="flex: 0 0 35%; width: 35%; max-width: 35%;">
          <img src="/logo.png" data-custom-width="180px" style="width: 180px; height: 140px;" />
        </div>
        <div data-text-col="true" style="flex: 1 1 0%; max-width: calc(100% - 35% - 12px);">
          <h3>Heading</h3><p>Body</p>
        </div>
      </div>
    `;

    const serverPdfHtml = prepareHtmlForPdf(customImageTextHtml, { pageSize: 'A4', orientation: 'PORTRAIT' });
    expect(serverPdfHtml).toContain('width: 35%');
    expect(serverPdfHtml).toContain('width: 180px');
    expect(serverPdfHtml).toContain('height: 140px');
    expect(serverPdfHtml).toContain('[data-block="image-text"]:not([data-custom-resized="true"])');
    expect(serverPdfHtml).toContain('calc(100% - 35% - 12px)');

    const clientPdfHtml = prepareHtmlForClientPdfCapture(customImageTextHtml, { pageSize: 'A4', orientation: 'PORTRAIT' });
    expect(clientPdfHtml).toContain('width: 35%');
    expect(clientPdfHtml).toContain('width: 180px');
    expect(clientPdfHtml).toContain('height: 140px');
    expect(clientPdfHtml).toContain('[data-block="image-text"]:not([data-custom-resized="true"])');
  });
});
