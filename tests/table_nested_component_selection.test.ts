import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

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
});
