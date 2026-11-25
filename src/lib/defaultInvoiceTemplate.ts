/**
 * Default Invoice for orders
 * Clean grid invoice format with 3-column top header, itemized order rows,
 * total discount, round off, bank transfer details, and authorized signature.
 * No watermark.
 */

export const SWIPE_GRID_TEMPLATE_HTML = `<div class="swipe-invoice-sheet">
  <!-- Presets compatibility tokens: \${Invoices.Invoice Number} \${Organization.Organization Name} -->
  <!-- Top Header Title Bar -->
  <div class="header-top-bar">
    <div class="bar-left"></div>
    <div class="bar-center">INVOICE</div>
    <div class="bar-right">\${document.copy_title}</div>
  </div>

  <!-- 3-Column Header Grid -->
  <div class="header-grid">
    <!-- Col 1: Company Profile with Logo -->
    <div class="grid-col company-col">
      <div class="company-brand">
        <div class="company-logo-wrap">
          <img src="/ak-millet-snacks-logo.png" alt="AK MILLET SNACKS" class="company-logo-img" />
        </div>
        <div class="company-text">
          <div class="company-name">\${company.legal_name}</div>
          <div class="company-address">\${company.address_line1}</div>
          <div class="company-address">\${company.state_name}, \${company.postal_code}</div>
          <div class="company-contact">Mobile: \${company.contact_phone}</div>
          <div class="company-contact">Email: \${company.contact_email}</div>
        </div>
      </div>
    </div>

    <!-- Col 2: Customer Details -->
    <div class="grid-col customer-col">
      <div class="section-label">Customer Details:</div>
      <div class="customer-name">\${customers.customer_name}</div>
      <div class="bill-to-label">Bill To:</div>
      <div class="customer-address">\${customers.address}</div>
      <div class="customer-phone">Ph: \${customers.phone}</div>
    </div>

    <!-- Col 3: Invoice Meta -->
    <div class="grid-col invoice-meta-col">
      <div class="meta-row">
        <span class="meta-label">Invoice #:</span>
        <span class="meta-value bold">\${document.document_number}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Invoice Date:</span>
        <span class="meta-value">\${document.issue_date}</span>
      </div>
      <div class="meta-row">
        <span class="meta-label">Due Date:</span>
        <span class="meta-value">\${document.due_date}</span>
      </div>
    </div>
  </div>

  <!-- Items Table with Crisp Black Grid Lines -->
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
        <td class="td-num">\${lines.item_number}</td>
        <td class="td-item">\${lines.product_name}</td>
        <td class="td-hsn">\${lines.hsn_code}</td>
        <td class="td-rate">\${lines.unit_price}</td>
        <td class="td-disc">\${lines.discount}</td>
        <td class="td-qty">\${lines.quantity} \${lines.uom}</td>
        <td class="td-amt">\${lines.line_total}</td>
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
      <div class="summary-line bold">Total Items / Qty : \${document.total_items} / \${document.total_qty}</div>
      <div class="summary-line words-line">
        <span class="bold">Total amount (in words):</span> ₹ \${document.amount_in_words}.
      </div>
      <div class="bank-details-box">
        <div class="bank-title bold">Bank Details:</div>
        <div class="bank-content-flex" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 14px;">
          <div class="bank-subgrid" style="flex: 1; min-width: 0;">
            <div class="bank-entry"><span class="b-lbl">Bank:</span> <span class="b-val">\${company.bank_name}</span></div>
            <div class="bank-entry"><span class="b-lbl">Account Holder:</span> <span class="b-val">\${company.bank_account_holder}</span></div>
            <div class="bank-entry"><span class="b-lbl">Account #:</span> <span class="b-val">\${company.bank_account_no}</span></div>
            <div class="bank-entry"><span class="b-lbl">IFSC Code:</span> <span class="b-val">\${company.bank_ifsc}</span></div>
            <div class="bank-entry"><span class="b-lbl">Branch:</span> <span class="b-val">\${company.bank_branch}</span></div>
            <div class="bank-entry bank-upi-row"><span class="b-lbl">UPI ID:</span> <span class="b-val">\${company.bank_upi_id}</span></div>
            <div class="bank-entry bank-type-row"><span class="b-val" style="font-weight: 500;">\${company.bank_account_type}</span></div>
            <div class="bank-entry bank-gpay-row"><span class="b-lbl">Gpay :</span> <span class="b-val">\${company.bank_gpay}</span></div>
          </div>
          <div class="bank-qr-col" style="flex-shrink: 0; text-align: center; margin-left: auto;">
            <img src="\${company.payment_qr_url}" alt="Scan to Pay" class="payment-qr-img" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: block;" onerror="this.onerror=null;this.src='/sample-payment-qr.png';" />
          </div>
        </div>
      </div>
    </div>

    <!-- Right: Round Off, Total, Total Discount, Amount Payable -->
    <div class="right-pane">
      <div class="calc-row">
        <span class="calc-label bold">Round Off</span>
        <span class="calc-value">\${document.round_off}</span>
      </div>
      <div class="grand-total-row">
        <span class="total-label bold">Total</span>
        <span class="total-value bold">₹\${document.grand_total}</span>
      </div>
      <div class="calc-row discount-row">
        <span class="calc-label bold">Total Discount</span>
        <span class="calc-value bold">₹\${document.total_discount}</span>
      </div>
      <div class="calc-row payable-row">
        <span class="calc-label bold">Amount Payable</span>
        <span class="calc-value bold">₹\${document.amount_payable}</span>
      </div>
    </div>
  </div>

  <!-- Bottom Row: Signatory on right -->
  <div class="footer-sign-row">
    <div class="footer-left-notes"></div>
    <div class="footer-sign-box">
      <div class="sign-for-company">For \${company.legal_name}</div>
      <div class="signature-img-wrap">
        <svg class="sign-path-svg" viewBox="0 0 140 50">
          <path d="M 18 44 L 18 12 C 18 8, 25 24, 28 36 L 34 22 L 40 32 L 62 18 C 72 24, 85 16, 95 12" fill="none" stroke="#000000" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
    </div>
  </div>
</div>`;

