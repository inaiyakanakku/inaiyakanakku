import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { findDuplicateInvoiceItem, type InvoiceItem } from '../src/components/views/CreateInvoiceView';

describe('Duplicate Product Detection in Invoice Line Items', () => {
  const sampleItems: InvoiceItem[] = [
    {
      id: 'item-1',
      productId: 'prod-101',
      productName: 'Adhirasam 250g',
      quantity: 2,
      unit: 'PAC',
      unitPrice: 165,
      taxPercent: 5,
      isTaxInclusive: true,
      discountPercent: 10,
      total: 297,
    },
    {
      id: 'item-2',
      productName: 'Murukku 200g',
      quantity: 1,
      unit: 'BOX',
      unitPrice: 100,
      taxPercent: 5,
      isTaxInclusive: true,
      discountPercent: 0,
      total: 100,
    },
  ];

  it('detects a duplicate product matching by productId even if name casing differs', () => {
    const match = findDuplicateInvoiceItem(sampleItems, {
      id: 'prod-101',
      product_name: 'Adhirasam 250g Pack',
    });
    expect(match).not.toBeNull();
    expect(match?.index).toBe(0);
    expect(match?.item.id).toBe('item-1');
  });

  it('detects a duplicate product matching by case-insensitive trimmed product name when productId is absent', () => {
    const match = findDuplicateInvoiceItem(sampleItems, {
      id: 'prod-other',
      name: '  murukku 200g  ',
    });
    expect(match).not.toBeNull();
    expect(match?.index).toBe(1);
    expect(match?.item.id).toBe('item-2');
  });

  it('returns null when adding a distinct product not already on the invoice', () => {
    const match = findDuplicateInvoiceItem(sampleItems, {
      id: 'prod-999',
      product_name: 'Wheat Bhadhusha 250g',
    });
    expect(match).toBeNull();
  });

  it('shows a single error alert dialog and cancels duplicate addition without qty adjustment buttons', () => {
    const createInvoicePath = path.resolve(__dirname, '../src/components/views/CreateInvoiceView.tsx');
    const content = fs.readFileSync(createInvoicePath, 'utf8');

    const dupBlock = content.slice(
      content.indexOf('const addItemFromProduct = (prod: any) => {'),
      content.indexOf('const duplicateDialog =') > -1
        ? content.indexOf('const duplicateDialog =')
        : content.indexOf('const productName = prod.product_name')
    );

    expect(dupBlock).not.toContain('notifyWarning');
    expect(content).toContain('Addition was cancelled — edit the existing row instead.');
    expect(content).not.toContain('Increase Qty');
  });
});
