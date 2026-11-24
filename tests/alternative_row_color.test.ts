import { describe, it, expect } from 'vitest';
import { sanitizeDocumentHtml as clientSanitizeDocumentHtml } from '../src/lib/clientPdfDownload';
import {
  compileTemplateHtml,
  sanitizeDocumentHtml as serverSanitizeDocumentHtml,
  prepareHtmlForPdf
} from '../server/services/documentEngine.js';

describe('Alternative Row Color Preservation in Preview & PDF', () => {
  const sampleLines = [
    { item_number: 1, product_name: 'Product A', quantity: 2, uom: 'pcs', unit_price: 100, line_total: 200 },
    { item_number: 2, product_name: 'Product B', quantity: 1, uom: 'pcs', unit_price: 150, line_total: 150 },
    { item_number: 3, product_name: 'Product C', quantity: 3, uom: 'pcs', unit_price: 50, line_total: 150 },
    { item_number: 4, product_name: 'Product D', quantity: 5, uom: 'pcs', unit_price: 20, line_total: 100 }
  ];

  it('compiles repeating lines with alternating row color, data-alt-row and data-custom-bg attributes', () => {
    const templateHtml = `
      <div data-block="line-items">
        <table data-block="table" data-zebra="true" data-alt-bg="#f5f5f5" data-row-bg="#ffffff" style="width: 100%;">
          <thead>
            <tr style="background-color: #0f172a; color: #ffffff;">
              <th>Item</th><th>Qty</th><th>Total</th>
            </tr>
          </thead>
          <tbody>
            <tr data-line-row="true" style="background-color: #ffffff;">
              <td>\${lines.product_name}</td>
              <td>\${lines.quantity}</td>
              <td>\${lines.line_total}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    const compiled = compileTemplateHtml(templateHtml, '', { lines: sampleLines, company: {}, invoice: {} });

    // Alternating rows (indices 1 and 3) must have data-alt-row="true", data-custom-bg="true", and #f5f5f5 background
    expect(compiled).toContain('data-alt-row="true"');
    expect(compiled).toContain('data-custom-bg="true"');
    expect(compiled).toContain('background-color: #f5f5f5');
    expect(compiled).toContain('Product B');
    expect(compiled).toContain('Product D');
  });

  it('compiles repeating lines when data-zebra is placed on the parent line-items container', () => {
    const templateHtml = `
      <div data-block="line-items" data-zebra="true" data-alt-bg="#f1f5f9" data-row-bg="#ffffff">
        <table data-block="table" style="width: 100%;">
          <tbody>
            <tr data-line-row="true" style="background-color: #ffffff;">
              <td>\${lines.product_name}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    const compiled = compileTemplateHtml(templateHtml, '', { lines: sampleLines, company: {}, invoice: {} });

    expect(compiled).toContain('data-alt-row="true"');
    expect(compiled).toContain('background-color: #f1f5f9');
  });

  it('preserves alternative row colors in client sanitizeDocumentHtml', () => {
    const inputHtml = `
      <table>
        <tbody>
          <tr data-alt-row="true" data-custom-bg="true" style="background-color: #f8fafc;">
            <td data-alt-row="true" data-custom-bg="true" style="background-color: #f8fafc; padding: 8px;">Alternating Row</td>
          </tr>
          <tr style="background-color: #ffffff;">
            <td style="background-color: #ffffff; padding: 8px;">Standard White Row</td>
          </tr>
        </tbody>
      </table>
    `;

    const sanitized = clientSanitizeDocumentHtml(inputHtml);

    // Alternating row must keep its background color
    expect(sanitized).toContain('background-color: #f8fafc');
    expect(sanitized).toContain('data-alt-row="true"');
    expect(sanitized).toContain('data-custom-bg="true"');

    // Standard white row must still be wiped to transparent for watermark visibility
    expect(sanitized).toContain('background-color: transparent');
  });

  it('preserves alternative row colors in server sanitizeDocumentHtml', () => {
    const inputHtml = `
      <table>
        <tbody>
          <tr data-alt-row="true" data-custom-bg="true" style="background-color: #f5f5f5;">
            <td data-alt-row="true" data-custom-bg="true" style="background-color: #f5f5f5; padding: 8px;">Alt Row Content</td>
          </tr>
          <tr style="background-color: #ffffff;">
            <td style="background-color: #ffffff; padding: 8px;">Standard White</td>
          </tr>
        </tbody>
      </table>
    `;

    const sanitized = serverSanitizeDocumentHtml(inputHtml);

    expect(sanitized).toContain('background-color: #f5f5f5');
    expect(sanitized).toContain('data-alt-row="true"');
    expect(sanitized).toContain('background-color: transparent');
  });

  it('prepareHtmlForPdf includes exact print color adjust for alternating rows', () => {
    const rawHtml = `
      <table data-zebra="true">
        <tbody>
          <tr data-alt-row="true" data-custom-bg="true" style="background-color: #f5f5f5;">
            <td data-alt-row="true" data-custom-bg="true">Item 2</td>
          </tr>
        </tbody>
      </table>
    `;

    const prepared = prepareHtmlForPdf(rawHtml);

    // PDF engine CSS must force exact print color adjustment for alternating rows
    expect(prepared).toMatch(/print-color-adjust:\s*exact\s*!important/);
    expect(prepared).toMatch(/\[data-alt-row="true"\]/);
    expect(prepared).toContain('background-color: #f5f5f5');
  });
});