export const SWIPE_GRID_TEMPLATE_CSS = `@import url('https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;500;600;700&family=Fira+Code:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&family=Lato:wght@400;700&family=Libre+Baskerville:wght@400;700&family=Merriweather:wght@400;700&family=Montserrat:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&family=Outfit:wght@500;600;700&family=Playfair+Display:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;700&family=Roboto:wght@400;500;700&display=swap');
body {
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
  background: transparent;
  overflow: hidden;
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
  box-sizing: border-box;
}
.grid-col { padding: 10px 12px; min-width: 0; box-sizing: border-box; word-break: break-word; overflow-wrap: break-word; overflow: hidden; }
.company-col { width: 36%; border-right: 1px solid #000000; min-width: 0; box-sizing: border-box; overflow: hidden; }
.company-brand { display: flex; align-items: flex-start; gap: 10px; width: 100%; min-width: 0; box-sizing: border-box; overflow: hidden; }
.company-logo-wrap { width: 54px; height: 54px; flex-shrink: 0; box-sizing: border-box; overflow: hidden; }
.company-logo-img { width: 100%; height: 100%; object-fit: contain; }
.emblem-svg { width: 100%; height: 100%; }
.company-text { flex: 1 1 0%; min-width: 0; max-width: calc(100% - 64px); box-sizing: border-box; word-break: break-word; overflow-wrap: break-word; overflow: hidden; }
.company-name { font-size: 13px; font-weight: 800; color: #000000; text-transform: uppercase; margin-bottom: 2px; word-break: break-word; overflow-wrap: break-word; }
.company-address, .company-contact { font-size: 10px; color: #334155; line-height: 1.3; word-break: break-word; overflow-wrap: break-word; }
.customer-col { width: 37%; border-right: 1px solid #000000; min-width: 0; box-sizing: border-box; word-break: break-word; overflow-wrap: break-word; overflow: hidden; }
.section-label { font-size: 10.5px; font-weight: 700; color: #0f172a; margin-bottom: 2px; }
.customer-name { font-size: 12px; font-weight: 800; color: #000000; margin-bottom: 3px; word-break: break-word; overflow-wrap: break-word; }
.bill-to-label { font-size: 10px; color: #475569; margin-bottom: 2px; }
.customer-address { font-size: 10px; color: #334155; line-height: 1.35; white-space: pre-line; word-break: break-word; overflow-wrap: break-word; }
.customer-phone { font-size: 10px; color: #334155; margin-top: 3px; word-break: break-word; overflow-wrap: break-word; }
.invoice-meta-col { width: 27%; display: flex; flex-direction: column; justify-content: flex-start; gap: 4px; min-width: 0; box-sizing: border-box; word-break: break-word; overflow-wrap: break-word; }
.meta-row { display: flex; justify-content: space-between; align-items: center; font-size: 11px; min-width: 0; word-break: break-word; overflow-wrap: break-word; }
.meta-label { color: #475569; font-weight: 500; }
.meta-value { color: #0f172a; }
.meta-value.bold { font-weight: 800; color: #000000; }
.items-grid-table { width: 100%; border-collapse: collapse; position: relative; z-index: 2; table-layout: fixed; border: 1px solid #000000; }
.items-grid-table th {
  border-bottom: 1.5px solid #000000;
  border-right: 1px solid #000000;
  padding: 6px 8px;
  font-size: 10.5px;
  font-weight: 700;
  color: #000000;
  background: transparent;
  white-space: nowrap;
}
.items-grid-table th:last-child { border-right: none; }
.th-num { width: 5%; text-align: center; }
.th-item { width: 35%; text-align: left; }
.th-hsn { width: 14%; text-align: center; }
.th-rate { width: 14%; text-align: right; }
.th-disc { width: 10%; text-align: center; }
.th-qty { width: 10%; text-align: center; }
.th-amt { width: 12%; text-align: right; }
.items-grid-table td { border-right: 1px solid #000000; padding: 6px 8px; font-size: 11px; color: #0f172a; word-break: break-word; overflow-wrap: break-word; overflow: visible; }
.items-grid-table td:last-child { border-right: none; }
.item-row td { border-bottom: 1px solid #cbd5e1; }
.td-num { text-align: center; color: #475569; }
.td-item { text-align: left; font-weight: inherit; color: #000000; word-break: break-word; overflow-wrap: break-word; }
.td-hsn { text-align: center; }
.td-rate { text-align: right; }
.td-disc { text-align: center; }
.td-qty { text-align: center; }
.td-amt { text-align: right; font-weight: 600; }
.spacer-fill-row td { height: 180px; border-bottom: none !important; }
.totals-bank-grid { display: flex; margin-top: 16px; border-top: 1px solid #000000; border-bottom: 1px solid #000000; position: relative; z-index: 2; }
.left-pane { width: 62%; border-right: 1px solid #000000; padding: 8px 12px; }
.summary-line { font-size: 10.5px; margin-bottom: 4px; color: #0f172a; }
.summary-line.words-line { color: #334155; font-size: 10px; }
.bold { font-weight: 700; color: #000000; }
.bank-details-box { margin-top: 8px; margin-left: 10px; }
.bank-title { font-size: 10.5px; margin-bottom: 4px; }
.bank-subgrid { display: flex; flex-direction: column; gap: 2.5px; font-size: 10px; }
.bank-entry { display: flex; align-items: baseline; gap: 4px; }
.b-lbl { font-weight: 600; color: #1e293b; min-width: 95px; }
.b-val { color: #334155; }
.right-pane { width: 38%; display: flex; flex-direction: column; }
.calc-row { display: flex; justify-content: space-between; align-items: center; padding: 6px 24px 6px 14px; border-bottom: 1px solid #000000; font-size: 11px; }
.calc-row:last-child { border-bottom: none; }
.calc-label { font-size: 11px; }
.calc-value { font-size: 11px; font-weight: 600; color: #000000; }
.grand-total-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 24px 7px 14px; border-bottom: 1px solid #000000; background: transparent; }
.total-label { font-size: 14px; font-weight: 800; color: #000000; text-transform: uppercase; }
.total-value { font-size: 17px; font-weight: 800; color: #000000; }
.discount-row .calc-value { color: #000000; }
.payable-row .calc-value { color: #000000; }
.footer-sign-row { display: flex; justify-content: space-between; min-height: 80px; position: relative; z-index: 2; }
.footer-left-notes { width: 62%; padding: 8px 12px; }
.footer-sign-box { width: 38%; border-left: 1px solid #000000; padding: 8px 14px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; }
.sign-for-company { font-size: 10px; color: #000000; text-align: right; width: 100%; font-weight: 600; }
.signature-img-wrap { height: 48px; display: flex; align-items: center; justify-content: flex-end; width: 100%; }
.sign-path-svg { width: 110px; height: 42px; }
`;

