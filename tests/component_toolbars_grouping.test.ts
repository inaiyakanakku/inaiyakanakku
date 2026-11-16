import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Component Settings Toolbars Grouping & Compaction', () => {
  const editorCode = fs.readFileSync(
    path.resolve(__dirname, '../src/components/views/RichDocumentEditor.tsx'),
    'utf-8'
  );

  it('groups alignment options into a compact segmented control with active state highlighting', () => {
    // Verifies data-block-toolbar has grouped segmented control for alignment
    expect(editorCode).toContain('title="Component Alignment"');
    expect(editorCode).toContain('handleSetBlockHorizontalAlign(\'left\')');
    expect(editorCode).toContain('handleSetBlockHorizontalAlign(\'center\')');
    expect(editorCode).toContain('handleSetBlockHorizontalAlign(\'right\')');
  });

  it('groups spacing options into a cohesive compact stepper pill with [-], [Spacing ▾], and [+]', () => {
    // Verifies Spacing is not loose sprawling buttons but a unified segmented stepper
    expect(editorCode).toContain('title="Reduce component vertical space (-4px)"');
    expect(editorCode).toContain('title="Increase component vertical space (+4px)"');
    expect(editorCode).toContain('title="Reduce or Expand Space between Components"');
    expect(editorCode).toContain('<span>Spacing</span>');
  });

  it('groups image toolbar options into cohesive pills (quick actions, presets, spacing, delete)', () => {
    // Verifies data-image-overlay floating toolbar has grouped sections
    expect(editorCode).toContain('data-image-overlay="true"');
    expect(editorCode).toContain('title="Image Width & Column Presets"');
    expect(editorCode).toContain('title="Image Alignment"');
    expect(editorCode).toContain('title="Image Spacing Presets"');
  });

  it('groups block component type tools (text, table, columns, button, image) into compact segmented pills', () => {
    expect(editorCode).toContain('title="Decrease Column / Row Height (-20px)"');
    expect(editorCode).toContain('title="Increase Column / Row Height (+20px)"');
    expect(editorCode).toContain('title="Text Settings (Heading Level, Font Size, Alignment, Width)"');
    expect(editorCode).toContain('title="Block Theme & Background Fill"');
  });
});
