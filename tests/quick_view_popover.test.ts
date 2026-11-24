import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Quick View Popover & Layout Mode', () => {
  const filePath = path.resolve(__dirname, '../src/components/views/CreateInvoiceView.tsx');
  const fileContent = fs.readFileSync(filePath, 'utf-8');

  it('does NOT expand inline table row UI when Quick View is opened', () => {
    // The previous inline expanding block inside <td> should no longer exist
    expect(fileContent).not.toContain('Inline Quickview Popover / Card');
    expect(fileContent).not.toContain('grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]');
  });

  it('renders Quick View floating on top with fixed positioning and high z-index', () => {
    expect(fileContent).toContain('Floating Quick View Popover on top');
    expect(fileContent).toContain("position: 'fixed'");
    expect(fileContent).toContain('z-50');
    // Has outside click backdrop dismiss
    expect(fileContent).toContain('fixed inset-0 z-40 bg-slate-900/10');
  });

  it('fetches and honors dynamic QUICK_VIEW layout option for PRODUCTS', () => {
    expect(fileContent).toContain('/api/v1/layouts?entityType=PRODUCTS&layoutType=QUICK_VIEW');
    expect(fileContent).toContain('productQuickViewLayout');
    expect(fileContent).toContain('getProductQuickViewFields');
  });

  it('renders fields one after another as clean label and value pairs without editable input boxes', () => {
    expect(fileContent).toContain('divide-y divide-slate-100');
    expect(fileContent).toContain('{field.label}:');
    expect(fileContent).toContain('{field.value}');
    // No white input mock boxes
    expect(fileContent).not.toContain('bg-white/80 dark:bg-background/80 p-1.5 rounded border border-slate-200/60');
  });

  it('uses clean Eye icon button for Quick View without redundant text button or external link', () => {
    // Redundant text button and external link removed
    expect(fileContent).not.toContain('>Quickview</button>');
    expect(fileContent).toContain('aria-label="Quick View"');
    expect(fileContent).toContain('<Eye className="h-3.5 w-3.5" />');
  });
});
