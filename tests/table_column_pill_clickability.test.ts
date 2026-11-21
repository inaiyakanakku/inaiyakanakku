import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Table Column Header Pill Clickability & Overlay Hit-Testing', () => {
  const editorCode = fs.readFileSync(
    path.resolve(__dirname, '../src/components/views/RichDocumentEditor.tsx'),
    'utf-8'
  );

  it('ensures Floating Delete Table container uses pointer-events-none so it does not block column pills', () => {
    // Delete table container must be pointer-events-none across its full width
    expect(editorCode).toContain('Floating Delete Table Action');
    expect(editorCode).toMatch(/<div\s+className="absolute z-40 flex items-center justify-end pointer-events-none"/);
    // The inner delete button must remain pointer-events-auto
    expect(editorCode).toContain("isAnyPopoverOpen ? 'pointer-events-none' : 'pointer-events-auto'");
  });

  it('elevates top column controls to z-45 with pointer-events-none container', () => {
    // Top Column Hover Controls wrapper must be elevated and transparent to pointer events
    expect(editorCode).toMatch(/Top Column Hover Controls[\s\S]*?<div\s+className="absolute z-45 flex pointer-events-none"/);
  });

  it('keeps column header pill active when its column cell is selected (isColSelected)', () => {
    // Verifies isColSelected is computed via getTableRowLogicalCells
    expect(editorCode).toContain('const isColSelected = Boolean(');
    expect(editorCode).toContain('getTableRowLogicalCells(parentRow)');
    expect(editorCode).toMatch(/(?:colIndex|cIdx) >= match\.startCol && (?:colIndex|cIdx) <= match\.endCol/);
    expect(editorCode).toMatch(/const isHovered = !isAnyPopoverOpen && \(hoveredColIndex === (?:colIndex|cIdx) \|\| isColSelected\);/);
  });

  it('provides interactive handleSelectColumnForEditing to focus column cells directly from pill clicks', () => {
    // Clicking on ArrowDown / column number or pill body immediately selects and focuses the column cell
    expect(editorCode).toContain('const handleSelectColumnForEditing = (e?: React.MouseEvent) => {');
    expect(editorCode).toContain('setActiveTableCellEl(targetCell)');
    expect(editorCode).toContain('activeTableCellRef.current = targetCell');
    expect(editorCode).toContain('range.selectNodeContents(targetCell)');
    expect(editorCode).toContain('targetCell.focus?.()');
    expect(editorCode).toMatch(/title=\{`Select Column \$\{(?:colIndex|cIdx) \+ 1\} to edit`\}/);
  });

  it('separates row number selection button from row delete button to prevent accidental row deletions', () => {
    // Row controls must have separate Select Row button and Delete Row button
    expect(editorCode).toContain('title={`Select Row ${rIdx + 1} to edit`}');
    expect(editorCode).toContain('title={`Delete Row ${rIdx + 1}`}');
    expect(editorCode).toContain('showEditorToast(`Row ${rIdx + 1} selected for editing`, true);');
  });

  it('restricts column resize splitters to table body so they do not overlap column pills above the table', () => {
    // Column resize handle starts at effectiveRect.top and does not extend -24px into the pill zone
    expect(editorCode).toMatch(/top:\s*`\$\{effectiveRect\.top\}px`/);
    expect(editorCode).toMatch(/height:\s*`\$\{effectiveRect\.height\}px`/);
  });
});
