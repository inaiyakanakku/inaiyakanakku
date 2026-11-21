import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Component Settings Toolbars Grouping & Compaction', () => {
  const editorCode = fs.readFileSync(
    path.resolve(__dirname, '../src/components/views/RichDocumentEditor.tsx'),
    'utf-8'
  );

  it('groups alignment and spacing into a single menu option in data-block-toolbar', () => {
    // Verifies data-block-toolbar has collapsed alignment & spacing into a single option dropdown menu
    expect(editorCode).toContain('data-toolbar-dropdown="block-spacing-align"');
    expect(editorCode).toContain('title="Component Alignment & Spacing Menu"');
    expect(editorCode).toContain('<span>Align & Spacing</span>');

    // Inside the dropdown menu, both alignment and spacing options are available
    expect(editorCode).toContain('handleSetBlockHorizontalAlign(\'left\')');
    expect(editorCode).toContain('handleSetBlockHorizontalAlign(\'center\')');
    expect(editorCode).toContain('handleSetBlockHorizontalAlign(\'right\')');
    expect(editorCode).toContain('handleAdjustBlockSpacing(-4)');
    expect(editorCode).toContain('handleAdjustBlockSpacing(4)');
    expect(editorCode).toContain('-4px Reduce');
    expect(editorCode).toContain('+4px Expand');
  });

  it('groups alignment and spacing into a single menu option in data-image-overlay', () => {
    // Verifies data-image-overlay floating toolbar has collapsed alignment & spacing into a single option menu
    expect(editorCode).toContain('data-image-overlay="true"');
    expect(editorCode).toContain('data-toolbar-dropdown="image-spacing-align"');
    expect(editorCode).toContain('title="Image Alignment & Spacing Menu"');
    expect(editorCode).toContain('Vertical Alignment');
    expect(editorCode).toContain('Horizontal Alignment');
  });

  it('groups block component type tools (text, table, columns, button, image) into compact segmented pills', () => {
    expect(editorCode).toContain('title="Decrease Column / Row Height (-20px)"');
    expect(editorCode).toContain('title="Increase Column / Row Height (+20px)"');
    expect(editorCode).toContain('title="Text Settings (Heading Level, Font Size, Alignment, Width)"');
    expect(editorCode).toContain('title="Block Theme & Background Fill"');
  });

  it('positions table component toolbar at the bottom side to avoid clashing with column customization controls', () => {
    // Verifies that table components place toolbar at the bottom (${blockOverlayRect.height + 8}px)
    expect(editorCode).toContain('isTableComponent');
    expect(editorCode).toContain('blockOverlayRect.height + 8');
    expect(editorCode).toContain("isTableComponent\n                        ? `${blockOverlayRect.height + 8}px`");
  });

  it('clamps component toolbars to paper boundaries (minimum 12px) preventing toolbar from hiding inside left panel', () => {
    // Verifies minimum paper left clamping exists for both block toolbar and image overlay
    expect(editorCode).toContain('const minPaperLeft = 12;');
    expect(editorCode).toContain('targetPaperLeft - (blockOverlayRect.left - 2)');
    expect(editorCode).toContain('targetPaperLeft - imageOverlayRect.left');
  });

  it('preserves full width when aligning table and line-items components (never shrinks to 60%)', () => {
    // Verifies that handleSetBlockHorizontalAlign checks !isTable before shrinking full-width blocks
    expect(editorCode).toContain('const isTable = target.tagName === \'TABLE\' ||');
    expect(editorCode).toContain('if (isFullWidth && !isTable)');
    expect(editorCode).toContain('target.style.setProperty(\'display\', isTable ? (target.tagName === \'TABLE\' ? \'table\' : \'block\') : \'block\', \'important\')');
  });

  it('disables table splitters and hover controls when toolbar popovers are open', () => {
    // Verifies isAnyPopoverOpen disables pointer events on data-table-toolbar and table splitters
    expect(editorCode).toContain('const isAnyPopoverOpen = blockSpacingOpen || tableHeightMenuOpen || floatingImageAlignOpen');
    expect(editorCode).toContain('isAnyPopoverOpen ? \'pointer-events-none\' : \'pointer-events-auto\'');
    expect(editorCode).toContain('isAnyPopoverOpen || (activeResizingColIndex !== null && !isResizingThis)');
    expect(editorCode).toContain('isAnyPopoverOpen || (activeResizingRowIndex !== null && !isResizingThis)');
  });

  it('groups table height increase and adjustment options into a single compact menu dropdown', () => {
    // Verifies data-toolbar-dropdown="table-height" exists on table components
    expect(editorCode).toContain('data-toolbar-dropdown="table-height"');
    expect(editorCode).toContain('title="Table Row / Column Height Options Menu"');
    expect(editorCode).toContain('<span>Height</span>');

    // Verifies options inside the dropdown menu: quick adjustments, presets, custom height, and scope toggle
    expect(editorCode).toContain('handleAdjustTableRowHeight(-20)');
    expect(editorCode).toContain('handleAdjustTableRowHeight(20)');
    expect(editorCode).toContain('-20px Reduce');
    expect(editorCode).toContain('+20px Expand');
    expect(editorCode).toContain('handleSetTableRowHeight(p.val)');
    expect(editorCode).toContain('Custom Height (px)');
    expect(editorCode).toContain('Target Scope');
  });

  it('isolates mouse move and enter events on toolbars from background table splitters', () => {
    // Verifies toolbar and popover dropdowns stop event propagation and clear hovered row/col state
    expect(editorCode).toContain('setHoveredColIndex(null);');
    expect(editorCode).toContain('setHoveredRowIndex(null);');
    expect(editorCode).toContain('setHoveredTableEl(null);');
  });

  it('allows targeting vertical spacing to Bottom Only (default), Top Only, or Both', () => {
    // Verifies spacingTargetSide defaults to bottom and provides 3-way toggle
    expect(editorCode).toContain("useState<'bottom' | 'top' | 'both'>('bottom')");
    expect(editorCode).toContain("setSpacingTargetSide('bottom')");
    expect(editorCode).toContain("setSpacingTargetSide('top')");
    expect(editorCode).toContain("setSpacingTargetSide('both')");
    expect(editorCode).toContain("handleSetBlockSpacing(null, s.val)");
    expect(editorCode).toContain("handleSetBlockSpacing(s.val, null)");
  });

  it('provides an expand/collapse toggle for Reorder Columns & Header Titles in Line Items modal', () => {
    // Verifies lineItemsColumnsCollapsed state defaults to collapsed (true) and provides interactive toggle header
    expect(editorCode).toContain('const [lineItemsColumnsCollapsed, setLineItemsColumnsCollapsed] = useState(true);');
    expect(editorCode).toContain('setLineItemsColumnsCollapsed(!lineItemsColumnsCollapsed)');
    expect(editorCode).toContain("lineItemsColumnsCollapsed ? 'Expand' : 'Collapse'");
    expect(editorCode).toContain('!lineItemsColumnsCollapsed && (');
    expect(editorCode).toContain('Reorder Columns &amp; Header Titles');
  });

  it('pins the Live Interactive Preview fixed in place with independent left-column scrolling in Line Items modal', () => {
    // Verifies the two-column grid uses independent scroll boundaries
    expect(editorCode).toContain('grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto lg:overflow-hidden pr-1 flex-1 min-h-0');
    expect(editorCode).toContain('lg:col-span-7 space-y-4 lg:overflow-y-auto lg:pr-3 min-h-0 h-full [scrollbar-width:thin]');
    expect(editorCode).toContain('lg:col-span-5 space-y-2 flex flex-col min-h-0 h-full');
  });

  it('supports minimum table rows and empty space configuration in Line Items modal', () => {
    expect(editorCode).toContain('const [lineItemsMinRows, setLineItemsMinRows] = useState<number>(0);');
    expect(editorCode).toContain("const [lineItemsEmptyRowsStyle, setLineItemsEmptyRowsStyle] = useState<'continuous' | 'grid'>('continuous');");
    expect(editorCode).toContain('Minimum Table Height &amp; Empty Rows');
    expect(editorCode).toContain('data-min-rows="${minRows}"');
    expect(editorCode).toContain('data-empty-rows-style="${emptyRowsStyle}"');
  });

  it('provides comprehensive Merge Column and Unmerge Column options across toolbar, column headers, and sidebar', () => {
    // 1. Floating Table Toolbar Merge Dropdown
    expect(editorCode).toContain('data-toolbar-dropdown="table-merge"');
    expect(editorCode).toContain('title="Merge Columns / Cells"');
    expect(editorCode).toContain('<span>Merge</span>');
    expect(editorCode).toContain('handleMergeTableCellWithNext');
    expect(editorCode).toContain('handleMergeColumnAtIndex');
    expect(editorCode).toContain('handleUnmergeTableCell');
    expect(editorCode).toContain('handleUnmergeColumnAtIndex');

    // 2. Top Column Hover Header Merge and Unmerge Buttons
    expect(editorCode).toContain('title={`Merge Column ${cIdx + 1} with Column ${cIdx + 2}`}');
    expect(editorCode).toContain('title={`Unmerge Column ${cIdx + 1}`}');

    // 3. Sidebar Table Panel Merge and Unmerge Buttons
    expect(editorCode).toContain('title="Merge active cell horizontally with next column"');
    expect(editorCode).toContain('title="Split merged cell back into separate columns"');

    // 4. Popover state coordination
    expect(editorCode).toContain('const [tableMergeMenuOpen, setTableMergeMenuOpen] = useState(false);');
  });

  it('keeps Table Settings modal within available viewport height (max-h-[85vh]) with scrollable body and fixed footer', () => {
    // Form container must enforce maximum viewport height and flex-column layout
    expect(editorCode).toContain('max-h-[85vh] sm:max-h-[88vh] flex flex-col animate-in zoom-in-95 duration-150 text-foreground overflow-hidden');

    // Modal body is independently scrollable so all rows/cols, height, colors, and border options fit
    expect(editorCode).toContain('p-6 space-y-5 overflow-y-auto flex-1 min-h-0');

    // Save and Cancel footer buttons are pinned to the bottom (shrink-0) and never hidden
    expect(editorCode).toContain('flex items-center justify-end gap-2 px-6 py-3.5 border-t border-border bg-card/95 backdrop-blur-xs shrink-0');
    expect(editorCode).toContain('{tableModalMode === \'edit\' ? \'Save Changes\' : \'Insert Table\'}');
  });

  it('separates Quick Toolbar cleanly between Table and Line Items, removing border options from floating toolbar', () => {
    // 1. Mutually exclusive detection
    expect(editorCode).toContain('const isLineItems = activeBlockType === \'line-items\' || (');
    expect(editorCode).toContain('const isTable = activeBlockType === \'table\' || (');
    expect(editorCode).toContain('!isLineItems && (activeBlockEl?.tagName === \'TABLE\' || !!tableTarget)');

    // 2. Dedicated Table Group 2: Table Properties, Height, Merge, Drop Slot
    expect(editorCode).toContain('{/* Group 2: Table Contextual Tools (Dedicated to Table Only) */}');
    expect(editorCode).toContain('<span>Table Properties</span>');

    // 3. Dedicated Line Items Group 2: Line Items customizer, Line Item Margin
    expect(editorCode).toContain('{/* Group 2: Line Items Contextual Tools (Dedicated to Line Items Only) */}');
    expect(editorCode).toContain('openLineItemSettingsForElement(lineItemTarget)');
    expect(editorCode).toContain('data-toolbar-dropdown="line-item-margin"');

    // 4. Border settings dropdown removed from quickbar (moved inside Table Settings modal)
    expect(editorCode).not.toContain('data-toolbar-dropdown="table-border"');

    // 5. Group 3 Settings Gear shown only for other components (!isTable && !isLineItems)
    expect(editorCode).toContain('{/* Group 3: Component Settings Gear (Only for other components like Button, Image, Spacer, Columns, Text) */}');
    expect(editorCode).toContain('{!isTable && !isLineItems && (');
  });

  it('provides reliable pointer hit-testing and bottom-aligned transform for column header pills', () => {
    // Column header container uses pointer-events-auto and items-end
    expect(editorCode).toContain('absolute flex items-end justify-center pb-0.5 transition-all pointer-events-auto');

    // Pill scales from bottom center so it does not bleed into the cell below
    expect(editorCode).toContain("style={{ transformOrigin: 'bottom center' }}");
  });
});
