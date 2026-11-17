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
});
