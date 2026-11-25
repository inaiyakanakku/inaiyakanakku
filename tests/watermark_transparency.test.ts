import { describe, it, expect } from 'vitest';
import {
  sanitizeDocumentHtml,
  prepareHtmlForClientPdfCapture,
} from '../src/lib/clientPdfDownload';
// @ts-ignore
import { prepareHtmlForPdf } from '../server/services/documentEngine.js';
import { SWIPE_GRID_TEMPLATE_CSS } from '../src/lib/defaultInvoiceTemplate';

describe('Watermark Visibility & Table Background Transparency', () => {
  it('sanitizes table, tr, and td solid white backgrounds to transparent', () => {
    const inputHtml = `
      <table data-block="table" style="width: 100%; background-color: rgb(255, 255, 255); border: 1px solid #000;">
        <tbody>
          <tr style="background-color: rgb(255, 255, 255); color: #000;">
            <td style="background-color: #ffffff; padding: 8px;">Bank Account: 123456</td>
            <td style="background-color: rgb(255, 255, 255); padding: 8px;">IFSC: IDIB0001</td>
          </tr>
          <tr style="background-color: #ffffff;">
            <td style="background-color: #f8fafc; padding: 8px;">Total Discount</td>
            <td style="padding: 8px;">Amount Payable</td>
          </tr>
        </tbody>
      </table>
    `;

    const sanitized = sanitizeDocumentHtml(inputHtml);

    // Default white and off-white backgrounds must be converted to transparent
    expect(sanitized).not.toContain('background-color: rgb(255, 255, 255)');
    expect(sanitized).not.toContain('background-color: #ffffff');
    expect(sanitized).toContain('background-color: transparent');
  });

  it('preserves user-defined custom colored background when data-custom-bg is true', () => {
    const inputHtml = `
      <table>
        <tbody>
          <tr>
            <td data-custom-bg="true" style="background-color: #1e40af; color: #ffffff;">Highlighted Cell</td>
            <td style="background-color: #ffffff;">Normal Cell</td>
          </tr>
        </tbody>
      </table>
    `;

    const sanitized = sanitizeDocumentHtml(inputHtml);

    // Custom background must be preserved
    expect(sanitized).toContain('background-color: #1e40af');
    // Normal white cell must be transparent
    expect(sanitized).toContain('background-color: transparent');
  });

  it('SWIPE_GRID_TEMPLATE_CSS specifies transparent background for sheet, th, and grand-total-row', () => {
    expect(SWIPE_GRID_TEMPLATE_CSS).toMatch(/\.swipe-invoice-sheet\s*\{[^}]*background:\s*transparent;/i);
    expect(SWIPE_GRID_TEMPLATE_CSS).toMatch(/\.items-grid-table\s+th\s*\{[^}]*background:\s*transparent;/i);
    expect(SWIPE_GRID_TEMPLATE_CSS).toMatch(/\.grand-total-row\s*\{[^}]*background:\s*transparent;/i);
  });

  it('sets position: relative on body and transparent overrides in both client and server PDF HTML prep', () => {
    const sampleDoc = '<html><head></head><body><table data-block="table"><tr><td>Item</td></tr></table></body></html>';
    const clientPrepared = prepareHtmlForClientPdfCapture(sampleDoc, { pageSize: 'A4', orientation: 'PORTRAIT' });
    const serverPrepared = prepareHtmlForPdf(sampleDoc, { pageSize: 'A4', orientation: 'PORTRAIT' });

    expect(clientPrepared).toMatch(/body\s*\{[^}]*position:\s*relative\s*!important/i);
    expect(clientPrepared).toContain('background-color: transparent !important');
    expect(serverPrepared).toMatch(/body\s*\{[^}]*position:\s*relative\s*!important/i);
    expect(serverPrepared).toContain('background-color: transparent !important');
  });
});
