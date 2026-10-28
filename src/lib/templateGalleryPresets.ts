// src/lib/templateGalleryPresets.ts
// Professional pre-built template presets for the Layro Pro Template Gallery

export interface GalleryTemplatePreset {
  id: string;
  name: string;
  module: string;
  category: string;
  description: string;
  badge?: string;
  html: string;
  css: string;
}

export const TEMPLATE_GALLERY_PRESETS: GalleryTemplatePreset[] = [
  {
    id: 'blank',
    name: 'Blank',
    module: 'invoices',
    category: 'Invoices',
    description: 'Start from scratch with a clean, unstyled blank document canvas.',
    html: `<div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b;">
  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px;">
    <div>
      <h1 style="font-size: 24px; font-weight: bold; margin: 0; color: #0f172a;">INVOICE</h1>
      <p style="font-size: 13px; color: #64748b; margin: 4px 0 0;">\${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 16px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 12px; color: #64748b; margin: 2px 0 0;">\${Organization.Street}, \${Organization.City}</p>
    </div>
  </div>
  <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
  <p style="font-size: 13px; color: #64748b;">Add components from the left sidebar to build your custom invoice...</p>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; margin: 0; padding: 0; }`,
  },
  {
    id: 'black-and-white',
    name: 'Black and white',
    module: 'invoices',
    category: 'Invoices',
    description: 'High-contrast monochrome layout with clean lines, dark headers, and sharp typography.',
    badge: 'Popular',
    html: `<div style="font-family: Arial, Helvetica, sans-serif; color: #000000; padding: 24px; line-height: 1.5;">
  <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000000; padding-bottom: 16px;">
    <div>
      <h1 style="font-size: 26px; font-weight: 900; letter-spacing: -0.02em; margin: 0; text-transform: uppercase;">TAX INVOICE</h1>
      <p style="font-size: 12px; margin: 4px 0 0; font-weight: bold;"># \${Invoices.Invoice Number}</p>
      <p style="font-size: 11px; margin: 2px 0 0; color: #444444;">Date: \${Invoices.Invoice Date}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: 800; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 11px; margin: 3px 0 0;">\${Organization.Street}, \${Organization.City}</p>
      <p style="font-size: 11px; margin: 1px 0 0;">GSTIN: \${Organization.Tax ID}</p>
      <p style="font-size: 11px; margin: 1px 0 0;">Phone: \${Organization.Phone}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin: 20px 0; font-size: 12px;">
    <div style="width: 48%; border: 1px solid #000000; padding: 12px;">
      <strong style="text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em; display: block; margin-bottom: 6px; border-bottom: 1px solid #ddd; padding-bottom: 4px;">BILLED TO:</strong>
      <div style="font-weight: bold; font-size: 13px;">\${Invoices.Contact Name}</div>
      <div>\${Invoices.Billing Street}</div>
      <div>\${Invoices.Billing City}, \${Invoices.Billing State} - \${Invoices.Billing Code}</div>
      <div style="margin-top: 4px; font-size: 11px;">GSTIN: \${Invoices.GSTIN}</div>
    </div>
    <div style="width: 48%; border: 1px solid #000000; padding: 12px;">
      <strong style="text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em; display: block; margin-bottom: 6px; border-bottom: 1px solid #ddd; padding-bottom: 4px;">PAYMENT TERMS:</strong>
      <div>Due Date: <strong>\${Invoices.Due Date}</strong></div>
      <div>P.O. Number: <strong>\${Invoices.Purchase Order}</strong></div>
      <div>Place of Supply: <strong>\${Invoices.Place of Supply}</strong></div>
      <div>Status: <strong>\${Invoices.Status}</strong></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px;">
    <thead>
      <tr style="background-color: #000000; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left; width: 45%;">Item Description</th>
        <th style="padding: 8px 10px; text-align: right; width: 15%;">Unit Price</th>
        <th style="padding: 8px 10px; text-align: right; width: 10%;">Qty</th>
        <th style="padding: 8px 10px; text-align: right; width: 12%;">GST %</th>
        <th style="padding: 8px 10px; text-align: right; width: 18%;">Amount (₹)</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #cccccc;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Tax Rate}%</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: flex-end; margin-top: 20px;">
    <div style="width: 280px; border: 1px solid #000000; padding: 12px; font-size: 12px;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
        <span>Sub Total:</span>
        <span>\${Invoices.Sub Total}</span>
      </div>
      <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
        <span>Tax Total (CGST+SGST):</span>
        <span>\${Invoices.Tax}</span>
      </div>
      <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 14px; border-top: 2px solid #000000; padding-top: 8px;">
        <span>Grand Total:</span>
        <span>\${Invoices.Grand Total}</span>
      </div>
    </div>
  </div>

  <div style="margin-top: 40px; border-top: 1px dashed #999999; padding-top: 16px; display: flex; justify-content: space-between; font-size: 11px;">
    <div>
      <p style="margin: 0; font-weight: bold;">Terms &amp; Conditions:</p>
      <p style="margin: 4px 0 0; color: #555555;">Payment due within agreed terms. Goods once sold will not be taken back.</p>
    </div>
    <div style="text-align: right;">
      <p style="margin: 0; font-weight: bold;">Authorized Signatory</p>
      <div style="height: 40px;"></div>
      <p style="margin: 0; color: #555555;">For \${Organization.Organization Name}</p>
    </div>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'flatline',
    name: 'Flatline',
    module: 'invoices',
    category: 'Invoices',
    description: 'Modern corporate layout with a prominent header band and compact financial summary.',
    badge: 'Popular',
    html: `<div style="font-family: 'Segoe UI', Helvetica, Arial, sans-serif; color: #1e293b; padding: 24px;">
  <div style="background-color: #334155; color: #ffffff; padding: 20px 24px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
    <div>
      <h1 style="font-size: 24px; font-weight: bold; margin: 0; letter-spacing: -0.02em;">INVOICE</h1>
      <p style="font-size: 12px; opacity: 0.85; margin: 4px 0 0;"># \${Invoices.Invoice Number} • \${Invoices.Invoice Date}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 11px; opacity: 0.85; margin: 2px 0 0;">\${Organization.City}, \${Organization.State}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin-bottom: 24px; font-size: 12px;">
    <div style="width: 48%; background: #f8fafc; border-left: 3px solid #334155; padding: 12px 16px; border-radius: 0 6px 6px 0;">
      <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em;">Client Details</span>
      <div style="font-weight: bold; font-size: 14px; color: #0f172a; margin-top: 4px;">\${Invoices.Contact Name}</div>
      <div style="color: #475569; margin-top: 2px;">\${Invoices.Billing Street}, \${Invoices.Billing City}</div>
      <div style="color: #475569;">GSTIN: \${Invoices.GSTIN}</div>
    </div>
    <div style="width: 48%; background: #f8fafc; border-left: 3px solid #334155; padding: 12px 16px; border-radius: 0 6px 6px 0;">
      <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em;">Invoice Summary</span>
      <div style="margin-top: 4px;">Due Date: <strong>\${Invoices.Due Date}</strong></div>
      <div>PO Ref: <strong>\${Invoices.Purchase Order}</strong></div>
      <div>Payment Status: <span style="display: inline-block; padding: 1px 6px; background: #e2e8f0; border-radius: 4px; font-size: 10px; font-weight: bold;">\${Invoices.Status}</span></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px;">
    <thead>
      <tr style="background-color: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #334155;">
        <th style="padding: 10px 12px; text-align: left;">Item &amp; Description</th>
        <th style="padding: 10px 12px; text-align: right;">Rate</th>
        <th style="padding: 10px 12px; text-align: right;">Qty</th>
        <th style="padding: 10px 12px; text-align: right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 12px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 12px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 12px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: space-between; align-items: flex-start;">
    <div style="font-size: 11px; color: #64748b; max-width: 320px;">
      <p style="margin: 0; font-weight: bold; color: #334155;">Payment Bank Transfer:</p>
      <p style="margin: 4px 0 0;">Bank: Indian Overseas Bank • A/C: 104402000001234 • IFSC: IOBA0001044</p>
    </div>
    <div style="width: 240px; font-size: 12px;">
      <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9;">
        <span>Subtotal:</span>
        <span style="font-weight: 600;">\${Invoices.Sub Total}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9;">
        <span>GST:</span>
        <span style="font-weight: 600;">\${Invoices.Tax}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 10px 0; font-size: 15px; font-weight: bold; color: #0f172a; border-top: 2px solid #334155;">
        <span>Total Due:</span>
        <span>\${Invoices.Grand Total}</span>
      </div>
    </div>
  </div>
</div>`,
    css: `body { font-family: 'Segoe UI', Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'lite',
    name: 'Lite',
    module: 'invoices',
    category: 'Invoices',
    description: 'Clean minimalist layout with soft blue accent rules and modern spacing.',
    html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #334155; padding: 28px; line-height: 1.6;">
  <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 20px;">
    <div>
      <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #2563eb; letter-spacing: 0.08em;">Official Invoice</span>
      <h1 style="font-size: 26px; font-weight: 700; color: #0f172a; margin: 2px 0 0;"># \${Invoices.Invoice Number}</h1>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 17px; font-weight: 700; color: #0f172a; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 12px; color: #64748b; margin: 2px 0 0;">\${Organization.Email} • \${Organization.Phone}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin: 24px 0 32px; font-size: 12px;">
    <div>
      <span style="font-size: 11px; color: #94a3b8; text-transform: uppercase; font-weight: 600;">Billed To</span>
      <div style="font-weight: 600; font-size: 14px; color: #0f172a; margin-top: 4px;">\${Invoices.Contact Name}</div>
      <div style="color: #64748b;">\${Invoices.Billing Street}</div>
      <div style="color: #64748b;">\${Invoices.Billing City}, \${Invoices.Billing State}</div>
    </div>
    <div style="text-align: right;">
      <div style="margin-bottom: 4px;"><span style="color: #94a3b8;">Issued:</span> <strong>\${Invoices.Invoice Date}</strong></div>
      <div><span style="color: #94a3b8;">Due by:</span> <strong>\${Invoices.Due Date}</strong></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px;">
    <thead>
      <tr style="border-bottom: 2px solid #2563eb; color: #2563eb; font-weight: 600;">
        <th style="padding: 8px 4px; text-align: left;">Item</th>
        <th style="padding: 8px 4px; text-align: right;">Price</th>
        <th style="padding: 8px 4px; text-align: right;">Quantity</th>
        <th style="padding: 8px 4px; text-align: right;">Total</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 12px 4px; color: #0f172a; font-weight: 500;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 12px 4px; text-align: right; color: #64748b;">\${Invoiced Items.List Price}</td>
        <td style="padding: 12px 4px; text-align: right; color: #64748b;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 12px 4px; text-align: right; color: #0f172a; font-weight: 600;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: flex-end;">
    <div style="width: 220px; font-size: 12px;">
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span style="color: #64748b;">Subtotal:</span>
        <span style="font-weight: 600;">\${Invoices.Sub Total}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span style="color: #64748b;">Taxes:</span>
        <span style="font-weight: 600;">\${Invoices.Tax}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 10px 0 0; font-size: 15px; font-weight: 700; color: #2563eb; border-top: 1px solid #e2e8f0; margin-top: 6px;">
        <span>Amount Due:</span>
        <span>\${Invoices.Grand Total}</span>
      </div>
    </div>
  </div>
</div>`,
    css: `body { font-family: -apple-system, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'simple',
    name: 'Simple',
    module: 'invoices',
    category: 'Invoices',
    description: 'Traditional standard corporate invoice format with clear itemization and terms.',
    html: `<div style="font-family: Arial, sans-serif; color: #1e293b; padding: 24px; font-size: 12px;">
  <div style="display: flex; justify-content: space-between; margin-bottom: 24px;">
    <div>
      <h2 style="font-size: 20px; font-weight: bold; margin: 0; color: #0f172a;">\${Organization.Organization Name}</h2>
      <p style="margin: 4px 0 0; color: #64748b;">\${Organization.Street}, \${Organization.City}</p>
      <p style="margin: 2px 0 0; color: #64748b;">GSTIN: \${Organization.Tax ID}</p>
    </div>
    <div style="text-align: right;">
      <h1 style="font-size: 22px; font-weight: bold; margin: 0; color: #0f172a;">INVOICE</h1>
      <p style="margin: 4px 0 0; font-weight: bold;"># \${Invoices.Invoice Number}</p>
      <p style="margin: 2px 0 0; color: #64748b;">Date: \${Invoices.Invoice Date}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; margin-bottom: 24px;">
    <div>
      <strong style="color: #475569;">Billed To:</strong>
      <div style="font-weight: bold; font-size: 13px; margin-top: 2px;">\${Invoices.Contact Name}</div>
      <div>\${Invoices.Billing Street}, \${Invoices.Billing City}</div>
    </div>
    <div style="text-align: right;">
      <div>Due Date: <strong>\${Invoices.Due Date}</strong></div>
      <div>PO Ref: <strong>\${Invoices.Purchase Order}</strong></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
    <thead>
      <tr style="background: #f1f5f9; border-bottom: 1px solid #cbd5e1;">
        <th style="padding: 8px 10px; text-align: left;">Item</th>
        <th style="padding: 8px 10px; text-align: right;">Rate</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: flex-end;">
    <div style="width: 240px;">
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span>Sub Total:</span>
        <span>\${Invoices.Sub Total}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span>Tax Total:</span>
        <span>\${Invoices.Tax}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; font-weight: bold; border-top: 2px solid #0f172a; margin-top: 4px;">
        <span>Grand Total:</span>
        <span>\${Invoices.Grand Total}</span>
      </div>
    </div>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'swipe-clean-grid',
    name: 'Swipe Clean Grid (GST Ready)',
    module: 'invoices',
    category: 'Invoices',
    description: 'Official GST tax invoice format with instant UPI QR, CGST/SGST breakdown, and authorized signature.',
    badge: 'Recommended',
    html: `<div style="font-family: Arial, sans-serif; color: #1e293b; padding: 24px; font-size: 12px;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px;">
    <div>
      <h1 style="font-size: 22px; font-weight: bold; color: #2563eb; margin: 0;">TAX INVOICE</h1>
      <p style="margin: 4px 0 0; font-size: 11px; color: #64748b;">Original for Recipient</p>
      <p style="margin: 2px 0 0; font-weight: bold;"># \${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: bold; margin: 0; color: #0f172a;">\${Organization.Organization Name}</h2>
      <p style="margin: 2px 0 0; color: #64748b; font-size: 11px;">\${Organization.Street}, \${Organization.City} - \${Organization.Zip Code}</p>
      <p style="margin: 1px 0 0; font-size: 11px;">GSTIN: <strong>\${Organization.Tax ID}</strong></p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin-bottom: 20px;">
    <div style="width: 48%; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; background: #f8fafc;">
      <strong style="color: #2563eb; font-size: 11px; text-transform: uppercase;">Customer Details</strong>
      <div style="font-weight: bold; font-size: 13px; margin-top: 4px;">\${Invoices.Contact Name}</div>
      <div>\${Invoices.Billing Street}, \${Invoices.Billing City}</div>
      <div style="margin-top: 2px;">GSTIN: \${Invoices.GSTIN}</div>
    </div>
    <div style="width: 48%; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; background: #f8fafc;">
      <strong style="color: #2563eb; font-size: 11px; text-transform: uppercase;">Invoice Meta</strong>
      <div style="margin-top: 4px;">Date: <strong>\${Invoices.Invoice Date}</strong></div>
      <div>Due: <strong>\${Invoices.Due Date}</strong></div>
      <div>State / Place of Supply: <strong>\${Invoices.Place of Supply}</strong></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
    <thead>
      <tr style="background: #2563eb; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left;">Item Description</th>
        <th style="padding: 8px 10px; text-align: center;">HSN</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Rate (₹)</th>
        <th style="padding: 8px 10px; text-align: right;">GST</th>
        <th style="padding: 8px 10px; text-align: right;">Amount (₹)</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: center;">\${Invoiced Items.HSN Code}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Tax Rate}%</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: space-between; align-items: center;">
    <div style="border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 11px; background: #f8fafc;">
      <strong>Scan to Pay via UPI:</strong>
      <div style="margin-top: 4px; font-family: monospace; color: #2563eb;">upi://pay?pa=akmillets@icici&amp;am=\${Invoices.Grand Total}</div>
    </div>
    <div style="width: 250px;">
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span>Subtotal:</span>
        <span>\${Invoices.Sub Total}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span>CGST + SGST:</span>
        <span>\${Invoices.Tax}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 8px 0; font-size: 15px; font-weight: bold; color: #2563eb; border-top: 2px solid #2563eb;">
        <span>Grand Total:</span>
        <span>\${Invoices.Grand Total}</span>
      </div>
    </div>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'quotation-standard',
    name: 'Quotation & Estimate',
    module: 'quotations',
    category: 'Quotations',
    description: 'Formal estimate with validity duration, acceptance sign-off, and scope breakdown.',
    badge: 'Estimates',
    html: `<div style="font-family: Arial, sans-serif; color: #1e293b; padding: 24px; font-size: 12px;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #7c3aed; padding-bottom: 16px; margin-bottom: 20px;">
    <div>
      <h1 style="font-size: 24px; font-weight: bold; color: #7c3aed; margin: 0;">PRICE QUOTATION</h1>
      <p style="margin: 4px 0 0; font-weight: bold;"># \${Invoices.Invoice Number}</p>
      <p style="margin: 2px 0 0; color: #64748b;">Quote Date: \${Invoices.Invoice Date}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="margin: 2px 0 0; color: #64748b;">\${Organization.City}, \${Organization.State}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin-bottom: 20px; background: #fdf4ff; border: 1px solid #f0abfc; padding: 12px; border-radius: 6px;">
    <div>
      <strong style="color: #7c3aed;">PROPOSAL PREPARED FOR:</strong>
      <div style="font-weight: bold; font-size: 13px; margin-top: 2px;">\${Invoices.Contact Name}</div>
      <div>\${Invoices.Billing Street}, \${Invoices.Billing City}</div>
    </div>
    <div style="text-align: right;">
      <div>Validity: <strong>30 Days from Issue</strong></div>
      <div>Sales Representative: <strong>\${Organization.Contact Person}</strong></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
    <thead>
      <tr style="background: #7c3aed; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left;">Scope of Supply / Deliverables</th>
        <th style="padding: 8px 10px; text-align: right;">Unit Rate (₹)</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Amount (₹)</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #f3e8ff;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: space-between;">
    <div style="max-width: 350px; font-size: 11px; color: #64748b;">
      <p style="font-weight: bold; margin: 0; color: #7c3aed;">Acceptance &amp; Order Authorization:</p>
      <p style="margin: 4px 0 0;">Please sign and return to confirm order. Prices are exclusive of freight charges.</p>
      <div style="margin-top: 30px; border-top: 1px solid #cbd5e1; padding-top: 4px;">Client Authorized Signature &amp; Stamp</div>
    </div>
    <div style="width: 240px;">
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span>Estimated Total:</span>
        <span>\${Invoices.Sub Total}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0;">
        <span>GST Estimate:</span>
        <span>\${Invoices.Tax}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 8px 0; font-size: 15px; font-weight: bold; color: #7c3aed; border-top: 2px solid #7c3aed;">
        <span>Quote Value:</span>
        <span>\${Invoices.Grand Total}</span>
      </div>
    </div>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'modern-emerald',
    name: 'Modern Emerald',
    module: 'invoices',
    category: 'Invoices',
    description: 'Clean emerald green header with modern sans-serif typography and shaded totals.',
    html: `<div style="font-family: 'Inter', Arial, sans-serif; padding: 24px; color: #064e3b;">
  <div style="display: flex; justify-content: space-between; border-bottom: 3px solid #059669; padding-bottom: 16px;">
    <div>
      <h1 style="font-size: 26px; font-weight: 800; color: #065f46; margin: 0;">TAX INVOICE</h1>
      <p style="font-size: 13px; color: #047857; margin: 4px 0 0;"># \${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: bold; margin: 0; color: #064e3b;">\${Organization.Organization Name}</h2>
      <p style="font-size: 12px; color: #047857; margin: 2px 0 0;">\${Organization.Street}, \${Organization.City}</p>
    </div>
  </div>
  <table style="width: 100%; border-collapse: collapse; margin-top: 24px;">
    <thead>
      <tr style="background: #059669; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left;">Product / Description</th>
        <th style="padding: 8px 10px; text-align: right;">Unit Price</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Amount (₹)</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #d1fae5;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>
  <div style="display: flex; justify-content: flex-end; margin-top: 24px;">
    <div style="width: 260px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 16px;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 6px;"><span>Sub Total:</span><span>\${Invoices.Sub Total}</span></div>
      <div style="display: flex; justify-content: space-between; font-size: 15px; font-weight: bold; color: #065f46; border-top: 2px solid #059669; padding-top: 6px;"><span>Grand Total:</span><span>\${Invoices.Grand Total}</span></div>
    </div>
  </div>
</div>`,
    css: `body { font-family: 'Inter', sans-serif; }`,
  },
  {
    id: 'executive-navy',
    name: 'Executive Navy',
    module: 'invoices',
    category: 'Invoices',
    description: 'Corporate deep navy header with formal layout and structured columns.',
    html: `<div style="font-family: Arial, sans-serif; padding: 24px; color: #0f172a;">
  <div style="display: flex; justify-content: space-between; border-bottom: 3px solid #1e3a8a; padding-bottom: 16px;">
    <div>
      <h1 style="font-size: 26px; font-weight: 800; color: #1e3a8a; margin: 0;">INVOICE</h1>
      <p style="font-size: 13px; color: #475569; margin: 4px 0 0;"># \${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 12px; color: #475569;">\${Organization.Street}, \${Organization.City}</p>
    </div>
  </div>
  <table style="width: 100%; border-collapse: collapse; margin-top: 24px;">
    <thead>
      <tr style="background: #1e3a8a; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left;">Description</th>
        <th style="padding: 8px 10px; text-align: right;">Rate</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Total</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>
  <div style="display: flex; justify-content: flex-end; margin-top: 24px;">
    <div style="width: 260px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 6px;"><span>Total:</span><span>\${Invoices.Grand Total}</span></div>
    </div>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; }`,
  },
  {
    id: 'elegant-coral',
    name: 'Elegant Coral',
    module: 'invoices',
    category: 'Invoices',
    description: 'Warm coral red styling with modern border accents and prominent totals.',
    html: `<div style="font-family: Arial, sans-serif; padding: 24px; color: #881337;">
  <div style="display: flex; justify-content: space-between; border-bottom: 3px solid #e11d48; padding-bottom: 16px;">
    <div>
      <h1 style="font-size: 26px; font-weight: 800; color: #e11d48; margin: 0;">INVOICE</h1>
      <p style="font-size: 13px; color: #9f1239; margin: 4px 0 0;"># \${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 18px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
    </div>
  </div>
  <table style="width: 100%; border-collapse: collapse; margin-top: 24px;">
    <thead>
      <tr style="background: #e11d48; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left;">Item</th>
        <th style="padding: 8px 10px; text-align: right;">Price</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #ffe4e6;">
        <td style="padding: 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>
</div>`,
    css: `body { font-family: Arial, sans-serif; }`,
  },
  {
    id: 'classic-retail',
    name: 'Classic Retail',
    module: 'invoices',
    category: 'Receipts',
    description: 'Compact retail invoice format for quick receipts and counter sales.',
    html: `<div style="font-family: 'Courier New', monospace; padding: 16px; color: #000;">
  <div style="text-align: center;">
    <h2 style="margin: 0; font-size: 18px;">\${Organization.Organization Name}</h2>
    <p style="margin: 2px 0; font-size: 12px;">Retail Counter Bill</p>
  </div>
  <hr style="border: none; border-top: 1px dashed #000; margin: 12px 0;" />
  <div style="display: flex; justify-content: space-between; font-size: 12px;">
    <span>Bill #: \${Invoices.Invoice Number}</span>
    <span>Date: \${Invoices.Invoice Date}</span>
  </div>
  <hr style="border: none; border-top: 1px dashed #000; margin: 12px 0;" />
  <table style="width: 100%; font-size: 12px;">
    <thead>
      <tr><th style="text-align: left;">Item</th><th style="text-align: right;">Qty</th><th style="text-align: right;">Total</th></tr>
    </thead>
    <tbody>
      <tr><td>\${Invoiced Items.Product Name}</td><td style="text-align: right;">\${Invoiced Items.Quantity}</td><td style="text-align: right;">\${Invoiced Items.Amount}</td></tr>
    </tbody>
  </table>
  <hr style="border: none; border-top: 1px dashed #000; margin: 12px 0;" />
  <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 14px;">
    <span>TOTAL:</span>
    <span>\${Invoices.Grand Total}</span>
  </div>
</div>`,
    css: `body { font-family: 'Courier New', monospace; }`,
  },
  {
    id: 'delivery-challan-standard',
    name: 'Delivery Challan (GST Compliant)',
    module: 'delivery_challans',
    category: 'Inventory',
    description: 'Official material dispatch note with transporter name, vehicle number, E-way bill reference, and consignee sign-off.',
    badge: 'Logistics',
    html: `<div style="font-family: Arial, sans-serif; color: #0f172a; padding: 24px; font-size: 12px; line-height: 1.4;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 14px;">
    <div>
      <h1 style="font-size: 22px; font-weight: 800; color: #0f172a; margin: 0;">DELIVERY CHALLAN</h1>
      <p style="font-size: 11px; color: #475569; margin: 2px 0 0;">(Rule 55 of CGST Rules — Delivery of goods without invoice)</p>
      <p style="font-size: 13px; font-weight: bold; margin: 4px 0 0;">Challan #: \${Invoices.Invoice Number}</p>
      <p style="font-size: 11px; margin: 2px 0 0;">Date: \${Invoices.Invoice Date}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 16px; font-weight: 700; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 11px; color: #475569; margin: 2px 0 0;">\${Organization.Street}, \${Organization.City}</p>
      <p style="font-size: 11px; margin: 2px 0 0;"><strong>GSTIN:</strong> \${Organization.Tax ID}</p>
    </div>
  </div>

  <div style="display: flex; justify-content: space-between; margin: 16px 0; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px;">
    <div style="width: 48%;">
      <strong style="text-transform: uppercase; font-size: 10px; color: #64748b;">Consignee / Deliver To:</strong>
      <div style="font-weight: bold; font-size: 13px; margin-top: 2px;">\${Invoices.Contact Name}</div>
      <div>\${Invoices.Billing Street}, \${Invoices.Billing City}</div>
      <div>GSTIN: \${Invoices.GSTIN}</div>
    </div>
    <div style="width: 48%;">
      <strong style="text-transform: uppercase; font-size: 10px; color: #64748b;">Transport & Dispatch Details:</strong>
      <div>Mode of Transport: <strong>Road</strong></div>
      <div>Vehicle No: <strong>TN-09-CB-4491</strong></div>
      <div>E-Way Bill No: <strong>331094829104</strong></div>
      <div>Place of Dispatch: <strong>\${Organization.City}</strong></div>
    </div>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
    <thead>
      <tr style="background: #0f172a; color: #ffffff;">
        <th style="padding: 8px 10px; text-align: left; width: 6%;">#</th>
        <th style="padding: 8px 10px; text-align: left; width: 44%;">Description of Goods</th>
        <th style="padding: 8px 10px; text-align: left; width: 14%;">HSN Code</th>
        <th style="padding: 8px 10px; text-align: right; width: 12%;">Qty</th>
        <th style="padding: 8px 10px; text-align: right; width: 12%;">Units</th>
        <th style="padding: 8px 10px; text-align: right; width: 12%;">Taxable Val</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 8px 10px;">1</td>
        <td style="padding: 8px 10px; font-weight: 600;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 8px 10px;">19041090</td>
        <td style="padding: 8px 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 8px 10px; text-align: right;">Boxes</td>
        <td style="padding: 8px 10px; text-align: right;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="display: flex; justify-content: space-between; border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 30px;">
    <div style="text-align: center; width: 40%; font-size: 11px;">
      <div style="height: 40px;"></div>
      <div style="border-top: 1px dashed #94a3b8; padding-top: 4px;">Receiver's Signature &amp; Stamp</div>
    </div>
    <div style="text-align: center; width: 40%; font-size: 11px;">
      <div style="height: 40px;"></div>
      <div style="border-top: 1px dashed #94a3b8; padding-top: 4px;">For \${Organization.Organization Name}</div>
    </div>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'email-invoice-dispatch',
    name: 'Invoice Dispatch Notification (Email)',
    module: 'email_templates',
    category: 'Email',
    description: 'Polite client invoice email notification with download link token and account summary.',
    badge: 'Notification',
    html: `<div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; color: #1e293b;">
  <div style="border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="margin: 0; color: #0f172a; font-size: 20px;">\${Organization.Organization Name}</h2>
    <p style="margin: 4px 0 0; color: #64748b; font-size: 13px;">Official Billing &amp; Invoicing Dispatch</p>
  </div>

  <p style="font-size: 14px; margin: 0 0 16px;">Dear <strong>\${Invoices.Contact Name}</strong>,</p>
  <p style="font-size: 13px; line-height: 1.6; color: #334155;">
    Please find attached your invoice <strong>#\${Invoices.Invoice Number}</strong> dated <strong>\${Invoices.Invoice Date}</strong> for a total amount of <strong>\${Invoices.Grand Total}</strong>.
  </p>

  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0;">
    <table style="width: 100%; font-size: 13px;">
      <tr><td style="padding: 4px 0; color: #64748b;">Invoice Number:</td><td style="font-weight: bold; text-align: right;">\${Invoices.Invoice Number}</td></tr>
      <tr><td style="padding: 4px 0; color: #64748b;">Due Date:</td><td style="font-weight: bold; text-align: right;">\${Invoices.Due Date}</td></tr>
      <tr><td style="padding: 4px 0; color: #64748b;">Total Amount Due:</td><td style="font-weight: bold; font-size: 15px; color: #2563eb; text-align: right;">\${Invoices.Grand Total}</td></tr>
    </table>
  </div>

  <div style="text-align: center; margin: 24px 0;">
    <a href="https://billing.akmillets.com/invoice-download" style="background: #2563eb; color: #ffffff; padding: 10px 24px; text-decoration: none; border-radius: 6px; font-size: 13px; font-weight: bold; display: inline-block;">
      View &amp; Download Invoice PDF
    </a>
  </div>

  <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
    If you have any questions regarding this invoice, please reach us at \${Organization.Email} or \${Organization.Phone}.
  </p>
</div>`,
    css: `body { font-family: Arial, sans-serif; background: #ffffff; }`,
  },
  {
    id: 'sales-order-confirmation',
    name: 'Sales Order Confirmation',
    module: 'orders',
    category: 'Orders',
    description: 'Formal commercial order acknowledgement with delivery terms and item schedule.',
    badge: 'Commercial',
    html: `<div style="font-family: Arial, sans-serif; color: #0f172a; padding: 24px; font-size: 12px;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #0284c7; padding-bottom: 16px;">
    <div>
      <h1 style="font-size: 22px; font-weight: bold; color: #0284c7; margin: 0;">SALES ORDER CONFIRMATION</h1>
      <p style="font-size: 13px; font-weight: bold; margin: 4px 0 0;">Order #: \${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 16px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
      <p style="font-size: 11px; color: #64748b;">\${Organization.City}, \${Organization.State}</p>
    </div>
  </div>
  <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
    <thead>
      <tr style="background: #0284c7; color: #fff;">
        <th style="padding: 8px 10px; text-align: left;">Item Description</th>
        <th style="padding: 8px 10px; text-align: right;">Qty</th>
        <th style="padding: 8px 10px; text-align: right;">Rate</th>
        <th style="padding: 8px 10px; text-align: right;">Total</th>
      </tr>
    </thead>
    <tbody>
      <tr style="border-bottom: 1px solid #e0f2fe;">
        <td style="padding: 8px 10px;">\${Invoiced Items.Product Name}</td>
        <td style="padding: 8px 10px; text-align: right;">\${Invoiced Items.Quantity}</td>
        <td style="padding: 8px 10px; text-align: right;">\${Invoiced Items.List Price}</td>
        <td style="padding: 8px 10px; text-align: right; font-weight: bold;">\${Invoiced Items.Amount}</td>
      </tr>
    </tbody>
  </table>
</div>`,
    css: `body { font-family: Arial, sans-serif; }`,
  },
  {
    id: 'payment-receipt-voucher',
    name: 'Official Money Receipt',
    module: 'payments',
    category: 'Payments',
    description: 'Official acknowledgement receipt for customer payments received with transaction details.',
    badge: 'Accounts',
    html: `<div style="font-family: Arial, sans-serif; padding: 24px; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 8px;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #16a34a; padding-bottom: 14px;">
    <div>
      <h1 style="font-size: 20px; font-weight: 800; color: #16a34a; margin: 0;">PAYMENT RECEIPT</h1>
      <p style="font-size: 12px; margin: 4px 0 0;">Receipt #: REC-\${Invoices.Invoice Number}</p>
    </div>
    <div style="text-align: right;">
      <h2 style="font-size: 16px; font-weight: bold; margin: 0;">\${Organization.Organization Name}</h2>
    </div>
  </div>
  <div style="margin: 20px 0; font-size: 13px; line-height: 1.8;">
    Received with thanks from <strong>\${Invoices.Contact Name}</strong> the sum of <strong>\${Invoices.Grand Total}</strong> towards settlement of invoice #\${Invoices.Invoice Number}.
  </div>
  <div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px; border-radius: 6px; font-size: 12px; display: flex; justify-content: space-between;">
    <span>Payment Mode: <strong>UPI / Bank Transfer</strong></span>
    <span>Status: <strong style="color: #16a34a;">CLEARED &amp; CREDITED</strong></span>
  </div>
</div>`,
    css: `body { font-family: Arial, sans-serif; }`,
  },
];
