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

  it('keeps the primary action header fixed at the top with sticky top-0', () => {
    expect(fileContent).toContain('header className="sticky top-0 z-30');
  });

  it('includes Total payable, Cancel, and Save Invoice in the fixed top header', () => {
    // Header should contain Total payable
    const headerSection = fileContent.substring(
      fileContent.indexOf('<header className="sticky top-0'),
      fileContent.indexOf('</header>')
    );

    expect(headerSection).toContain('Total payable:');
    expect(headerSection).toContain('Save Invoice \\u2192');
    expect(headerSection).toContain('Cancel');
  });

  it('keeps bottom form actions static rather than floating over form content', () => {
    expect(fileContent).toContain('Bottom Form Actions (Static, not floating over content when scrolling)');
    expect(fileContent).not.toContain('Bottom Floating Save Bar');
  });
});
