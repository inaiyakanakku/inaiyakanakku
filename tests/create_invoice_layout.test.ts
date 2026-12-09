import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('CreateInvoiceView Action Bar Layout', () => {
  const filePath = path.resolve(__dirname, '../src/components/views/CreateInvoiceView.tsx');
  const fileContent = fs.readFileSync(filePath, 'utf-8');

  it('does NOT contain sticky bottom floating bars that obscure scrolling', () => {
    expect(fileContent).not.toContain('sticky bottom-2');
    expect(fileContent).not.toContain('sticky bottom-');
  });

  it('keeps the primary action header fixed at the top above an inner scroll container', () => {
    expect(fileContent).toContain('header className="shrink-0 z-30 bg-card');
    expect(fileContent).toContain('flex-1 min-h-0 overflow-y-auto');
  });

  it('includes Total payable, Cancel, and Save Invoice in the fixed top header', () => {
    // Header should contain Total payable
    const headerSection = fileContent.substring(
      fileContent.indexOf('<header className="shrink-0 z-30'),
      fileContent.indexOf('</header>')
    );

    expect(headerSection).toContain('Total payable:');
    expect(headerSection).toContain('Save Invoice \\u2192');
    expect(headerSection).toContain('Cancel');
  });

  it('uses isolated fixed headers and inner scroll containers in CustomersView and ProductsView detail/form pages', () => {
    for (const relPath of ['../src/components/views/CustomersView.tsx', '../src/components/views/ProductsView.tsx']) {
      const content = fs.readFileSync(path.resolve(__dirname, relPath), 'utf-8');
      expect(content).not.toContain('sticky top-0 z-30');
      expect(content).toContain('<header className="shrink-0 z-30 bg-card border-b border-border');
      expect(content).toContain('flex-1 min-h-0 overflow-y-auto pb-20 [scrollbar-gutter:stable]');
    }
  });

  it('keeps bottom form actions static rather than floating over form content', () => {
    expect(fileContent).toContain('Bottom Form Actions (Static, not floating over content when scrolling)');
    expect(fileContent).not.toContain('Bottom Floating Save Bar');
  });
});
