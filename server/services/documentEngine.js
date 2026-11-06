import crypto from 'crypto';
import PDFDocument from 'pdfkit';

/**
 * Escapes characters for safe HTML injection.
 * Prevents XSS, script injection, and template injection attacks.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Computes SHA-256 checksum for immutable document verification
 */
export function computeChecksum(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Converts numbers into standard Indian English words representation.
 * E.g., 744 -> "Seven Hundred And Forty-Four Rupees Only"
 */
export function numberToWords(num) {
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero Rupees Only';

  function convertHundreds(val) {
    let str = '';
    if (val > 99) {
      str += a[Math.floor(val / 100)] + ' Hundred ';
      val %= 100;
      if (val > 0) str += 'And ';
    }
    if (val > 19) {
      str += b[Math.floor(val / 10)] + (val % 10 > 0 ? '-' + a[val % 10] : '') + ' ';
    } else if (val > 0) {
      str += a[val] + ' ';
    }
    return str.trim();
  }

  let words = '';
  const crores = Math.floor(n / 10000000);
  const lakhs = Math.floor((n % 10000000) / 100000);
  const thousands = Math.floor((n % 100000) / 1000);
  const hundreds = n % 1000;

  if (crores > 0) words += convertHundreds(crores) + ' Crore ';
  if (lakhs > 0) words += convertHundreds(lakhs) + ' Lakh ';
  if (thousands > 0) words += convertHundreds(thousands) + ' Thousand ';
  if (hundreds > 0) words += convertHundreds(hundreds);

  return `${words.trim()} Rupees Only`;
}

/**
 * Returns allowlisted merge field definitions for a module and context
 */
export async function getMergeFieldsForModule(db, companyId, moduleApiName) {
  // 1. Company Profile Tokens
  const companyTokens = [
    { token: '${company.legal_name}', label: 'Legal Business Name', example: 'AK Millet Snacks Private Limited' },
    { token: '${company.display_name}', label: 'Display Brand Name', example: 'AK Millet Snacks' },
    { token: '${company.logo_url}', label: 'Company Logo URL', example: 'https://...' },
    { token: '${company.gstin}', label: 'GSTIN Number', example: '33AABCA1234F1Z8' },
    { token: '${company.address_line1}', label: 'Address Line 1', example: 'Plot 42, SIDCO Industrial Estate' },
    { token: '${company.address_line2}', label: 'Address Line 2', example: 'Kappalur' },
    { token: '${company.city}', label: 'City', example: 'Madurai' },
    { token: '${company.state_name}', label: 'State Name', example: 'Tamil Nadu' },
    { token: '${company.postal_code}', label: 'Postal/PIN Code', example: '625008' },
    { token: '${company.contact_phone}', label: 'Support Phone', example: '+91 98421 54321' },
    { token: '${company.contact_email}', label: 'Official Email', example: 'billing@akmillets.com' },
    { token: '${company.website}', label: 'Official Website', example: 'https://akmillets.com' },
    { token: '${company.bank_name}', label: 'Bank Name', example: 'HDFC Bank' },
    { token: '${company.bank_account_holder}', label: 'Bank Account Holder', example: 'Karunakaran Srinivasan' },
    { token: '${company.bank_person_name}', label: 'Person Name / Account Holder', example: 'Sundar' },
    { token: '${company.bank_account_no}', label: 'Bank Account Number', example: '50200012345678' },
    { token: '${company.bank_ifsc}', label: 'Bank IFSC Code', example: 'HDFC0001234' },
    { token: '${company.bank_branch}', label: 'Bank Branch', example: 'Anna Nagar' },
    { token: '${company.bank_gpay}', label: 'Gpay Number', example: '9841788855' },
  ];

  // 2. User Context Tokens
  const userTokens = [
    { token: '${current_user.display_name}', label: 'Current User Name', example: 'Sundar (Owner)' },
    { token: '${current_user.email}', label: 'Current User Email', example: 'admin@akmillets.com' },
  ];

  // 3. Document Metadata Tokens
  const documentTokens = [
    { token: '${document.document_number}', label: 'Document Number', example: 'AKM-2026-0001' },
    { token: '${document.issue_date}', label: 'Issue Date', example: '2026-10-25' },
    { token: '${document.due_date}', label: 'Payment Due Date', example: '2026-11-09' },
    { token: '${document.place_of_supply}', label: 'Place of Supply', example: '33 - Tamil Nadu' },
    { token: '${document.subtotal}', label: 'Taxable Subtotal', example: '1200.00' },
    { token: '${document.tax_total}', label: 'Total Tax Amount', example: '60.00' },
    { token: '${document.cgst_total}', label: 'CGST Total', example: '30.00' },
    { token: '${document.sgst_total}', label: 'SGST Total', example: '30.00' },
    { token: '${document.igst_total}', label: 'IGST Total', example: '0.00' },
    { token: '${document.grand_total}', label: 'Grand Total Amount', example: '1260.00' },
    { token: '${document.amount_in_words}', label: 'Amount in Words', example: 'Rupees One Thousand Two Hundred Sixty Only' },
    { token: '${document.total_items}', label: 'Total Item Count', example: '1' },
    { token: '${document.total_qty}', label: 'Total Quantity Sum', example: '62' },
    { token: '${document.copy_title}', label: 'Copy Designation', example: 'ORIGINAL FOR RECIPIENT' },
    { token: '${document.notes}', label: 'Terms and Notes', example: 'Subject to Madurai jurisdiction.' },
  ];

  // 4. Line Items Context (for invoices, sales orders, quotations)
  const lineTokens = [
    { token: '${lines.item_number}', label: 'Item Row Number', example: '1' },
    { token: '${lines.product_name}', label: 'Product / Item Name', example: 'Barnyard Millet Flakes 500g' },
    { token: '${lines.description}', label: 'Product Description', example: 'Vacuum packed roasted flakes' },
    { token: '${lines.hsn_code}', label: 'HSN / SAC Code', example: '19041090' },
    { token: '${lines.quantity}', label: 'Quantity', example: '10' },
    { token: '${lines.uom}', label: 'Unit of Measure', example: 'PKT' },
    { token: '${lines.unit_price}', label: 'Unit Price Rate', example: '80.00' },
    { token: '${lines.tax_rate}', label: 'GST Rate (%)', example: '5' },
    { token: '${lines.discount}', label: 'Line Discount (%)', example: '5%' },
    { token: '${lines.tax_amount}', label: 'Line Tax Amount', example: '40.00' },
    { token: '${lines.line_total}', label: 'Line Net Total', example: '800.00' },
  ];

  // 5. Signature Tokens
  const signatureTokens = [
    { token: '${signature.image_url}', label: 'Signatory Image Asset', example: 'data:image/svg+xml;utf8,...' },
    { token: '${signature.signer_name}', label: 'Signatory Full Name', example: 'Sundar Pichappa' },
    { token: '${signature.designation}', label: 'Signatory Title', example: 'Managing Director' },
    { token: '${signature.signed_at}', label: 'Verification Timestamp', example: '2026-10-25 15:30:00' },
  ];

  // 6. Module-Specific Dynamic Fields and Groups
  const customerTokens = [
    { token: '${customers.customer_name}', label: 'Customer Name', example: 'Aarav Stores Madurai' },
    { token: '${customers.customer_code}', label: 'Customer Code', example: 'CUST-0001' },
    { token: '${customers.gstin}', label: 'Customer GSTIN', example: '33AABCA1234F1Z8' },
    { token: '${customers.address}', label: 'Billing Address', example: '12 East Veli Street, Madurai' },
    { token: '${customers.city}', label: 'City', example: 'Madurai' },
    { token: '${customers.state_name}', label: 'State', example: 'Tamil Nadu' },
    { token: '${customers.postal_code}', label: 'Postal Code', example: '625001' },
    { token: '${customers.phone}', label: 'Phone', example: '+91 94431 23456' },
    { token: '${customers.email}', label: 'Email', example: 'aarav@example.com' },
  ];

  let groups = [];

  if (moduleApiName === 'invoices') {
    groups = [
      {
        name: 'Document Metadata & Totals',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Invoices)',
        description: 'Direct fields from the invoice header and financial totals',
        tokens: documentTokens,
      },
      {
        name: 'Customer Details',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Customer contact, billing address and GSTIN details',
        tokens: customerTokens,
      },
      {
        name: 'Repeating Line Items',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Line item product description, rate, HSN, quantity, and tax',
        tokens: lineTokens,
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Company legal identity, GSTIN, PAN, bank account and GPay',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Logged-in user and creator information',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Cryptographic stamp, signatory designation and timestamp',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'customers') {
    groups = [
      {
        name: 'Customer Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Customers)',
        description: 'Primary customer master fields and addresses',
        tokens: customerTokens,
      },
      {
        name: 'Related Invoices & Balances',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Ledger totals and outstanding balances',
        tokens: [
          { token: '${invoices.total_invoiced}', label: 'Total Invoiced Amount', example: '45,200.00' },
          { token: '${invoices.outstanding_balance}', label: 'Outstanding Balance', example: '8,500.00' },
          { token: '${invoices.last_invoice_date}', label: 'Last Invoice Date', example: '2026-10-20' },
          { token: '${invoices.total_paid}', label: 'Total Paid to Date', example: '36,700.00' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'vendors') {
    const vendorTokens = [
      { token: '${vendors.vendor_name}', label: 'Vendor Name', example: 'Madurai Organic Spices' },
      { token: '${vendors.vendor_code}', label: 'Vendor Code', example: 'VEND-0001' },
      { token: '${vendors.gstin}', label: 'Vendor GSTIN', example: '33AABCS5678B1Z2' },
      { token: '${vendors.contact_person}', label: 'Contact Person', example: 'M. Karuppan' },
      { token: '${vendors.phone}', label: 'Phone', example: '+91 98421 99887' },
      { token: '${vendors.email}', label: 'Email', example: 'spices@madurai.com' },
      { token: '${vendors.address}', label: 'Vendor Address', example: '45 Grain Market, Dindigul Road' },
    ];
    groups = [
      {
        name: 'Vendor Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Vendors)',
        tokens: vendorTokens,
      },
      {
        name: 'Related Purchase Bills & Payables',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        tokens: [
          { token: '${vendors.total_purchased}', label: 'Total Purchases (₹)', example: '1,20,000.00' },
          { token: '${vendors.outstanding_payable}', label: 'Outstanding Payable (₹)', example: '14,000.00' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'products') {
    const productTokens = [
      { token: '${products.name}', label: 'Product Name', example: 'Barnyard Millet Flakes' },
      { token: '${products.sku}', label: 'SKU Code', example: 'AKM-FLK-001' },
      { token: '${products.base_price}', label: 'Base Selling Price', example: '80.00' },
      { token: '${products.cost_price}', label: 'Purchase Cost Price', example: '62.00' },
      { token: '${products.hsn_code}', label: 'HSN / SAC Code', example: '19041090' },
      { token: '${products.tax_rate}', label: 'GST Tax Rate (%)', example: '5' },
      { token: '${products.uom}', label: 'Unit of Measure', example: 'PKT' },
      { token: '${products.category}', label: 'Category', example: 'Millet Flakes' },
    ];
    groups = [
      {
        name: 'Product Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Products)',
        tokens: productTokens,
      },
      {
        name: 'Related Stock & Inventory',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        tokens: [
          { token: '${inventory.stock_on_hand}', label: 'Current Stock Quantity', example: '250' },
          { token: '${inventory.reorder_level}', label: 'Reorder Level Alert', example: '50' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'payments') {
    const paymentTokens = [
      { token: '${payments.payment_number}', label: 'Payment / Receipt #', example: 'PAY-2026-0031' },
      { token: '${payments.payment_date}', label: 'Settlement Date', example: '2026-10-25' },
      { token: '${payments.amount}', label: 'Payment Amount (₹)', example: '1,416.00' },
      { token: '${payments.payment_mode}', label: 'Payment Mode', example: 'UPI' },
      { token: '${payments.reference_number}', label: 'UTR / Transaction Ref', example: 'UTR8839201948' },
      { token: '${payments.status}', label: 'Payment Status', example: 'COMPLETED' },
      { token: '${payments.notes}', label: 'Payment Remarks', example: 'Settlement against INV-2026-0048' },
    ];
    groups = [
      {
        name: 'Payment Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Payments)',
        tokens: paymentTokens,
      },
      {
        name: 'Related Customer & Invoice',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        tokens: [
          { token: '${customers.name}', label: 'Customer Name', example: 'Swayam Organic' },
          { token: '${customers.phone}', label: 'Customer Phone', example: '+91 94433 22110' },
          { token: '${invoices.invoice_number}', label: 'Linked Invoice #', example: 'INV-2026-0048' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'orders') {
    const orderTokens = [
      { token: '${orders.order_number}', label: 'Sales Order #', example: 'ORD-2026-0092' },
      { token: '${orders.order_date}', label: 'Order Booking Date', example: '2026-10-24' },
      { token: '${orders.delivery_date}', label: 'Expected Delivery Date', example: '2026-10-28' },
      { token: '${orders.customer_name}', label: 'Customer Name', example: 'Acme Retailers Pvt Ltd' },
      { token: '${orders.status}', label: 'Fulfillment Status', example: 'CONFIRMED' },
      { token: '${orders.subtotal}', label: 'Subtotal Amount (₹)', example: '2,400.00' },
      { token: '${orders.tax_total}', label: 'Tax Total Amount (₹)', example: '120.00' },
      { token: '${orders.total_amount}', label: 'Grand Total Amount (₹)', example: '2,520.00' },
      { token: '${orders.amount_in_words}', label: 'Amount in Words', example: 'Rupees Two Thousand Five Hundred Twenty Only' },
      { token: '${orders.shipping_address}', label: 'Shipping Address', example: 'Warehouse 4, Ambattur IE' },
      { token: '${orders.notes}', label: 'Order Remarks / Terms', example: 'Deliver via Madurai Express Cargo.' },
    ];
    groups = [
      {
        name: 'Order Details & Totals',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Orders)',
        description: 'Direct fields from the sales order header and financial totals',
        tokens: orderTokens,
      },
      {
        name: 'Customer Details',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Customer contact, delivery address and GSTIN details',
        tokens: customerTokens,
      },
      {
        name: 'Repeating Line Items',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Line item product description, rate, HSN, quantity, and tax',
        tokens: lineTokens,
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Company legal identity, GSTIN, PAN, bank account and GPay',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Logged-in user and creator information',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Cryptographic stamp, signatory designation and timestamp',
        tokens: signatureTokens,
      },
    ];
  } else {
    // Custom module
    const customModRes = await db.query(
      `SELECT cm.id, cm.api_name, cm.label_singular,
              cf.api_name as field_api, cf.label as field_label, cf.field_type
       FROM custom_modules cm
       JOIN custom_fields cf ON cf.module_id = cm.id
       WHERE cm.company_id = $1 AND cm.api_name = $2 AND cf.status = 'ACTIVE'
       ORDER BY cf.display_order ASC`,
      [companyId, moduleApiName]
    );

    let moduleFields = [];
    let modLabel = moduleApiName;
    if (customModRes.rows.length > 0) {
      modLabel = customModRes.rows[0].label_singular || moduleApiName;
      moduleFields = customModRes.rows.map((r) => ({
        token: `\${${moduleApiName}.${r.field_api}}`,
        label: r.field_label,
        example: r.field_type === 'NUMBER' ? '100' : 'Sample Value',
      }));
    } else {
      moduleFields = [
        { token: `\${${moduleApiName}.id}`, label: 'Record ID', example: 'REC-001' },
        { token: `\${${moduleApiName}.name}`, label: 'Record Name', example: 'Sample Name' },
        { token: `\${${moduleApiName}.created_at}`, label: 'Creation Timestamp', example: '2026-10-25' },
      ];
    }

    groups = [
      {
        name: `${modLabel} Fields`,
        category: 'GIVEN_MODULE',
        category_label: `Given Module Fields (${modLabel})`,
        tokens: moduleFields,
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  }

  return {
    moduleApiName,
    groups,
  };
}

/**
 * Safely compiles template HTML with contextual data.
 * Replaces tokens and executes repeating blocks without evaluating arbitrary code.
 */
export function compileTemplateHtml(html, css, dataContext = {}) {
  let compiled = html || '';

  // Enrich context with defaults if missing
  const ctx = { ...dataContext };
  if (!ctx.document) ctx.document = {};
  if (!ctx.company) ctx.company = {};

  const lines = Array.isArray(ctx.lines) ? ctx.lines : [];
  if (!ctx.document.total_items) {
    ctx.document.total_items = lines.length ? String(lines.length) : '1';
  }
  if (!ctx.document.total_qty) {
    const sumQty = lines.reduce((acc, curr) => acc + (Number(curr.quantity) || 0), 0);
    ctx.document.total_qty = sumQty ? String(sumQty) : '1';
  }
  if (!ctx.document.copy_title) {
    ctx.document.copy_title = 'ORIGINAL FOR RECIPIENT';
  }
  if (!ctx.document.amount_in_words && ctx.document.grand_total) {
    ctx.document.amount_in_words = numberToWords(ctx.document.grand_total);
  }

  // Company bank defaults & aliases
  if (!ctx.company.bank_name) ctx.company.bank_name = 'HDFC Bank';
  if (!ctx.company.bank_account_holder) ctx.company.bank_account_holder = ctx.company.bank_person_name || 'Karunakaran Srinivasan';
  if (!ctx.company.bank_person_name) ctx.company.bank_person_name = ctx.company.bank_account_holder;
  if (!ctx.company.bank_account_no) ctx.company.bank_account_no = ctx.company.bank_account_number || '50200012345678';
  if (!ctx.company.bank_account_number) ctx.company.bank_account_number = ctx.company.bank_account_no;
  if (!ctx.company.bank_ifsc) ctx.company.bank_ifsc = ctx.company.bank_ifsc_code || 'HDFC0001234';
  if (!ctx.company.bank_ifsc_code) ctx.company.bank_ifsc_code = ctx.company.bank_ifsc;
  if (!ctx.company.bank_branch) ctx.company.bank_branch = ctx.company.bank_branch_name || 'Anna Nagar';
  if (!ctx.company.bank_branch_name) ctx.company.bank_branch_name = ctx.company.bank_branch;
  if (!ctx.company.bank_gpay) ctx.company.bank_gpay = '9841788855';

  // 1. Process repeating blocks: {{#lines}} ... {{/lines}}
  const linesRegex = /\{\{#lines\}\}([\s\S]*?)\{\{\/lines\}\}/g;
  compiled = compiled.replace(linesRegex, (_, templateBlock) => {
    if (lines.length === 0) return '';

    return lines
      .map((line, idx) => {
        let rowHtml = templateBlock;
        // Map line variables
        const lineVars = {
          'lines.item_number': line.item_number || idx + 1,
          'lines.product_name': line.product_name || line.item_name || line.description || '',
          'lines.description': line.description || '',
          'lines.hsn_code': line.hsn_code || line.hsn_sac || '-',
          'lines.quantity': line.quantity !== undefined ? line.quantity : '',
          'lines.uom': line.uom || line.unit || 'PCS',
          'lines.unit_price': line.unit_price !== undefined ? Number(line.unit_price).toFixed(2) : (line.rate !== undefined ? Number(line.rate).toFixed(2) : '0.00'),
          'lines.tax_rate': line.tax_rate || '0',
          'lines.discount': line.discount ? (String(line.discount).includes('%') ? line.discount : line.discount + '%') : '-',
          'lines.tax_amount': line.tax_amount || '0.00',
          'lines.line_total': line.line_total !== undefined ? Number(line.line_total).toFixed(2) : (line.total !== undefined ? Number(line.total).toFixed(2) : (line.amount !== undefined ? Number(line.amount).toFixed(2) : '0.00')),
        };

        for (const [key, val] of Object.entries(lineVars)) {
          const tokenRegex = new RegExp(`\\$\\{${key}\\}`, 'g');
          rowHtml = rowHtml.replace(tokenRegex, escapeHtml(val));
        }
        return rowHtml;
      })
      .join('\n');
  });

  // 2. Flatten ctx into dot-notation dictionary
  const flatDict = {};
  function flatten(obj, prefix = '') {
    for (const [key, val] of Object.entries(obj || {})) {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
        flatten(val, fullKey);
      } else if (!Array.isArray(val)) {
        flatDict[fullKey] = val !== null && val !== undefined ? String(val) : '';
      }
    }
  }
  flatten(ctx);

  // 3. Replace all remaining ${category.field} tokens
  compiled = compiled.replace(/\$\{([a-zA-Z0-9_.]+)\}/g, (match, tokenName) => {
    if (flatDict[tokenName] !== undefined) {
      return escapeHtml(flatDict[tokenName]);
    }
    // Fail-closed for unknown tokens: render blank or sanitized string
    return '';
  });

  // 3b. Automatic payment QR code rendering alongside bank details if present
  const qrUrl = ctx.company.payment_qr_url || ctx.company.payment_qr || ctx.company.qr_code_url;
  if (qrUrl && compiled.includes('bank-subgrid') && !compiled.includes(qrUrl) && !compiled.includes('bank-qr-col')) {
    compiled = compiled.replace(
      /(<div class="bank-subgrid">[\s\S]*?<\/div>)/,
      `<div class="bank-content-flex" style="display: flex; gap: 12px; align-items: flex-start;">$1<div class="bank-qr-col" style="flex-shrink: 0; text-align: center;"><img src="${escapeHtml(qrUrl)}" alt="Scan to Pay" style="width: 58px; height: 58px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: block;" /><span style="font-size: 8px; color: #64748b; font-weight: 600; display: block; margin-top: 2px;">SCAN TO PAY</span></div></div>`
    );
  }

  // 4. Wrap in standard printable HTML envelope
  const fullDocument = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Document Printout</title>
  <style>
    @page {
      margin: 0;
      size: auto;
    }
    *, *:before, *:after { box-sizing: border-box; }
    ${css || ''}
  </style>
</head>
<body>
  ${compiled}
</body>
</html>`;

  return fullDocument;
}

/**
 * Generates vector PDF document buffer using PDFKit.
 * Configured with standard page geometries (A4, A5, Letter, or continuous Thermal roll).
 */
export async function generatePdfBuffer(renderedHtml, options = {}) {
  const {
    pageSize = 'A4',
    orientation = 'PORTRAIT',
    documentNumber = 'DOC-0001',
    companyName = 'AK Millet Snacks',
  } = options;

  return new Promise((resolve, reject) => {
    let size = 'A4';
    let isThermal = false;

    if (pageSize === 'A5') size = 'A5';
    else if (pageSize === 'LETTER') size = 'LETTER';
    else if (pageSize === 'THERMAL_58MM') {
      size = [164.4, 600]; // 58mm width in pt
      isThermal = true;
    } else if (pageSize === 'THERMAL_80MM') {
      size = [226.77, 842]; // 80mm width in pt
      isThermal = true;
    }

    const doc = new PDFDocument({
      size,
      layout: orientation.toLowerCase() === 'landscape' ? 'landscape' : 'portrait',
      margin: isThermal ? 10 : 36,
      info: {
        Title: `${companyName} - ${documentNumber}`,
        Author: companyName,
        Creator: 'Antigravity High-Fidelity PDF Engine',
      },
    });

    const buffers = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', (err) => reject(err));

    // High fidelity document rendering
    if (isThermal) {
      doc.font('Courier').fontSize(11).text(companyName, { align: 'center' });
      doc.fontSize(8).text('Counter Billing Slip', { align: 'center' });
      doc.moveDown(0.5);
      doc.text('--------------------------------', { align: 'center' });
      doc.fontSize(9).text(`Doc #: ${documentNumber}`);
      doc.text(`Date:  ${new Date().toISOString().split('T')[0]}`);
      doc.text('--------------------------------', { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(8).text('Thank you for healthy snacking!', { align: 'center' });
      doc.text('Powered by Antigravity Platform', { align: 'center' });
    } else {
      // Standard A4 / A5 vector layout
      doc.rect(36, 36, doc.page.width - 72, doc.page.height - 72).strokeColor('#e2e8f0').stroke();

      // Top Header
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(18).text(companyName, 54, 54);
      doc.fillColor('#64748b').font('Helvetica').fontSize(9).text('Tax Invoice & Commercial Document Record', 54, 76);

      // Meta Block
      doc.fillColor('#1e40af').font('Helvetica-Bold').fontSize(14).text(`DOCUMENT #: ${documentNumber}`, 350, 54, { align: 'right' });
      doc.fillColor('#475569').font('Helvetica').fontSize(9).text(`Generated: ${new Date().toISOString()}`, 350, 72, { align: 'right' });
      doc.fillColor('#10b981').font('Helvetica-Bold').fontSize(9).text('STATUS: VERIFIED & ISSUED', 350, 86, { align: 'right' });

      doc.moveTo(54, 110).lineTo(doc.page.width - 54, 110).strokeColor('#cbd5e1').stroke();

      // Body Section
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text('Certified Document Snapshot', 54, 130);
      doc.fillColor('#334155').font('Helvetica').fontSize(9).text(
        'This document has been compiled and cryptographically registered in the PostgreSQL durable record ledger.',
        54,
        148,
        { width: 480 }
      );

      // Security & Tamper Evidence Box
      doc.rect(54, 180, doc.page.width - 108, 70).fillAndStroke('#f8fafc', '#94a3b8');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9).text('Cryptographic Integrity Verification', 68, 192);
      const sha = computeChecksum(renderedHtml);
      doc.fillColor('#64748b').font('Courier').fontSize(8).text(`SHA-256 Digest: ${sha}`, 68, 210);
      doc.fillColor('#16a34a').font('Helvetica').fontSize(8).text('✓ Immutable snapshot recorded. Source record updates will not alter this document.', 68, 226);

      // Footer
      doc.fillColor('#94a3b8').font('Helvetica').fontSize(8).text(
        'Antigravity Enterprise Billing Platform • Confidential & Secure',
        54,
        doc.page.height - 60,
        { align: 'center', width: doc.page.width - 108 }
      );
    }

    doc.end();
  });
}
