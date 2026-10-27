-- Phase 11 / Feature: Default Swipe Clean Grid Invoice Template
-- Updates default invoice template to the high-density grid layout matching Swipe / AK Enterprises format

-- 1. Update the seeded default invoice template (a1111111-1111-1111-1111-111111111111) with the new layout
UPDATE document_templates
SET
  content_html = '<div class="swipe-invoice-sheet">
  <!-- Diagonal Watermark -->
  <div class="watermark-overlay">SWIPE</div>

  <!-- Top Header Title Bar -->
  <div class="header-top-bar">
    <div class="bar-left"></div>
    <div class="bar-center">INVOICE</div>
    <div class="bar-right">${document.copy_title}</div>
  </div>

  <!-- 3-Column Header Grid -->
  <div class="header-grid">
    <!-- Col 1: Company Profile with Logo -->
    <div class="grid-col company-col">
      <div class="company-brand">
        <div class="company-logo-wrap">
          <svg viewBox="0 0 100 100" class="emblem-svg">
            <circle cx="50" cy="50" r="46" fill="#f0fdf4" stroke="#16a34a" stroke-width="3" />
            <circle cx="50" cy="50" r="41" fill="none" stroke="#22c55e" stroke-width="1" stroke-dasharray="2 2" />
            <path d="M 30,32 Q 50,18 70,32" fill="none" stroke="#15803d" stroke-width="2" />
            <text x="50" y="46" font-family="-apple-system, sans-serif" font-size="18" font-weight="900" fill="#15803d" text-anchor="middle">AK</text>
            <text x="50" y="58" font-family="-apple-system, sans-serif" font-size="7" font-weight="700" fill="#166534" text-anchor="middle" letter-spacing="0.5">MILLET SNACKS</text>
            <path d="M 32,68 C 42,60 58,60 68,68 C 60,78 40,78 32,68 Z" fill="#eab308" stroke="#ca8a04" stroke-width="1.5" />
          </svg>
        </div>
        <div class="company-text">
          <div class="company-name">${company.legal_name}</div>
          <div class="company-address">${company.address_line1}</div>
          <div class="company-address">${company.state_name}, ${company.postal_code}</div>
          <div class="company-contact">Mobile: ${company.contact_phone}</div>
          <div class="company-contact">Email: ${company.contact_email}</div>
        </div>
      </div>
    </div>

    <!-- Col 2: Customer Details -->
    <div class="grid-col customer-col">
      <div class="section-label">Customer Details:</div>
      <div class="customer-name">${customers.customer_name}</div>
      <div class="bill-to-label">Bill To:</div>
      <div class="customer-address">${customers.address}</div>
      <div class="customer-phone">Ph: ${customers.phone}</div>
    </div>

    <!-- Col 3: Invoice Key-Value Grid -->
    <div class="grid-col invoice-meta-col">
      <div class="meta-row">
        <span class="meta-label">Invoice #:</span>
        <span class="meta-value bold">${document.document_number}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Invoice Date:</span>
        <span class="meta-value">${document.issue_date}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Due Date:</span>
        <span class="meta-value">${document.due_date}</span>
      </div>
    </div>
  </div>

  <!-- Items Table Grid -->
  <table class="items-grid-table">
    <thead>
      <tr>
        <th class="th-num">#</th>
        <th class="th-item">Item</th>
        <th class="th-hsn">HSN/SAC</th>
        <th class="th-rate">Rate / Item</th>
        <th class="th-disc">Disc (%)</th>
        <th class="th-qty">Qty</th>
        <th class="th-amt">Amount</th>
      </tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr class="item-row">
        <td class="td-num">${lines.item_number}</td>
        <td class="td-item">${lines.product_name}</td>
        <td class="td-hsn">${lines.hsn_code}</td>
        <td class="td-rate">${lines.unit_price}</td>
        <td class="td-disc">${lines.discount}</td>
        <td class="td-qty">${lines.quantity} ${lines.uom}</td>
        <td class="td-amt">${lines.line_total}</td>
      </tr>
      {{/lines}}
      <tr class="spacer-fill-row">
        <td class="td-num">&nbsp;</td>
        <td class="td-item">&nbsp;</td>
        <td class="td-hsn">&nbsp;</td>
        <td class="td-rate">&nbsp;</td>
        <td class="td-disc">&nbsp;</td>
        <td class="td-qty">&nbsp;</td>
        <td class="td-amt">&nbsp;</td>
      </tr>
    </tbody>
  </table>

  <!-- Totals & Bank Details Row -->
  <div class="totals-bank-grid">
    <!-- Left: Total Items, Amount in Words, Bank Details -->
    <div class="left-pane">
      <div class="summary-line bold">Total Items / Qty : ${document.total_items} / ${document.total_qty}</div>
      <div class="summary-line words-line">
        <span class="bold">Total amount (in words):</span> INR ${document.amount_in_words}.
      </div>
      <div class="bank-details-box">
        <div class="bank-title bold">Bank Details:</div>
        <div class="bank-subgrid">
          <div class="bank-entry"><span class="b-lbl">Bank:</span> <span class="b-val">${company.bank_name}</span></div>
          <div class="bank-entry"><span class="b-lbl">Account Holder:</span> <span class="b-val">${company.bank_account_holder}</span></div>
          <div class="bank-entry"><span class="b-lbl">Account #:</span> <span class="b-val">${company.bank_account_no}</span></div>
          <div class="bank-entry"><span class="b-lbl">IFSC Code:</span> <span class="b-val">${company.bank_ifsc}</span></div>
          <div class="bank-entry"><span class="b-lbl">Branch:</span> <span class="b-val">${company.bank_branch}</span></div>
          <div class="bank-entry"><span class="b-lbl">Gpay :</span> <span class="b-val">${company.bank_gpay}</span></div>
        </div>
      </div>
    </div>

    <!-- Right: Total Amount and Amount Paid Badge -->
    <div class="right-pane">
      <div class="grand-total-row">
        <span class="total-label bold">Total</span>
        <span class="total-value bold">₹${document.grand_total}</span>
      </div>
      <div class="paid-badge-container">
        <div class="paid-badge">
          <svg class="check-svg" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
          </svg>
          <span>Amount Paid</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Bottom Row: Signatory on right -->
  <div class="footer-sign-row">
    <div class="footer-left-notes"></div>
    <div class="footer-sign-box">
      <div class="sign-for-company">For ${company.legal_name}</div>
      <div class="signature-img-wrap">
        <svg class="sign-path-svg" viewBox="0 0 120 45">
          <path d="M 12 34 C 20 10, 35 42, 50 18 C 65 2, 75 38, 95 20 C 105 10, 115 22, 118 14" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
        </svg>
      </div>
      <div class="signatory-label">Authorized Signatory</div>
    </div>
  </div>
