-- Phase 6: Document Templates, PDF Generation Engine, File Snapshots and Digital Signatures

-- 1. Register Template and Document Permissions
INSERT INTO permissions (permission_key, module, description) VALUES
  ('templates:view', 'templates', 'View document templates and merge field schemas'),
  ('templates:manage', 'templates', 'Create, update, version and archive document templates'),
  ('documents:view', 'documents', 'View generated documents, audit copies and signoffs'),
  ('documents:generate', 'documents', 'Render, generate and issue PDF and thermal documents'),
  ('documents:sign', 'documents', 'Apply signature assets and record verified signoffs')
ON CONFLICT (permission_key) DO NOTHING;

-- Grant permissions to Owner role
INSERT INTO role_permissions (role_id, permission_key)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'templates:view'),
  ('00000000-0000-0000-0000-000000000001', 'templates:manage'),
  ('00000000-0000-0000-0000-000000000001', 'documents:view'),
  ('00000000-0000-0000-0000-000000000001', 'documents:generate'),
  ('00000000-0000-0000-0000-000000000001', 'documents:sign')
ON CONFLICT DO NOTHING;

-- Grant permissions to Administrator role
INSERT INTO role_permissions (role_id, permission_key)
VALUES
  ('00000000-0000-0000-0000-000000000002', 'templates:view'),
  ('00000000-0000-0000-0000-000000000002', 'templates:manage'),
  ('00000000-0000-0000-0000-000000000002', 'documents:view'),
  ('00000000-0000-0000-0000-000000000002', 'documents:generate'),
  ('00000000-0000-0000-0000-000000000002', 'documents:sign')
ON CONFLICT DO NOTHING;

-- Grant permissions to Billing role
INSERT INTO role_permissions (role_id, permission_key)
VALUES
  ('00000000-0000-0000-0000-000000000003', 'templates:view'),
  ('00000000-0000-0000-0000-000000000003', 'documents:view'),
  ('00000000-0000-0000-0000-000000000003', 'documents:generate'),
  ('00000000-0000-0000-0000-000000000003', 'documents:sign')
ON CONFLICT DO NOTHING;

-- 2. Document Templates Table
CREATE TABLE IF NOT EXISTS document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  module_api_name VARCHAR(100) NOT NULL,
  document_purpose VARCHAR(50) NOT NULL DEFAULT 'INVOICE', -- INVOICE, QUOTATION, RECEIPT, CERTIFICATE, CUSTOM
  output_format VARCHAR(50) NOT NULL DEFAULT 'PDF', -- PDF, HTML, THERMAL_58MM, THERMAL_80MM
  page_size VARCHAR(50) NOT NULL DEFAULT 'A4', -- A4, A5, LETTER, THERMAL_58MM, THERMAL_80MM
  orientation VARCHAR(20) NOT NULL DEFAULT 'PORTRAIT', -- PORTRAIT, LANDSCAPE
  locale VARCHAR(20) NOT NULL DEFAULT 'en-IN',
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  version INT NOT NULL DEFAULT 1,
  content_html TEXT NOT NULL,
  content_css TEXT DEFAULT '',
  header_html TEXT DEFAULT '',
  footer_html TEXT DEFAULT '',
  sample_data JSONB DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMPTZ DEFAULT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_templates_company_name
  ON document_templates(company_id, name)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_doc_templates_module
  ON document_templates(company_id, module_api_name);

-- 3. Document Template Versions (Immutable snapshots for reproduction)
CREATE TABLE IF NOT EXISTS document_template_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  content_html TEXT NOT NULL,
  content_css TEXT DEFAULT '',
  header_html TEXT DEFAULT '',
  footer_html TEXT DEFAULT '',
  allowed_tokens JSONB DEFAULT '[]'::jsonb,
  change_summary TEXT DEFAULT '',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (template_id, version_number)
);

-- 4. Signature Assets (Distinguishing visual signature images from legal e-signs)
CREATE TABLE IF NOT EXISTS signature_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(120) NOT NULL,
  signer_name VARCHAR(150) NOT NULL,
  signer_designation VARCHAR(150) DEFAULT 'Authorized Representative',
  image_data TEXT NOT NULL, -- Data URL or SVG string
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_signature_assets_company
  ON signature_assets(company_id);

