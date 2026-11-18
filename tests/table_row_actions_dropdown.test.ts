import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Table Row Actions & Three-Dot Options Dropdown Overlay', () => {
  const invoicesViewPath = path.resolve(__dirname, '../src/components/views/InvoicesView.tsx');
  const rowActionMenuPath = path.resolve(__dirname, '../src/components/common/RowActionMenu.tsx');

  const invoicesViewCode = fs.readFileSync(invoicesViewPath, 'utf8');
  const rowActionMenuCode = fs.readFileSync(rowActionMenuPath, 'utf8');

  it('uses Radix DropdownMenu for the three-dot more options in InvoicesView to portal on top of table scroll containers', () => {
    // Verifies the three-dot button is wrapped in a DropdownMenu rather than trapped in a local relative div
    expect(invoicesViewCode).toContain('<DropdownMenu>');
    expect(invoicesViewCode).toContain('<MoreHorizontal className="h-4 w-4" />');
    expect(invoicesViewCode).toContain('<DropdownMenuContent align="end" className="w-48 z-50">');
    
    // Verifies all actions are rendered as accessible DropdownMenuItems
    expect(invoicesViewCode).toContain('handleOpenPreview(inv)');
    expect(invoicesViewCode).toContain('handleDownloadInvoiceDirectly(inv)');
    expect(invoicesViewCode).toContain('openInvoiceDetail(inv)');
    expect(invoicesViewCode).toContain('openInvoiceEdit(inv)');
    expect(invoicesViewCode).toContain('handleMarkAsPaid(inv)');
    expect(invoicesViewCode).toContain('setInvoiceToCancel(inv)');
    expect(invoicesViewCode).toContain('handleDeleteInvoice(inv)');

    // Verifies that trapped relative/absolute inner divs and row backdrop hacks are removed
    expect(invoicesViewCode).not.toContain('openRowActionId');
    expect(invoicesViewCode).not.toContain('setOpenRowActionId');
  });

  it('uses Radix DropdownMenu in the shared RowActionMenu component to float on top of all list views', () => {
    // Verifies shared RowActionMenu renders with DropdownMenu and DropdownMenuContent
    expect(rowActionMenuCode).toContain("from '@/components/ui/dropdown-menu'");
    expect(rowActionMenuCode).toContain('<DropdownMenu>');
    expect(rowActionMenuCode).toContain('<DropdownMenuTrigger asChild>');
    expect(rowActionMenuCode).toContain('<DropdownMenuContent align={align === \'left\' ? \'start\' : \'end\'} className="w-44 z-50">');
    expect(rowActionMenuCode).toContain('<DropdownMenuItem');

    // Verifies absence of old absolute popup trapped inside table cells
    expect(rowActionMenuCode).not.toContain('absolute ${');
    expect(rowActionMenuCode).not.toContain('isOpen &&');
  });
});