export const SWIPE_GRID_SAMPLE_DATA = {
  company: {
    legal_name: 'AK MILLET SNACKS',
    display_name: 'AK MILLET SNACKS',
    address_line1: 'No:2, Mailai Ramamurthy Street , Vembuli Nagar,- Sembakkam, Chengalpattu',
    city: 'Chengalpattu',
    state_name: 'TAMIL NADU',
    postal_code: '600073',
    contact_phone: '+91 9841788855',
    contact_email: 'akmilletsnacks@gmail.com',
    bank_name: 'Central Bank of India',
    bank_account_holder: 'AK MILLET SNACKS',
    bank_account_no: '4174825560',
    bank_ifsc: 'CBIN0283692',
    bank_branch: 'TAMBARAM ,SELIAYUR',
    bank_upi_id: '202611prtvvsy4lwa9npstqrsbrp@cbin',
    bank_account_type: 'Current Account',
    bank_gpay: '9025978855',
    payment_qr_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAA=',
  },
  customers: {
    customer_name: 'Backiya Green lakes',
    address: 'Green lakes, Urapakkam\nChengalpattu, TAMIL NADU, 603202',
    phone: '8220887629',
  },
  document: {
    document_number: 'Invoice-1',
    issue_date: '27 Oct 2026',
    due_date: '27 Oct 2026',
    round_off: '-0.25',
    grand_total: '888.00',
    total_discount: '46.75',
    amount_payable: '888.00',
    total_items: '7',
    total_qty: '7',
    amount_in_words: 'Eight Hundred And Eighty-Eight Rupees Only',
    copy_title: 'ORIGINAL FOR RECIPIENT',
  },
  lines: [
    {
      item_number: 1,
      product_name: 'Assorted sweets 250g',
      hsn_code: '',
      unit_price: '225.00',
      discount: '5%',
      quantity: '1',
      uom: 'BOX',
      line_total: '213.75',
    },
    {
      item_number: 2,
      product_name: 'Thinai Adhirasam 250g',
      hsn_code: '',
      unit_price: '165.00',
      discount: '5%',
      quantity: '1',
      uom: 'BOX',
      line_total: '156.75',
    },
    {
      item_number: 3,
      product_name: 'Kuthiraivali Thenkuzhal 150',
      hsn_code: '',
      unit_price: '90.00',
      discount: '5%',
      quantity: '1',
      uom: 'PAC',
      line_total: '85.50',
    },
    {
      item_number: 4,
      product_name: 'Mongdal Karabhoondhi 150g',
      hsn_code: '',
      unit_price: '90.00',
      discount: '5%',
      quantity: '1',
      uom: 'PAC',
      line_total: '85.50',
    },
    {
      item_number: 5,
      product_name: 'Pottukadai Laddu box',
      hsn_code: '',
      unit_price: '125.00',
      discount: '5%',
      quantity: '1',
      uom: 'BOX',
      line_total: '118.75',
    },
    {
      item_number: 6,
      product_name: 'Pasiparuppu Laddu Box',
      hsn_code: '',
      unit_price: '125.00',
      discount: '5%',
      quantity: '1',
      uom: 'BOX',
      line_total: '118.75',
    },
    {
      item_number: 7,
      product_name: 'Ulundhu Laddu Box',
      hsn_code: '',
      unit_price: '115.00',
      discount: '5%',
      quantity: '1',
      uom: 'BOX',
      line_total: '109.25',
    },
  ],
};