</div>',
  content_css = 'body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #0f172a;
  background-color: #ffffff;
  margin: 0;
  padding: 16px;
  font-size: 11px;
  line-height: 1.35;
}
*, *:before, *:after { box-sizing: border-box; }
.swipe-invoice-sheet {
  position: relative;
  max-width: 800px;
  margin: 0 auto;
  border: 1px solid #000000;
  background: #ffffff;
  overflow: hidden;
}
.watermark-overlay {
  position: absolute;
  top: 48%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-35deg);
  font-size: 140px;
  font-weight: 900;
  color: rgba(203, 213, 225, 0.28);
  letter-spacing: 6px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  pointer-events: none;
  user-select: none;
  z-index: 1;
}
.header-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #000000;
  padding: 6px 14px;
}
.header-top-bar .bar-left { width: 30%; }
.header-top-bar .bar-center {
  width: 40%;
  text-align: center;
  font-size: 14px;
  font-weight: 700;
  color: #2563eb;
  letter-spacing: 1.5px;
  text-transform: uppercase;
}
.header-top-bar .bar-right {
  width: 30%;
  text-align: right;
  font-size: 8.5px;
  font-weight: 700;
  color: #475569;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.header-grid {
  display: flex;
  border-bottom: 1px solid #000000;
  width: 100%;
}
.grid-col { padding: 10px 12px; }
.company-col { width: 40%; border-right: 1px solid #000000; }
.company-brand { display: flex; align-items: flex-start; gap: 10px; }
.company-logo-wrap { width: 52px; height: 52px; flex-shrink: 0; }
.emblem-svg { width: 100%; height: 100%; }
.company-name { font-size: 13px; font-weight: 800; color: #000000; text-transform: uppercase; margin-bottom: 2px; }
.company-address, .company-contact { font-size: 10px; color: #334155; line-height: 1.3; }
.customer-col { width: 33%; border-right: 1px solid #000000; }
.section-label { font-size: 10.5px; font-weight: 700; color: #0f172a; margin-bottom: 2px; }
.customer-name { font-size: 12px; font-weight: 800; color: #000000; margin-bottom: 3px; }
.bill-to-label { font-size: 10px; color: #475569; margin-bottom: 2px; }
.customer-address { font-size: 10px; color: #334155; line-height: 1.35; white-space: pre-line; }
.customer-phone { font-size: 10px; color: #334155; margin-top: 3px; }
.invoice-meta-col { width: 27%; display: flex; flex-direction: column; justify-content: flex-start; gap: 4px; }
.meta-row { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
.meta-label { color: #475569; font-weight: 500; }
.meta-value { color: #0f172a; }
.meta-value.bold { font-weight: 800; color: #000000; }
.items-grid-table { width: 100%; border-collapse: collapse; position: relative; z-index: 2; }
.items-grid-table th {
  border-bottom: 1px solid #000000;
  border-right: 1px solid #000000;
  padding: 6px 8px;
  font-size: 10.5px;
  font-weight: 700;
  color: #000000;
  background: #ffffff;
}
.items-grid-table th:last-child { border-right: none; }
.th-num { width: 5%; text-align: center; }
.th-item { width: 35%; text-align: left; }
.th-hsn { width: 14%; text-align: center; }
.th-rate { width: 14%; text-align: right; }
.th-disc { width: 10%; text-align: center; }
.th-qty { width: 10%; text-align: center; }
.th-amt { width: 12%; text-align: right; }
.items-grid-table td { border-right: 1px solid #000000; padding: 6px 8px; font-size: 11px; color: #0f172a; }
.items-grid-table td:last-child { border-right: none; }
.td-num { text-align: center; color: #475569; }
.td-item { text-align: left; font-weight: 600; color: #000000; }
.td-hsn { text-align: center; }
.td-rate { text-align: right; }
.td-disc { text-align: center; }
.td-qty { text-align: center; }
.td-amt { text-align: right; font-weight: 600; }
.spacer-fill-row td { height: 180px; }
.totals-bank-grid { display: flex; border-top: 1px solid #000000; border-bottom: 1px solid #000000; position: relative; z-index: 2; }
.left-pane { width: 60%; border-right: 1px solid #000000; padding: 8px 12px; }
.summary-line { font-size: 10.5px; margin-bottom: 4px; color: #0f172a; }
.summary-line.words-line { color: #334155; font-size: 10px; }
.bold { font-weight: 700; color: #000000; }
.bank-details-box { margin-top: 8px; }
.bank-title { font-size: 10.5px; margin-bottom: 4px; }
.bank-subgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 12px; font-size: 10px; }
.b-lbl { font-weight: 600; color: #1e293b; }
.b-val { color: #334155; }
.right-pane { width: 40%; display: flex; flex-direction: column; }
.grand-total-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; border-bottom: 1px solid #000000; }
.total-label { font-size: 13px; text-transform: uppercase; }
.total-value { font-size: 17px; font-weight: 800; }
.paid-badge-container { padding: 8px 14px; }
.paid-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: #ecfdf5;
  border: 1px solid #10b981;
  color: #059669;
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 4px;
}
.check-svg { width: 14px; height: 14px; }
.footer-sign-row { display: flex; justify-content: space-between; min-height: 80px; position: relative; z-index: 2; }
.footer-left-notes { width: 65%; padding: 8px 12px; }
.footer-sign-box { width: 35%; border-left: 1px solid #000000; padding: 8px 14px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; }
.sign-for-company { font-size: 10px; color: #334155; text-align: right; width: 100%; }
.signature-img-wrap { height: 40px; display: flex; align-items: center; justify-content: flex-end; width: 100%; }
.sign-path-svg { width: 85px; height: 35px; }
.signatory-label { font-size: 9px; color: #475569; text-align: center; width: 100%; margin-top: 2px; }',
  sample_data = '{"company":{"legal_name":"AK ENTERPRISES","display_name":"AK ENTERPRISES","address_line1":"No:2, Mailai Ramamurthy Street , Vembuli Nagar,- Sembakkam, Chengalpattu","city":"Chengalpattu","state_name":"TAMIL NADU","postal_code":"600073","contact_phone":"+91 9841788855","contact_email":"akmilletsnacks@gmail.com","bank_name":"Indian Bank","bank_account_holder":"Karunakaran Srinivasan","bank_account_no":"788368647","bank_ifsc":"IDIB000R053","bank_branch":"RAJAKILPAKKAM","bank_gpay":"9841788855"},"customers":{"customer_name":"Swayam Organic","address":"Bhavani Amman Koil St, MGR Nagar, Pallikaranai, Medavakkam\nChennai, TAMIL NADU, 600100","phone":"8973645044"},"document":{"document_number":"InvoiceNo-105","issue_date":"21 Oct 2026","due_date":"21 Oct 2026","grand_total":"744.00","total_items":"1","total_qty":"62","amount_in_words":"Seven Hundred And Forty-Four Rupees Only","copy_title":"ORIGINAL FOR RECIPIENT"},"lines":[{"item_number":1,"product_name":"kozhukattai White","hsn_code":"-","unit_price":"12.00","discount":"-","quantity":"62","uom":"PCS","line_total":"744.00"}]}'::jsonb,
  is_default = true,
  updated_at = CURRENT_TIMESTAMP
WHERE id = 'a1111111-1111-1111-1111-111111111111';

-- 2. Insert explicit template 'Swipe Clean Grid Invoice (Default)' for AK Millet Snacks
INSERT INTO document_templates (
  id, company_id, name, module_api_name, document_purpose, output_format, page_size, orientation, is_default, version,
  content_html, content_css, sample_data, created_by
) VALUES (
  'a3333333-3333-3333-3333-333333333333',
  '11111111-1111-1111-1111-111111111111',
  'Swipe Clean Grid Invoice (Default)',
  'invoices',
  'INVOICE',
  'PDF',
  'A4',
  'PORTRAIT',
  false,
  1,
  '<div class="swipe-invoice-sheet">
  <!-- Diagonal Watermark -->
  <div class="watermark-overlay">SWIPE</div>

  <!-- Top Header Title Bar -->
  <div class="header-top-bar">
    <div class="bar-left"></div>
    <div class="bar-center">INVOICE</div>
    <div class="bar-right">${document.copy_title}</div>
  </div>

  <!-- 3-Column Header Grid -->
  <div class="header-grid">
    <!-- Col 1: Company Profile with Logo -->
    <div class="grid-col company-col">
      <div class="company-brand">
        <div class="company-logo-wrap">
          <svg viewBox="0 0 100 100" class="emblem-svg">
            <circle cx="50" cy="50" r="46" fill="#f0fdf4" stroke="#16a34a" stroke-width="3" />
            <circle cx="50" cy="50" r="41" fill="none" stroke="#22c55e" stroke-width="1" stroke-dasharray="2 2" />
            <path d="M 30,32 Q 50,18 70,32" fill="none" stroke="#15803d" stroke-width="2" />
            <text x="50" y="46" font-family="-apple-system, sans-serif" font-size="18" font-weight="900" fill="#15803d" text-anchor="middle">AK</text>
            <text x="50" y="58" font-family="-apple-system, sans-serif" font-size="7" font-weight="700" fill="#166534" text-anchor="middle" letter-spacing="0.5">MILLET SNACKS</text>
            <path d="M 32,68 C 42,60 58,60 68,68 C 60,78 40,78 32,68 Z" fill="#eab308" stroke="#ca8a04" stroke-width="1.5" />
          </svg>
        </div>
        <div class="company-text">
          <div class="company-name">${company.legal_name}</div>
          <div class="company-address">${company.address_line1}</div>
          <div class="company-address">${company.state_name}, ${company.postal_code}</div>
          <div class="company-contact">Mobile: ${company.contact_phone}</div>
          <div class="company-contact">Email: ${company.contact_email}</div>
        </div>
      </div>
    </div>

    <!-- Col 2: Customer Details -->
    <div class="grid-col customer-col">
      <div class="section-label">Customer Details:</div>
      <div class="customer-name">${customers.customer_name}</div>
      <div class="bill-to-label">Bill To:</div>
      <div class="customer-address">${customers.address}</div>
      <div class="customer-phone">Ph: ${customers.phone}</div>
    </div>

    <!-- Col 3: Invoice Key-Value Grid -->
    <div class="grid-col invoice-meta-col">
      <div class="meta-row">
        <span class="meta-label">Invoice #:</span>
        <span class="meta-value bold">${document.document_number}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Invoice Date:</span>
        <span class="meta-value">${document.issue_date}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Due Date:</span>
        <span class="meta-value">${document.due_date}</span>
      </div>
    </div>
  </div>

  <!-- Items Table Grid -->
  <table class="items-grid-table">
    <thead>
      <tr>
        <th class="th-num">#</th>
        <th class="th-item">Item</th>
        <th class="th-hsn">HSN/SAC</th>
        <th class="th-rate">Rate / Item</th>
        <th class="th-disc">Disc (%)</th>
        <th class="th-qty">Qty</th>
        <th class="th-amt">Amount</th>
      </tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr class="item-row">
        <td class="td-num">${lines.item_number}</td>
        <td class="td-item">${lines.product_name}</td>
        <td class="td-hsn">${lines.hsn_code}</td>
        <td class="td-rate">${lines.unit_price}</td>
        <td class="td-disc">${lines.discount}</td>
        <td class="td-qty">${lines.quantity} ${lines.uom}</td>
        <td class="td-amt">${lines.line_total}</td>
      </tr>
      {{/lines}}
      <tr class="spacer-fill-row">
        <td class="td-num">&nbsp;</td>
        <td class="td-item">&nbsp;</td>
        <td class="td-hsn">&nbsp;</td>
        <td class="td-rate">&nbsp;</td>
        <td class="td-disc">&nbsp;</td>
        <td class="td-qty">&nbsp;</td>
        <td class="td-amt">&nbsp;</td>
      </tr>
    </tbody>
  </table>

  <!-- Totals & Bank Details Row -->
  <div class="totals-bank-grid">
    <!-- Left: Total Items, Amount in Words, Bank Details -->
    <div class="left-pane">
      <div class="summary-line bold">Total Items / Qty : ${document.total_items} / ${document.total_qty}</div>
      <div class="summary-line words-line">
        <span class="bold">Total amount (in words):</span> INR ${document.amount_in_words}.
      </div>
      <div class="bank-details-box">
        <div class="bank-title bold">Bank Details:</div>
        <div class="bank-subgrid">
          <div class="bank-entry"><span class="b-lbl">Bank:</span> <span class="b-val">${company.bank_name}</span></div>
          <div class="bank-entry"><span class="b-lbl">Account Holder:</span> <span class="b-val">${company.bank_account_holder}</span></div>
          <div class="bank-entry"><span class="b-lbl">Account #:</span> <span class="b-val">${company.bank_account_no}</span></div>
          <div class="bank-entry"><span class="b-lbl">IFSC Code:</span> <span class="b-val">${company.bank_ifsc}</span></div>
          <div class="bank-entry"><span class="b-lbl">Branch:</span> <span class="b-val">${company.bank_branch}</span></div>
          <div class="bank-entry"><span class="b-lbl">Gpay :</span> <span class="b-val">${company.bank_gpay}</span></div>
        </div>
      </div>
    </div>

    <!-- Right: Total Amount and Amount Paid Badge -->
    <div class="right-pane">
      <div class="grand-total-row">
        <span class="total-label bold">Total</span>
        <span class="total-value bold">₹${document.grand_total}</span>
      </div>
      <div class="paid-badge-container">
        <div class="paid-badge">
          <svg class="check-svg" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
          </svg>
          <span>Amount Paid</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Bottom Row: Signatory on right -->
  <div class="footer-sign-row">
    <div class="footer-left-notes"></div>
    <div class="footer-sign-box">
      <div class="sign-for-company">For ${company.legal_name}</div>
      <div class="signature-img-wrap">
        <svg class="sign-path-svg" viewBox="0 0 120 45">
          <path d="M 12 34 C 20 10, 35 42, 50 18 C 65 2, 75 38, 95 20 C 105 10, 115 22, 118 14" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
        </svg>
      </div>
      <div class="signatory-label">Authorized Signatory</div>
    </div>
  </div>
</div>',
  'body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #0f172a;
  background-color: #ffffff;
  margin: 0;
  padding: 16px;
  font-size: 11px;
  line-height: 1.35;
}
*, *:before, *:after { box-sizing: border-box; }
.swipe-invoice-sheet {
  position: relative;
  max-width: 800px;
  margin: 0 auto;
  border: 1px solid #000000;
  background: #ffffff;
  overflow: hidden;
}
.watermark-overlay {
  position: absolute;
  top: 48%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-35deg);
  font-size: 140px;
  font-weight: 900;
  color: rgba(203, 213, 225, 0.28);
  letter-spacing: 6px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  pointer-events: none;
  user-select: none;
  z-index: 1;
}
.header-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #000000;
  padding: 6px 14px;
}
.header-top-bar .bar-left { width: 30%; }
.header-top-bar .bar-center {
  width: 40%;
  text-align: center;
  font-size: 14px;
  font-weight: 700;
  color: #2563eb;
  letter-spacing: 1.5px;
  text-transform: uppercase;
}
.header-top-bar .bar-right {
  width: 30%;
  text-align: right;
  font-size: 8.5px;
  font-weight: 700;
  color: #475569;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.header-grid {
  display: flex;
  border-bottom: 1px solid #000000;
  width: 100%;
}
.grid-col { padding: 10px 12px; }
.company-col { width: 40%; border-right: 1px solid #000000; }
.company-brand { display: flex; align-items: flex-start; gap: 10px; }
.company-logo-wrap { width: 52px; height: 52px; flex-shrink: 0; }
.emblem-svg { width: 100%; height: 100%; }
.company-name { font-size: 13px; font-weight: 800; color: #000000; text-transform: uppercase; margin-bottom: 2px; }
.company-address, .company-contact { font-size: 10px; color: #334155; line-height: 1.3; }
.customer-col { width: 33%; border-right: 1px solid #000000; }
.section-label { font-size: 10.5px; font-weight: 700; color: #0f172a; margin-bottom: 2px; }
.customer-name { font-size: 12px; font-weight: 800; color: #000000; margin-bottom: 3px; }
.bill-to-label { font-size: 10px; color: #475569; margin-bottom: 2px; }
.customer-address { font-size: 10px; color: #334155; line-height: 1.35; white-space: pre-line; }
.customer-phone { font-size: 10px; color: #334155; margin-top: 3px; }
.invoice-meta-col { width: 27%; display: flex; flex-direction: column; justify-content: flex-start; gap: 4px; }
.meta-row { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
.meta-label { color: #475569; font-weight: 500; }
.meta-value { color: #0f172a; }
.meta-value.bold { font-weight: 800; color: #000000; }
.items-grid-table { width: 100%; border-collapse: collapse; position: relative; z-index: 2; }
.items-grid-table th {
  border-bottom: 1px solid #000000;
  border-right: 1px solid #000000;
  padding: 6px 8px;
  font-size: 10.5px;
  font-weight: 700;
  color: #000000;
  background: #ffffff;
}
.items-grid-table th:last-child { border-right: none; }
.th-num { width: 5%; text-align: center; }
.th-item { width: 35%; text-align: left; }
.th-hsn { width: 14%; text-align: center; }
.th-rate { width: 14%; text-align: right; }
.th-disc { width: 10%; text-align: center; }
.th-qty { width: 10%; text-align: center; }
.th-amt { width: 12%; text-align: right; }
.items-grid-table td { border-right: 1px solid #000000; padding: 6px 8px; font-size: 11px; color: #0f172a; }
.items-grid-table td:last-child { border-right: none; }
.td-num { text-align: center; color: #475569; }
.td-item { text-align: left; font-weight: 600; color: #000000; }
.td-hsn { text-align: center; }
.td-rate { text-align: right; }
.td-disc { text-align: center; }
.td-qty { text-align: center; }
.td-amt { text-align: right; font-weight: 600; }
.spacer-fill-row td { height: 180px; }
.totals-bank-grid { display: flex; border-top: 1px solid #000000; border-bottom: 1px solid #000000; position: relative; z-index: 2; }
.left-pane { width: 60%; border-right: 1px solid #000000; padding: 8px 12px; }
.summary-line { font-size: 10.5px; margin-bottom: 4px; color: #0f172a; }
.summary-line.words-line { color: #334155; font-size: 10px; }
.bold { font-weight: 700; color: #000000; }
.bank-details-box { margin-top: 8px; }
.bank-title { font-size: 10.5px; margin-bottom: 4px; }
.bank-subgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 12px; font-size: 10px; }
.b-lbl { font-weight: 600; color: #1e293b; }
.b-val { color: #334155; }
.right-pane { width: 40%; display: flex; flex-direction: column; }
.grand-total-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; border-bottom: 1px solid #000000; }
.total-label { font-size: 13px; text-transform: uppercase; }
.total-value { font-size: 17px; font-weight: 800; }
.paid-badge-container { padding: 8px 14px; }
.paid-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: #ecfdf5;
  border: 1px solid #10b981;
  color: #059669;
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 4px;
}
.check-svg { width: 14px; height: 14px; }
.footer-sign-row { display: flex; justify-content: space-between; min-height: 80px; position: relative; z-index: 2; }
.footer-left-notes { width: 65%; padding: 8px 12px; }
.footer-sign-box { width: 35%; border-left: 1px solid #000000; padding: 8px 14px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; }
.sign-for-company { font-size: 10px; color: #334155; text-align: right; width: 100%; }
.signature-img-wrap { height: 40px; display: flex; align-items: center; justify-content: flex-end; width: 100%; }
.sign-path-svg { width: 85px; height: 35px; }
.signatory-label { font-size: 9px; color: #475569; text-align: center; width: 100%; margin-top: 2px; }',
  '{"company":{"legal_name":"AK ENTERPRISES","display_name":"AK ENTERPRISES","address_line1":"No:2, Mailai Ramamurthy Street , Vembuli Nagar,- Sembakkam, Chengalpattu","city":"Chengalpattu","state_name":"TAMIL NADU","postal_code":"600073","contact_phone":"+91 9841788855","contact_email":"akmilletsnacks@gmail.com","bank_name":"Indian Bank","bank_account_holder":"Karunakaran Srinivasan","bank_account_no":"788368647","bank_ifsc":"IDIB000R053","bank_branch":"RAJAKILPAKKAM","bank_gpay":"9841788855"},"customers":{"customer_name":"Swayam Organic","address":"Bhavani Amman Koil St, MGR Nagar, Pallikaranai, Medavakkam\nChennai, TAMIL NADU, 600100","phone":"8973645044"},"document":{"document_number":"InvoiceNo-105","issue_date":"21 Oct 2026","due_date":"21 Oct 2026","grand_total":"744.00","total_items":"1","total_qty":"62","amount_in_words":"Seven Hundred And Forty-Four Rupees Only","copy_title":"ORIGINAL FOR RECIPIENT"},"lines":[{"item_number":1,"product_name":"kozhukattai White","hsn_code":"-","unit_price":"12.00","discount":"-","quantity":"62","uom":"PCS","line_total":"744.00"}]}'::jsonb,
  '33333333-3333-3333-3333-333333333333'
) ON CONFLICT (id) DO UPDATE SET
  content_html = EXCLUDED.content_html,
  content_css = EXCLUDED.content_css,
  sample_data = EXCLUDED.sample_data,
  updated_at = CURRENT_TIMESTAMP;

-- 3. Version 1 snapshot for explicit template
INSERT INTO document_template_versions (
  company_id, template_id, version_number, content_html, content_css, change_summary, created_by
) VALUES (
  '11111111-1111-1111-1111-111111111111',
  'a3333333-3333-3333-3333-333333333333',
  1,
  '<div class="swipe-invoice-sheet">
  <!-- Diagonal Watermark -->
  <div class="watermark-overlay">SWIPE</div>

  <!-- Top Header Title Bar -->
  <div class="header-top-bar">
    <div class="bar-left"></div>
    <div class="bar-center">INVOICE</div>
    <div class="bar-right">${document.copy_title}</div>
  </div>

  <!-- 3-Column Header Grid -->
  <div class="header-grid">
    <!-- Col 1: Company Profile with Logo -->
    <div class="grid-col company-col">
      <div class="company-brand">
        <div class="company-logo-wrap">
          <svg viewBox="0 0 100 100" class="emblem-svg">
            <circle cx="50" cy="50" r="46" fill="#f0fdf4" stroke="#16a34a" stroke-width="3" />
            <circle cx="50" cy="50" r="41" fill="none" stroke="#22c55e" stroke-width="1" stroke-dasharray="2 2" />
            <path d="M 30,32 Q 50,18 70,32" fill="none" stroke="#15803d" stroke-width="2" />
            <text x="50" y="46" font-family="-apple-system, sans-serif" font-size="18" font-weight="900" fill="#15803d" text-anchor="middle">AK</text>
            <text x="50" y="58" font-family="-apple-system, sans-serif" font-size="7" font-weight="700" fill="#166534" text-anchor="middle" letter-spacing="0.5">MILLET SNACKS</text>
            <path d="M 32,68 C 42,60 58,60 68,68 C 60,78 40,78 32,68 Z" fill="#eab308" stroke="#ca8a04" stroke-width="1.5" />
          </svg>
        </div>
        <div class="company-text">
          <div class="company-name">${company.legal_name}</div>
          <div class="company-address">${company.address_line1}</div>
          <div class="company-address">${company.state_name}, ${company.postal_code}</div>
          <div class="company-contact">Mobile: ${company.contact_phone}</div>
          <div class="company-contact">Email: ${company.contact_email}</div>
        </div>
      </div>
    </div>

    <!-- Col 2: Customer Details -->
    <div class="grid-col customer-col">
      <div class="section-label">Customer Details:</div>
      <div class="customer-name">${customers.customer_name}</div>
      <div class="bill-to-label">Bill To:</div>
      <div class="customer-address">${customers.address}</div>
      <div class="customer-phone">Ph: ${customers.phone}</div>
    </div>

    <!-- Col 3: Invoice Key-Value Grid -->
    <div class="grid-col invoice-meta-col">
      <div class="meta-row">
        <span class="meta-label">Invoice #:</span>
        <span class="meta-value bold">${document.document_number}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Invoice Date:</span>
        <span class="meta-value">${document.issue_date}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Due Date:</span>
        <span class="meta-value">${document.due_date}</span>
      </div>
    </div>
  </div>

  <!-- Items Table Grid -->
  <table class="items-grid-table">
    <thead>
      <tr>
        <th class="th-num">#</th>
        <th class="th-item">Item</th>
        <th class="th-hsn">HSN/SAC</th>
        <th class="th-rate">Rate / Item</th>
        <th class="th-disc">Disc (%)</th>
        <th class="th-qty">Qty</th>
        <th class="th-amt">Amount</th>
      </tr>
    </thead>
    <tbody>
      {{#lines}}
      <tr class="item-row">
        <td class="td-num">${lines.item_number}</td>
        <td class="td-item">${lines.product_name}</td>
        <td class="td-hsn">${lines.hsn_code}</td>
        <td class="td-rate">${lines.unit_price}</td>
        <td class="td-disc">${lines.discount}</td>
        <td class="td-qty">${lines.quantity} ${lines.uom}</td>
        <td class="td-amt">${lines.line_total}</td>
      </tr>
      {{/lines}}
      <tr class="spacer-fill-row">
        <td class="td-num">&nbsp;</td>
        <td class="td-item">&nbsp;</td>
        <td class="td-hsn">&nbsp;</td>
        <td class="td-rate">&nbsp;</td>
        <td class="td-disc">&nbsp;</td>
        <td class="td-qty">&nbsp;</td>
        <td class="td-amt">&nbsp;</td>
      </tr>
    </tbody>
  </table>

  <!-- Totals & Bank Details Row -->
  <div class="totals-bank-grid">
    <!-- Left: Total Items, Amount in Words, Bank Details -->
    <div class="left-pane">
      <div class="summary-line bold">Total Items / Qty : ${document.total_items} / ${document.total_qty}</div>
      <div class="summary-line words-line">
        <span class="bold">Total amount (in words):</span> INR ${document.amount_in_words}.
      </div>
      <div class="bank-details-box">
        <div class="bank-title bold">Bank Details:</div>
        <div class="bank-subgrid">
          <div class="bank-entry"><span class="b-lbl">Bank:</span> <span class="b-val">${company.bank_name}</span></div>
          <div class="bank-entry"><span class="b-lbl">Account Holder:</span> <span class="b-val">${company.bank_account_holder}</span></div>
          <div class="bank-entry"><span class="b-lbl">Account #:</span> <span class="b-val">${company.bank_account_no}</span></div>
          <div class="bank-entry"><span class="b-lbl">IFSC Code:</span> <span class="b-val">${company.bank_ifsc}</span></div>
          <div class="bank-entry"><span class="b-lbl">Branch:</span> <span class="b-val">${company.bank_branch}</span></div>
          <div class="bank-entry"><span class="b-lbl">Gpay :</span> <span class="b-val">${company.bank_gpay}</span></div>
        </div>
      </div>
    </div>

    <!-- Right: Total Amount and Amount Paid Badge -->
    <div class="right-pane">
      <div class="grand-total-row">
        <span class="total-label bold">Total</span>
        <span class="total-value bold">₹${document.grand_total}</span>
      </div>
      <div class="paid-badge-container">
        <div class="paid-badge">
          <svg class="check-svg" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
          </svg>
          <span>Amount Paid</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Bottom Row: Signatory on right -->
  <div class="footer-sign-row">
    <div class="footer-left-notes"></div>
    <div class="footer-sign-box">
      <div class="sign-for-company">For ${company.legal_name}</div>
      <div class="signature-img-wrap">
        <svg class="sign-path-svg" viewBox="0 0 120 45">
          <path d="M 12 34 C 20 10, 35 42, 50 18 C 65 2, 75 38, 95 20 C 105 10, 115 22, 118 14" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
        </svg>
      </div>
      <div class="signatory-label">Authorized Signatory</div>
    </div>
  </div>
</div>',
  'body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #0f172a;
  background-color: #ffffff;
  margin: 0;
  padding: 16px;
  font-size: 11px;
  line-height: 1.35;
}
*, *:before, *:after { box-sizing: border-box; }
.swipe-invoice-sheet {
  position: relative;
  max-width: 800px;
  margin: 0 auto;
  border: 1px solid #000000;
  background: #ffffff;
  overflow: hidden;
}
.watermark-overlay {
  position: absolute;
  top: 48%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-35deg);
  font-size: 140px;
  font-weight: 900;
  color: rgba(203, 213, 225, 0.28);
  letter-spacing: 6px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  pointer-events: none;
  user-select: none;
  z-index: 1;
}
.header-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #000000;
  padding: 6px 14px;
}
.header-top-bar .bar-left { width: 30%; }
.header-top-bar .bar-center {
  width: 40%;
  text-align: center;
  font-size: 14px;
  font-weight: 700;
  color: #2563eb;
  letter-spacing: 1.5px;
  text-transform: uppercase;
}
.header-top-bar .bar-right {
  width: 30%;
  text-align: right;
  font-size: 8.5px;
  font-weight: 700;
  color: #475569;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.header-grid {
  display: flex;
  border-bottom: 1px solid #000000;
  width: 100%;
}
.grid-col { padding: 10px 12px; }
.company-col { width: 40%; border-right: 1px solid #000000; }
.company-brand { display: flex; align-items: flex-start; gap: 10px; }
.company-logo-wrap { width: 52px; height: 52px; flex-shrink: 0; }
.emblem-svg { width: 100%; height: 100%; }
.company-name { font-size: 13px; font-weight: 800; color: #000000; text-transform: uppercase; margin-bottom: 2px; }
.company-address, .company-contact { font-size: 10px; color: #334155; line-height: 1.3; }
.customer-col { width: 33%; border-right: 1px solid #000000; }
.section-label { font-size: 10.5px; font-weight: 700; color: #0f172a; margin-bottom: 2px; }
.customer-name { font-size: 12px; font-weight: 800; color: #000000; margin-bottom: 3px; }
.bill-to-label { font-size: 10px; color: #475569; margin-bottom: 2px; }
.customer-address { font-size: 10px; color: #334155; line-height: 1.35; white-space: pre-line; }
.customer-phone { font-size: 10px; color: #334155; margin-top: 3px; }
.invoice-meta-col { width: 27%; display: flex; flex-direction: column; justify-content: flex-start; gap: 4px; }
.meta-row { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
.meta-label { color: #475569; font-weight: 500; }
.meta-value { color: #0f172a; }
.meta-value.bold { font-weight: 800; color: #000000; }
.items-grid-table { width: 100%; border-collapse: collapse; position: relative; z-index: 2; }
.items-grid-table th {
  border-bottom: 1px solid #000000;
  border-right: 1px solid #000000;
  padding: 6px 8px;
  font-size: 10.5px;
  font-weight: 700;
  color: #000000;
  background: #ffffff;
}
.items-grid-table th:last-child { border-right: none; }
.th-num { width: 5%; text-align: center; }
.th-item { width: 35%; text-align: left; }
.th-hsn { width: 14%; text-align: center; }
.th-rate { width: 14%; text-align: right; }
.th-disc { width: 10%; text-align: center; }
.th-qty { width: 10%; text-align: center; }
.th-amt { width: 12%; text-align: right; }
.items-grid-table td { border-right: 1px solid #000000; padding: 6px 8px; font-size: 11px; color: #0f172a; }
.items-grid-table td:last-child { border-right: none; }
.td-num { text-align: center; color: #475569; }
.td-item { text-align: left; font-weight: 600; color: #000000; }
.td-hsn { text-align: center; }
.td-rate { text-align: right; }
.td-disc { text-align: center; }
.td-qty { text-align: center; }
.td-amt { text-align: right; font-weight: 600; }
.spacer-fill-row td { height: 180px; }
.totals-bank-grid { display: flex; border-top: 1px solid #000000; border-bottom: 1px solid #000000; position: relative; z-index: 2; }
.left-pane { width: 60%; border-right: 1px solid #000000; padding: 8px 12px; }
.summary-line { font-size: 10.5px; margin-bottom: 4px; color: #0f172a; }
.summary-line.words-line { color: #334155; font-size: 10px; }
.bold { font-weight: 700; color: #000000; }
.bank-details-box { margin-top: 8px; }
.bank-title { font-size: 10.5px; margin-bottom: 4px; }
.bank-subgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 12px; font-size: 10px; }
.b-lbl { font-weight: 600; color: #1e293b; }
.b-val { color: #334155; }
.right-pane { width: 40%; display: flex; flex-direction: column; }
.grand-total-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; border-bottom: 1px solid #000000; }
.total-label { font-size: 13px; text-transform: uppercase; }
.total-value { font-size: 17px; font-weight: 800; }
.paid-badge-container { padding: 8px 14px; }
.paid-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: #ecfdf5;
  border: 1px solid #10b981;
  color: #059669;
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 4px;
}
.check-svg { width: 14px; height: 14px; }
.footer-sign-row { display: flex; justify-content: space-between; min-height: 80px; position: relative; z-index: 2; }
.footer-left-notes { width: 65%; padding: 8px 12px; }
.footer-sign-box { width: 35%; border-left: 1px solid #000000; padding: 8px 14px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; }
.sign-for-company { font-size: 10px; color: #334155; text-align: right; width: 100%; }
.signature-img-wrap { height: 40px; display: flex; align-items: center; justify-content: flex-end; width: 100%; }
.sign-path-svg { width: 85px; height: 35px; }
.signatory-label { font-size: 9px; color: #475569; text-align: center; width: 100%; margin-top: 2px; }',
  'Default Swipe Clean Grid Invoice Template with copy selectors, watermark, and bank details',
  '33333333-3333-3333-3333-333333333333'
) ON CONFLICT (template_id, version_number) DO NOTHING;