-- 5. Generated Documents (Persistent rendered artifacts)
CREATE TABLE IF NOT EXISTS generated_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_id UUID REFERENCES document_templates(id) ON DELETE SET NULL,
  template_version_id UUID REFERENCES document_template_versions(id) ON DELETE SET NULL,
  module_api_name VARCHAR(100) NOT NULL,
  record_id VARCHAR(150) DEFAULT NULL,
  document_number VARCHAR(100) NOT NULL,
  document_purpose VARCHAR(50) NOT NULL DEFAULT 'INVOICE',
  status VARCHAR(50) NOT NULL DEFAULT 'ISSUED', -- DRAFT, ISSUED, VOID, ARCHIVED
  page_size VARCHAR(50) NOT NULL DEFAULT 'A4',
  output_format VARCHAR(50) NOT NULL DEFAULT 'PDF',
  file_size_bytes BIGINT DEFAULT 0,
  checksum_sha256 VARCHAR(64) NOT NULL,
  content_snapshot_html TEXT NOT NULL,
  data_snapshot JSONB NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_generated_docs_company_mod
  ON generated_documents(company_id, module_api_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generated_docs_number
  ON generated_documents(company_id, document_number);

-- 6. Document Internal Sign-Offs (Evidence & Hash Verification)
CREATE TABLE IF NOT EXISTS document_signoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES generated_documents(id) ON DELETE CASCADE,
  signer_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  signer_name VARCHAR(150) NOT NULL,
  signature_asset_id UUID REFERENCES signature_assets(id) ON DELETE SET NULL,
  signoff_type VARCHAR(50) NOT NULL DEFAULT 'INTERNAL_APPROVAL', -- INTERNAL_APPROVAL, CLIENT_RECEIPT, AUDIT_SIGNOFF
  document_hash_at_sign VARCHAR(64) NOT NULL,
  consent_text TEXT NOT NULL DEFAULT 'I confirm that this document is accurate, reviewed, and approved.',
  ip_address VARCHAR(64) DEFAULT '127.0.0.1',
  user_agent TEXT DEFAULT 'Antigravity Platform Client',
  signed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_doc_signoffs_doc
  ON document_signoffs(document_id);

-- 7. Seed Demonstration Signature Asset for AK Millet Snacks
INSERT INTO signature_assets (
  id, company_id, user_id, title, signer_name, signer_designation, image_data, is_default
) VALUES (
  '90909090-9090-9090-9090-909090909001',
  '11111111-1111-1111-1111-111111111111',
  '33333333-3333-3333-3333-333333333333',
  'Managing Director Authorized Signatory',
  'Sundar Pichappa',
  'Managing Director',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="220" height="70"><path d="M 15 45 C 35 15, 60 55, 85 25 C 110 5, 130 50, 160 30 C 180 15, 205 35, 210 20" stroke="%231e3a8a" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="20" y="65" font-family="sans-serif" font-size="11" fill="%234b5563">Sundar Pichappa (Authorized)</text></svg>',
  true
) ON CONFLICT DO NOTHING;

-- 8. Seed Default Templates for AK Millets
-- A4 Tax Invoice
INSERT INTO document_templates (
  id, company_id, name, module_api_name, document_purpose, output_format, page_size, is_default, version,
  content_html, content_css, sample_data, created_by
) VALUES (
  'a1111111-1111-1111-1111-111111111111',
  '11111111-1111-1111-1111-111111111111',
  'AKM Standard GST Tax Invoice (A4)',
  'invoices',
  'INVOICE',
  'PDF',
  'A4',
  true,
  1,
  '<div class="invoice-box">
  <div class="header">
    <div class="company-info">
      <h2>${company.legal_name}</h2>
      <p>${company.address_line1}, ${company.city}, ${company.state_name} - ${company.postal_code}</p>
      <p><strong>GSTIN:</strong> ${company.gstin} | <strong>Phone:</strong> ${company.contact_phone}</p>
    </div>
    <div class="doc-meta">
      <h1 class="title">TAX INVOICE</h1>
      <p><strong>Invoice #:</strong> ${document.document_number}</p>
      <p><strong>Date:</strong> ${document.issue_date}</p>
      <p><strong>Place of Supply:</strong> ${document.place_of_supply}</p>
    </div>
  </div>

  <div class="parties">
    <div class="bill-to">
      <h4>Billed To:</h4>
      <p class="name"><strong>${customers.customer_name}</strong></p>
      <p>${customers.address}</p>
      <p><strong>GSTIN:</strong> ${customers.gstin}</p>
      <p><strong>State:</strong> ${customers.state_name}</p>
    </div>
  </div>

  <table class="items-table">
    <thead>
      <tr>
        <th style="width: 5%;">#</th>
        <th style="width: 35%;">Item Description</th>
        <th style="width: 12%;">HSN</th>
        <th style="width: 10%;">Qty</th>
        <th style="width: 12%;">Rate (₹)</th>
        <th style="width: 12%;">GST (%)</th>
        <th style="width: 14%; text-align: right;">Amount (₹)</th>
      </tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr>
        <td>${lines.item_number}</td>
        <td><strong>${lines.product_name}</strong><br/><small>${lines.description}</small></td>
        <td>${lines.hsn_code}</td>
        <td>${lines.quantity} ${lines.uom}</td>
        <td>₹${lines.unit_price}</td>
        <td>${lines.tax_rate}%</td>
        <td style="text-align: right;">₹${lines.line_total}</td>
      </tr>
      {{/lines}}
    </tbody>
  </table>

  <div class="summary-section">
    <div class="bank-details">
      <h4>Bank Details for NEFT/RTGS:</h4>
      <p><strong>Bank:</strong> HDFC Bank Ltd</p>
      <p><strong>A/C No:</strong> 50200088991122</p>
      <p><strong>IFSC:</strong> HDFC0001234</p>
      <p><strong>Branch:</strong> Anna Nagar, Madurai</p>
    </div>
    <div class="totals-table">
      <div class="row"><span>Taxable Value:</span><span>₹${document.subtotal}</span></div>
      <div class="row"><span>CGST:</span><span>₹${document.cgst_total}</span></div>
      <div class="row"><span>SGST:</span><span>₹${document.sgst_total}</span></div>
      <div class="row grand-total"><span>Grand Total:</span><span>₹${document.grand_total}</span></div>
      <p class="words">Amount in words: <em>${document.amount_in_words}</em></p>
    </div>
  </div>

  <div class="footer-sign">
    <div class="declaration">
      <p><strong>Declaration:</strong> We declare that this invoice shows the actual price of goods described and that all particulars are true and correct.</p>
    </div>
    <div class="signature-box">
      <p>For <strong>${company.legal_name}</strong></p>
      <div class="sig-space">
        <img src="${signature.image_url}" alt="Signature" class="sig-img"/>
      </div>
      <p class="signatory-name">${signature.signer_name}</p>
      <p class="signatory-title">${signature.designation}</p>
    </div>
  </div>
</div>',
  'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; font-size: 13px; line-height: 1.4; margin: 0; padding: 20px; }
  .invoice-box { max-width: 800px; margin: auto; border: 1px solid #e2e8f0; padding: 24px; border-radius: 6px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
  .company-info h2 { margin: 0 0 6px; color: #0f172a; font-size: 20px; }
  .company-info p, .doc-meta p { margin: 2px 0; font-size: 12px; color: #475569; }
  .doc-meta { text-align: right; }
  .doc-meta h1.title { margin: 0 0 6px; color: #1e40af; font-size: 22px; letter-spacing: 1px; }
  .parties { display: flex; justify-content: space-between; margin-bottom: 20px; background: #f8fafc; padding: 12px; border-radius: 4px; }
  .parties h4 { margin: 0 0 6px; color: #334155; font-size: 12px; text-transform: uppercase; }
  .parties p { margin: 2px 0; font-size: 12px; }
  .items-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  .items-table th { background: #f1f5f9; color: #1e293b; padding: 8px 10px; font-size: 11px; text-transform: uppercase; text-align: left; border: 1px solid #cbd5e1; }
  .items-table td { padding: 8px 10px; border: 1px solid #e2e8f0; font-size: 12px; }
  .summary-section { display: flex; justify-content: space-between; margin-bottom: 24px; }
  .bank-details { width: 45%; font-size: 11px; background: #fafafa; padding: 10px; border: 1px solid #e2e8f0; border-radius: 4px; }
  .bank-details h4 { margin: 0 0 4px; }
  .bank-details p { margin: 2px 0; }
  .totals-table { width: 45%; }
  .totals-table .row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 12px; border-bottom: 1px dashed #e2e8f0; }
  .totals-table .grand-total { border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-size: 15px; font-weight: bold; color: #0f172a; margin-top: 6px; padding: 6px 0; }
  .totals-table .words { font-size: 11px; color: #64748b; margin-top: 6px; }
  .footer-sign { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #e2e8f0; padding-top: 16px; }
  .declaration { width: 55%; font-size: 11px; color: #64748b; }
  .signature-box { text-align: center; width: 35%; }
  .sig-space { height: 60px; display: flex; align-items: center; justify-content: center; }
  .sig-img { max-height: 55px; }
  .signatory-name { margin: 4px 0 0; font-weight: bold; font-size: 12px; }
  .signatory-title { margin: 0; font-size: 11px; color: #64748b; }',
  '{"document": {"document_number": "AKM-2026-0001", "issue_date": "2026-10-25", "place_of_supply": "33 - Tamil Nadu", "subtotal": "1200.00", "cgst_total": "30.00", "sgst_total": "30.00", "grand_total": "1260.00", "amount_in_words": "Rupees One Thousand Two Hundred Sixty Only"}, "customers": {"customer_name": "Aarav Stores Madurai", "gstin": "33AABCA1234F1Z8", "address": "12 East Veli Street, Madurai", "state_name": "Tamil Nadu"}, "lines": [{"item_number": 1, "product_name": "Barnyard Millet Flakes 500g", "description": "Vacuum packed whole grain flakes", "hsn_code": "19041090", "quantity": "10", "uom": "PKT", "unit_price": "80.00", "tax_rate": "5", "line_total": "800.00"}, {"item_number": 2, "product_name": "Foxtail Millet Cookies 200g", "description": "Organic jaggery baked snack", "hsn_code": "19053100", "quantity": "8", "uom": "PKT", "unit_price": "50.00", "tax_rate": "5", "line_total": "400.00"}]}'::jsonb,
  '33333333-3333-3333-3333-333333333333'
) ON CONFLICT DO NOTHING;

-- Seed version 1 for A4 Tax Invoice
INSERT INTO document_template_versions (
  template_id, company_id, version_number, content_html, content_css, change_summary, created_by
) VALUES (
  'a1111111-1111-1111-1111-111111111111',
  '11111111-1111-1111-1111-111111111111',
  1,
  (SELECT content_html FROM document_templates WHERE id = 'a1111111-1111-1111-1111-111111111111'),
  (SELECT content_css FROM document_templates WHERE id = 'a1111111-1111-1111-1111-111111111111'),
  'Initial production release of AKM GST Tax Invoice A4',
  '33333333-3333-3333-3333-333333333333'
) ON CONFLICT DO NOTHING;

-- Thermal 80mm Counter Receipt
INSERT INTO document_templates (
  id, company_id, name, module_api_name, document_purpose, output_format, page_size, is_default, version,
  content_html, content_css, sample_data, created_by
) VALUES (
  'a2222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'AKM Express Counter Receipt (Thermal 80mm)',
  'invoices',
  'RECEIPT',
  'THERMAL_80MM',
  'THERMAL_80MM',
  false,
  1,
  '<div class="receipt">
  <div class="center bold title">${company.legal_name}</div>
  <div class="center small">${company.address_line1}, ${company.city}</div>
  <div class="center small">GSTIN: ${company.gstin}</div>
  <div class="divider">================================</div>
  <div class="row"><span>Bill No: ${document.document_number}</span><span>${document.issue_date}</span></div>
  <div class="row"><span>Customer: ${customers.customer_name}</span></div>
  <div class="divider">--------------------------------</div>
  <table class="receipt-table">
    <thead>
      <tr><th class="left">Item</th><th class="right">Qty</th><th class="right">Amt</th></tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr>
        <td class="left">${lines.product_name}</td>
        <td class="right">${lines.quantity}</td>
        <td class="right">₹${lines.line_total}</td>
      </tr>
      {{/lines}}
    </tbody>
  </table>
  <div class="divider">--------------------------------</div>
  <div class="row bold"><span>SUBTOTAL:</span><span>₹${document.subtotal}</span></div>
  <div class="row"><span>GST Included:</span><span>₹${document.tax_total}</span></div>
  <div class="row bold big"><span>TOTAL PAID:</span><span>₹${document.grand_total}</span></div>
  <div class="divider">================================</div>
  <div class="center small">Thank you for healthy snacking!</div>
  <div class="center small">Visit us at ${company.website}</div>
</div>',
  'body { font-family: "Courier New", Courier, monospace; width: 280px; margin: 0; padding: 10px; font-size: 12px; color: #000; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .big { font-size: 14px; }
  .title { font-size: 15px; margin-bottom: 2px; }
  .small { font-size: 10px; }
  .divider { text-align: center; margin: 4px 0; overflow: hidden; white-space: nowrap; }
  .row { display: flex; justify-content: space-between; margin: 2px 0; }
  .receipt-table { width: 100%; border-collapse: collapse; margin: 4px 0; font-size: 11px; }
  .left { text-align: left; }
  .right { text-align: right; }',
  '{"document": {"document_number": "REC-0042", "issue_date": "2026-10-25 14:30", "subtotal": "350.00", "tax_total": "17.50", "grand_total": "350.00"}, "customers": {"customer_name": "Walk-in Retail Customer"}, "lines": [{"product_name": "Millet Mixture 200g", "quantity": "2", "line_total": "140.00"}, {"product_name": "Little Millet Murukku 250g", "quantity": "3", "line_total": "210.00"}]}'::jsonb,
  '33333333-3333-3333-3333-333333333333'
) ON CONFLICT DO NOTHING;

-- Seed version 1 for Thermal 80mm
INSERT INTO document_template_versions (
  template_id, company_id, version_number, content_html, content_css, change_summary, created_by
) VALUES (
  'a2222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  1,
  (SELECT content_html FROM document_templates WHERE id = 'a2222222-2222-2222-2222-222222222222'),
  (SELECT content_css FROM document_templates WHERE id = 'a2222222-2222-2222-2222-222222222222'),
  'Initial thermal 80mm roll format for Madurai counter billing',
  '33333333-3333-3333-3333-333333333333'
) ON CONFLICT DO NOTHING;
