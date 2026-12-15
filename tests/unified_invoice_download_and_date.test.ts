import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  buildInvoiceDocumentData,
  buildUnifiedInvoiceGeneratePayload,
  normalizeInvoiceForDocument,
} from '../src/lib/invoiceDocumentPayload.js';
import { compileTemplateHtml } from '../server/services/documentEngine.js';

describe('Unified Invoice Preview & Download Payload', () => {
  const sampleInclusiveInvoice = {
    id: 'inv-akms-266',
    invoice_number: 'AKMS - 266',
    customer_name: 'Mr. Subramaniyan',
    place_of_supply: '33-Tamil Nadu',
    subtotal: 535.72,
    tax_total: 26.78,
    cgst_total: 13.4,
    sgst_total: 13.38,
    igst_total: 0,
    discount_total: 187.5,
    round_off: 0.5,
    grand_total: 563.0,
    amount_paid: 0,
    items: [
      {
        productName: 'Varagu Thenkuzhal',
        quantity: 0.5,
        unit: 'KG',
        unitPrice: 600,
        discountPercent: 25,
        discountAmount: 75,
        taxRate: 5,
        isTaxInclusive: true,
        lineTotal: 225,
      },
      {
        productName: 'Thooyamalli Butter Murukku',
        quantity: 0.5,
        unit: 'KG',
        unitPrice: 600,
        discountPercent: 25,
        discountAmount: 75,
        taxRate: 5,
        isTaxInclusive: true,
        lineTotal: 225,
      },
      {
        productName: 'Kambu Mixture',
        quantity: 0.25,
        unit: 'KG',
        unitPrice: 600,
        discountPercent: 25,
        discountAmount: 37.5,
        taxRate: 5,
        isTaxInclusive: true,
        lineTotal: 112.5,
      },
    ],
  };

  it('computes ₹750.00 gross_total_incl_gst (not ₹787.50) for 5% GST-inclusive items', () => {
    const normalized = normalizeInvoiceForDocument(sampleInclusiveInvoice, { isGstRegistered: true });
    expect(normalized.hasTaxInclusiveItems).toBe(true);
    expect(normalized.grossTotalInclGstAmount).toBe(750);

    const payload = buildUnifiedInvoiceGeneratePayload(sampleInclusiveInvoice, {
      moduleApiName: 'invoices',
      isGstRegistered: true,
    });
    expect(payload.data.document.gross_total_incl_gst).toBe('750.00');
    expect(payload.data.document.has_tax_inclusive_items).toBe('true');
    expect(payload.data.lines.every((l) => l.is_tax_inclusive === true)).toBe(true);

    // Compile against an inclusive totals template and verify rendered Total Amount is ₹750.00, not ₹787.50
    const templateHtml = `
      <div class="totals-bank-grid">
        <div class="right-pane" data-totals-mode="inclusive"></div>
      </div>
    `;
    const compiled = compileTemplateHtml(templateHtml, '', {
      company: { gst_enabled: true, ...payload.data.company },
      ...payload.data,
    });
    expect(compiled).toContain('Total Amount');
    expect(compiled).toContain('₹750.00');
    expect(compiled).not.toContain('₹787.50');
  });

  it('unifies InvoiceDetailView, InvoicesView, and InvoicePreviewModal around shared payload builder', () => {
    const detailCode = fs.readFileSync(
      path.resolve(__dirname, '../src/components/views/InvoiceDetailView.tsx'),
      'utf8'
    );
    const previewCode = fs.readFileSync(
      path.resolve(__dirname, '../src/components/common/InvoicePreviewModal.tsx'),
      'utf8'
    );
    const listCode = fs.readFileSync(
      path.resolve(__dirname, '../src/components/views/InvoicesView.tsx'),
      'utf8'
    );

    expect(previewCode).toContain('normalizeInvoiceForDocument');
    expect(previewCode).toContain('buildInvoiceDocumentData');
    expect(detailCode).toContain('buildUnifiedInvoiceGeneratePayload');
    expect(detailCode).toContain('buildInvoiceDocumentData');
    expect(detailCode).toContain('fetchFullInvoiceIfIncomplete');
    expect(listCode).toContain('buildUnifiedInvoiceGeneratePayload');
    expect(listCode).toContain('fetchFullInvoiceIfIncomplete');

    const docData = buildInvoiceDocumentData(
      sampleInclusiveInvoice,
      normalizeInvoiceForDocument(sampleInclusiveInvoice, { isGstRegistered: true }),
      { isGstRegistered: true }
    );
    expect(docData.document.gross_total_incl_gst).toBe('750.00');
  });
});
