import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { calculateInvoiceTaxes } from '../server/services/taxEngine.js';
import { compileTemplateHtml, formatLineDiscount, getMergeFieldsForModule } from '../server/services/documentEngine.js';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111';
const tmplId = 'eeeeeeee-1111-1111-1111-111111111111';

async function request(appInstance, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: normalizedHeaders,
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      end(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
    };

    try {
      appInstance.handle(req, res, (err) => {
        if (err) reject(err);
        else resolve({ status: 404, headers: responseHeaders, body: null });
      });
    } catch (e) {
      reject(e);
    }
  });
}

describe('Organization GST Status — Totals Calculation & Total Section Rendering', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;

    const templateWithGstRows = `
      <div class="right-pane">
        <div class="calc-row"><span>Subtotal (Taxable)</span><span>₹\${document.subtotal}</span></div>
        <div class="calc-row"><span>CGST</span><span>₹\${document.cgst_total}</span></div>
        <div class="calc-row"><span>SGST</span><span>₹\${document.sgst_total}</span></div>
        <div class="calc-row grand-total-row"><span>Grand Total</span><span>₹\${document.grand_total}</span></div>
      </div>
    `;

    await db.query(
      `INSERT INTO document_templates (id, company_id, name, module_api_name, content_html, is_default, is_active) VALUES
       ($1, $2, 'GST Totals Test Template', 'invoices', $3, false, true)`,
      [tmplId, companyId, templateWithGstRows]
    );
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('taxEngine calculates GST when gstEnabled is true and zeroes GST when gstEnabled is false', () => {
    const items = [{ productName: 'Millet Pack', quantity: 2, unitPrice: 100, taxPercent: 18 }];

    const intra = calculateInvoiceTaxes({
      items,
      placeOfSupply: '33-Tamil Nadu',
      supplierState: '33-Tamil Nadu',
      roundOff: false,
      gstEnabled: true,
    });
    expect(intra.subtotal).toBe(200);
    expect(intra.cgstTotal).toBe(18);
    expect(intra.sgstTotal).toBe(18);
    expect(intra.igstTotal).toBe(0);
    expect(intra.taxTotal).toBe(36);
    expect(intra.grandTotal).toBe(236);

    const inter = calculateInvoiceTaxes({
      items,
      placeOfSupply: '29-Karnataka',
      supplierState: '33-Tamil Nadu',
      roundOff: false,
      gstEnabled: true,
    });
    expect(inter.igstTotal).toBe(36);
    expect(inter.cgstTotal).toBe(0);
    expect(inter.grandTotal).toBe(236);

    const disabled = calculateInvoiceTaxes({
      items,
      placeOfSupply: '33-Tamil Nadu',
      supplierState: '33-Tamil Nadu',
      roundOff: false,
      gstEnabled: false,
    });
    expect(disabled.subtotal).toBe(200);
    expect(disabled.taxTotal).toBe(0);
    expect(disabled.cgstTotal).toBe(0);
    expect(disabled.sgstTotal).toBe(0);
    expect(disabled.igstTotal).toBe(0);
    expect(disabled.grandTotal).toBe(200);
    expect(disabled.items[0].taxRate).toBe(0);
  });

  it('compileTemplateHtml derives and injects GST into Total section when org has GST enabled', () => {
    const minimalTotalHtml = `
      <div class="right-pane">
        <div class="calc-row"><span>Subtotal</span><span>₹\${document.subtotal}</span></div>
        <div class="calc-row grand-total-row"><span>Amount Payable</span><span>₹\${document.grand_total}</span></div>
      </div>
    `;
    const compiled = compileTemplateHtml(minimalTotalHtml, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: { subtotal: '200.00', grand_total: '200.00', place_of_supply: '33-Tamil Nadu' },
      lines: [{ item_number: 1, product_name: 'Flour', quantity: 2, unit_price: '100.00', tax_rate: '18', line_total: '200.00' }],
    });

    expect(compiled).toContain('CGST');
    expect(compiled).toContain('SGST');
    expect(compiled).toContain('₹18.00');
    expect(compiled).toContain('₹236.00');
  });

  it('compileTemplateHtml removes GST breakdown rows & excludes GST from totals when org has no GST enabled', () => {
    const templateHtml = `
      <div class="right-pane">
        <div class="calc-row"><span>Subtotal (Taxable)</span><span>₹\${document.subtotal}</span></div>
        <div class="calc-row"><span>CGST</span><span>₹\${document.cgst_total}</span></div>
        <div class="calc-row"><span>SGST</span><span>₹\${document.sgst_total}</span></div>
        <div class="calc-row grand-total-row"><span>Grand Total</span><span>₹\${document.grand_total}</span></div>
      </div>
    `;
    const compiled = compileTemplateHtml(templateHtml, {
      company: { legal_name: 'Non-GST Org', gst_enabled: false, registration_type: 'UNREGISTERED' },
      document: { subtotal: '200.00', tax_total: '36.00', cgst_total: '18.00', sgst_total: '18.00', grand_total: '236.00' },
    });

    expect(compiled).not.toContain('CGST');
    expect(compiled).not.toContain('SGST');
    expect(compiled).not.toContain('(Taxable)');
    expect(compiled).toContain('Subtotal');
    expect(compiled).toContain('₹200.00');
    expect(compiled).not.toContain('₹236.00');
  });

  it('API routes calculate & render GST when REGULAR and omit GST completely when switched to UNREGISTERED', async () => {
    const items = [{ productName: 'Millet Cookie', quantity: 2, unitPrice: 100, taxPercent: 18 }];
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    // 1. REGULAR org (seeded default)
    const gstCalc = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
      headers: authHeaders,
      body: { items, placeOfSupply: '33-Tamil Nadu', roundOff: false },
    });
    expect(gstCalc.status).toBe(200);
    expect(gstCalc.body.data.taxTotal).toBe(36);
    expect(gstCalc.body.data.grandTotal).toBe(236);

    const gstInv = await request(app, 'POST', '/api/v1/invoices', {
      headers: authHeaders,
      body: { customerName: 'Retail Hub', items, placeOfSupply: '33-Tamil Nadu', roundOff: false },
    });
    expect(gstInv.status).toBe(201);
    expect(Number(gstInv.body.data.tax_total)).toBe(36);
    expect(Number(gstInv.body.data.grand_total)).toBe(236);

    const gstQuo = await request(app, 'POST', '/api/v1/quotations', {
      headers: authHeaders,
      body: { customerName: 'Retail Hub', items, placeOfSupply: '33-Tamil Nadu', roundOff: false },
    });
    expect(gstQuo.status).toBe(201);
    expect(Number(gstQuo.body.data.tax_total)).toBe(36);
    expect(Number(gstQuo.body.data.grand_total)).toBe(236);

    const gstPreview = await request(app, 'POST', `/api/v1/templates/${tmplId}/preview`, {
      headers: authHeaders,
      body: {},
    });
    expect(gstPreview.status).toBe(200);
    expect(gstPreview.body.data.html).toContain('CGST');
    expect(gstPreview.body.data.html).toContain('₹540.00');

    // 2. Switch org to UNREGISTERED (no GST)
    const switchOff = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: authHeaders,
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        tradeName: 'AK Millet Snacks',
        registrationType: 'UNREGISTERED',
        isComposition: false,
      },
    });
    expect(switchOff.status).toBe(200);

    const noGstCalc = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
      headers: authHeaders,
      body: { items, placeOfSupply: '33-Tamil Nadu', roundOff: false },
    });
    expect(noGstCalc.status).toBe(200);
    expect(noGstCalc.body.data.taxTotal).toBe(0);
    expect(noGstCalc.body.data.grandTotal).toBe(200);

    const noGstInv = await request(app, 'POST', '/api/v1/invoices', {
      headers: authHeaders,
      body: { customerName: 'Retail Hub', items, placeOfSupply: '33-Tamil Nadu', roundOff: false },
    });
    expect(noGstInv.status).toBe(201);
    expect(Number(noGstInv.body.data.tax_total)).toBe(0);
    expect(Number(noGstInv.body.data.grand_total)).toBe(200);

    const noGstQuo = await request(app, 'POST', '/api/v1/quotations', {
      headers: authHeaders,
      body: { customerName: 'Retail Hub', items, placeOfSupply: '33-Tamil Nadu', roundOff: false },
    });
    expect(noGstQuo.status).toBe(201);
    expect(Number(noGstQuo.body.data.tax_total)).toBe(0);
    expect(Number(noGstQuo.body.data.grand_total)).toBe(200);

    const noGstPreview = await request(app, 'POST', `/api/v1/templates/${tmplId}/preview`, {
      headers: authHeaders,
      body: {},
    });
    expect(noGstPreview.status).toBe(200);
    expect(noGstPreview.body.data.html).not.toContain('CGST');
    expect(noGstPreview.body.data.html).toContain('₹530.00');
  });

  it('persists is_tax_inclusive ("with Tax") on products and keeps selling price as final total without adding extra GST', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    // Ensure GST profile is back to REGULAR
    const switchOn = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: authHeaders,
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        tradeName: 'AK Millet Snacks',
        gstin: '33AAACA1234A1Z5',
        registrationType: 'REGULAR',
        isComposition: false,
      },
    });
    expect(switchOn.status).toBe(200);

    // 1. Create product with price inclusive of GST ("with Tax")
    const createProd = await request(app, 'POST', '/api/v1/products', {
      headers: authHeaders,
      body: {
        name: 'Millet Gold Pack Inclusive',
        taxRate: 5,
        isTaxInclusive: true,
        unitOfMeasure: 'BOX',
        pricingProfile: { sellingMode: 'UNIT_RATE', unitRate: 105, unitLabel: 'BOX' },
      },
    });
    expect(createProd.status).toBe(201);
    const createdProdId = createProd.body.data.id;

    const listProds = await request(app, 'GET', '/api/v1/products', { headers: authHeaders });
    expect(listProds.status).toBe(200);
    const savedProd = listProds.body.data.find((p) => p.name === 'Millet Gold Pack Inclusive');
    expect(savedProd).toBeTruthy();
    expect(savedProd.is_tax_inclusive).toBe(true);

    // 2. Invoice using that productId WITHOUT passing isTaxInclusive explicitly -> server resolves product inclusivity & does NOT add GST on top
    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: authHeaders,
      body: {
        customerName: 'Retail Hub',
        placeOfSupply: '33-Tamil Nadu',
        roundOff: false,
        items: [{ productId: createdProdId, productName: 'Millet Gold Pack Inclusive', quantity: 1, unitPrice: 105, taxPercent: 5 }],
      },
    });
    expect(invRes.status).toBe(201);
    expect(Number(invRes.body.data.subtotal)).toBe(100);
    expect(Number(invRes.body.data.tax_total)).toBe(5);
    expect(Number(invRes.body.data.cgst_total)).toBe(2.5);
    expect(Number(invRes.body.data.sgst_total)).toBe(2.5);
    expect(Number(invRes.body.data.grand_total)).toBe(105);

    // 3. Quotation with the same product -> stays ₹105.00 without adding extra GST
    const quoRes = await request(app, 'POST', '/api/v1/quotations', {
      headers: authHeaders,
      body: {
        customerName: 'Retail Hub',
        placeOfSupply: '33-Tamil Nadu',
        roundOff: false,
        items: [{ productId: createdProdId, productName: 'Millet Gold Pack Inclusive', quantity: 1, unitPrice: 105, taxPercent: 5 }],
      },
    });
    expect(quoRes.status).toBe(201);
    expect(Number(quoRes.body.data.subtotal)).toBe(100);
    expect(Number(quoRes.body.data.tax_total)).toBe(5);
    expect(Number(quoRes.body.data.grand_total)).toBe(105);

    // 4. Template compilation with inclusive line item preserves ₹105.00 total and extracts CGST/SGST
    const minimalTotalHtml = `
      <div class="right-pane">
        <div class="calc-row"><span>Subtotal (Taxable)</span><span>₹\${document.subtotal}</span></div>
        <div class="calc-row grand-total-row"><span>Amount Payable</span><span>₹\${document.grand_total}</span></div>
      </div>
    `;
    const compiled = compileTemplateHtml(minimalTotalHtml, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: { subtotal: '105.00', grand_total: '105.00', place_of_supply: '33-Tamil Nadu' },
      lines: [{ item_number: 1, product_name: 'Millet Gold Pack Inclusive', quantity: 1, unit_price: '105.00', tax_rate: '5', is_tax_inclusive: true, line_total: '105.00' }],
    });
    expect(compiled).toContain('CGST');
    expect(compiled).toContain('SGST');
    expect(compiled).toContain('₹2.50');
    expect(compiled).toContain('₹100.00');
    expect(compiled).toContain('₹105.00');

    // 5. ₹15.00 inclusive of 5% GST -> Taxable ₹14.29 + CGST ₹0.36 + SGST ₹0.35 = Total ₹15.00
    const fifteenCalc = calculateInvoiceTaxes({
      items: [{ productName: 'Millet Butter Cookies', quantity: 1, unitPrice: 15, taxPercent: 5, isTaxInclusive: true }],
      placeOfSupply: '33-Tamil Nadu',
      supplierState: '33-Tamil Nadu',
      roundOff: true,
      gstEnabled: true,
    });
    expect(fifteenCalc.subtotal).toBe(14.29);
    expect(fifteenCalc.cgstTotal).toBe(0.36);
    expect(fifteenCalc.sgstTotal).toBe(0.35);
    expect(fifteenCalc.taxTotal).toBe(0.71);
    expect(fifteenCalc.roundOff).toBe(0);
    expect(fifteenCalc.grandTotal).toBe(15);

    // 6. Multi-item discounted GST-inclusive calculation (e.g. ₹165, ₹165, ₹100 @ 22% discount, 5% inclusive GST)
    const multiInclusive = calculateInvoiceTaxes({
      items: [
        { productName: 'Adhirasam 250g', quantity: 1, unitPrice: 165, discountPercent: 22, taxPercent: 5, isTaxInclusive: true },
        { productName: 'Wheat Bhadhusha 250g', quantity: 1, unitPrice: 165, discountPercent: 22, taxPercent: 5, isTaxInclusive: true },
        { productName: 'murukku', quantity: 1, unitPrice: 100, discountPercent: 22, taxPercent: 5, isTaxInclusive: true },
      ],
      placeOfSupply: '33-Tamil Nadu',
      supplierState: '33-Tamil Nadu',
      roundOff: true,
      gstEnabled: true,
    });
    expect(multiInclusive.subtotal).toBe(319.43);
    expect(multiInclusive.taxTotal).toBe(15.97);
    expect(multiInclusive.cgstTotal).toBe(8);
    expect(multiInclusive.sgstTotal).toBe(7.97);
    expect(multiInclusive.roundOff).toBe(-0.4);
    expect(multiInclusive.grandTotal).toBe(335);

    // 7. Line discount formatting shows percentage with % symbol (never currency amount + %)
    expect(formatLineDiscount(undefined, 22, 36.3, 165)).toBe('22%');
    expect(formatLineDiscount('₹36.30', undefined, 36.3, 165)).toBe('22%');
    expect(formatLineDiscount('22%', 22, 36.3, 165)).toBe('22%');
    expect(formatLineDiscount(undefined, 0, 0, 165)).toBe('');
  });

  it('renders Option 1 Invoice PDF Total section (Grand Total, Discount, Taxable Total, CGST, SGST, Already Paid, Net Amount) and hides empty Already Paid', () => {
    const rightPaneHtml = `
      <div class="right-pane">
        <div class="calc-row"><span>Round Off</span><span>\${document.round_off}</span></div>
        <div class="grand-total-row"><span>Total</span><span>₹\${document.grand_total}</span></div>
        <div class="calc-row discount-row"><span>Total Discount</span><span>₹\${document.total_discount}</span></div>
        <div class="calc-row payable-row"><span>Amount Payable</span><span>₹\${document.amount_payable}</span></div>
      </div>
    `;

    // 1. GST enabled with discount & Already Paid (> 0)
    const withPaid = compileTemplateHtml(rightPaneHtml, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total: '430.00',
        discount_total: '94.60',
        subtotal: '319.43',
        tax_total: '15.97',
        cgst_total: '8.00',
        sgst_total: '7.97',
        round_off: '-0.40',
        grand_total: '335.00',
        amount_paid: '100.00',
        place_of_supply: '33-Tamil Nadu',
      },
    });

    const grandIdx = withPaid.indexOf('Grand Total');
    const discIdx = withPaid.indexOf('Discount');
    const taxableIdx = withPaid.indexOf('Taxable Total');
    const cgstIdx = withPaid.indexOf('CGST');
    const sgstIdx = withPaid.indexOf('SGST');
    const paidIdx = withPaid.indexOf('Already Paid');
    const netIdx = withPaid.indexOf('Net Amount');

    expect(grandIdx).toBeGreaterThan(-1);
    expect(discIdx).toBeGreaterThan(grandIdx);
    expect(taxableIdx).toBeGreaterThan(discIdx);
    expect(cgstIdx).toBeGreaterThan(taxableIdx);
    expect(sgstIdx).toBeGreaterThan(cgstIdx);
    expect(paidIdx).toBeGreaterThan(sgstIdx);
    expect(netIdx).toBeGreaterThan(paidIdx);
    expect(withPaid).toContain('₹430.00');
    expect(withPaid).toContain('- ₹94.60');
    expect(withPaid).toContain('₹319.43');
    expect(withPaid).toContain('₹8.00');
    expect(withPaid).toContain('₹7.97');
    expect(withPaid).toContain('- ₹100.00');
    expect(withPaid).toContain('₹235.00');

    // 2. GST enabled with amount_paid = 0 -> hides Already Paid
    const zeroPaid = compileTemplateHtml(rightPaneHtml, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total: '430.00',
        discount_total: '94.60',
        subtotal: '319.43',
        tax_total: '15.97',
        cgst_total: '8.00',
        sgst_total: '7.97',
        grand_total: '335.00',
        amount_paid: '0.00',
        place_of_supply: '33-Tamil Nadu',
      },
    });
    expect(zeroPaid).not.toContain('Already Paid');
    expect(zeroPaid).toContain('Net Amount');
    expect(zeroPaid).toContain('₹335.00');

    // 3. GST disabled (UNREGISTERED) -> omits Taxable Total, CGST, SGST
    const noGst = compileTemplateHtml(rightPaneHtml, {
      company: { legal_name: 'Unreg Org', gst_enabled: false, registration_type: 'UNREGISTERED' },
      document: {
        gross_total: '430.00',
        discount_total: '94.60',
        subtotal: '335.40',
        tax_total: '0.00',
        grand_total: '335.40',
        amount_paid: '35.40',
      },
    });
    expect(noGst).not.toContain('Taxable Total');
    expect(noGst).not.toContain('CGST');
    expect(noGst).not.toContain('SGST');
    expect(noGst).toContain('Subtotal');
    expect(noGst).toContain('Already Paid');
    expect(noGst).toContain('Net Amount');
    expect(noGst).toContain('₹300.00');

    // 4. Standalone custom Totals Section ([data-block="totals"]) strips Taxable Total & GST when UNREGISTERED
    const standaloneTotalsHtml = `
      <div data-block="totals" style="display: flex; justify-content: flex-end;">
        <div>
          <div><span>Grand Total:</span><span>₹\${document.gross_total}</span></div>
          <div><span>Discount:</span><span>- ₹\${document.discount_total}</span></div>
          <div><span>Taxable Total:</span><span>₹\${document.subtotal}</span></div>
          <div><span>CGST:</span><span>₹\${document.cgst_total}</span></div>
          <div><span>SGST:</span><span>₹\${document.sgst_total}</span></div>
          <div><span>Already Paid:</span><span>- ₹\${document.already_paid}</span></div>
          <div><span>Net Amount:</span><span>₹\${document.net_amount}</span></div>
        </div>
      </div>
    `;
    const standaloneNoGst = compileTemplateHtml(standaloneTotalsHtml, {
      company: { legal_name: 'Unreg Org', gst_enabled: false, registration_type: 'UNREGISTERED' },
      document: {
        gross_total: '430.00',
        discount_total: '94.60',
        subtotal: '335.40',
        grand_total: '335.40',
        amount_paid: '0.00',
      },
    });
    expect(standaloneNoGst).toContain('Grand Total');
    expect(standaloneNoGst).toContain('₹430.00');
    expect(standaloneNoGst).not.toContain('Taxable Total');
    expect(standaloneNoGst).not.toContain('CGST');
    expect(standaloneNoGst).not.toContain('Already Paid');
    expect(standaloneNoGst).toContain('Net Amount');
    expect(standaloneNoGst).toContain('₹335.40');

    // 5. Discount row stays part of the Total section even when discount is 0.00, and derives from line items if discount_total is 0.00
    const zeroDiscountCompiled = compileTemplateHtml(rightPaneHtml, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total: '200.00',
        discount_total: '0.00',
        subtotal: '200.00',
        tax_total: '36.00',
        cgst_total: '18.00',
        sgst_total: '18.00',
        grand_total: '236.00',
        place_of_supply: '33-Tamil Nadu',
      },
    });
    expect(zeroDiscountCompiled).toContain('Discount');
    expect(zeroDiscountCompiled).toContain('₹0.00');

    const lineDiscountDerived = compileTemplateHtml(rightPaneHtml, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        discount_total: '0.00',
        subtotal: '319.43',
        tax_total: '15.97',
        cgst_total: '8.00',
        sgst_total: '7.97',
        round_off: '-0.40',
        grand_total: '335.00',
        place_of_supply: '33-Tamil Nadu',
      },
      lines: [
        { product_name: 'Adhirasam', quantity: 1, unit_price: '165.00', discountPercent: 22 },
        { product_name: 'Bhadhusha', quantity: 1, unit_price: '165.00', discountPercent: 22 },
        { product_name: 'Murukku', quantity: 1, unit_price: '100.00', discountPercent: 22 },
      ],
    });
    expect(lineDiscountDerived).toContain('Discount');
    expect(lineDiscountDerived).toContain('- ₹94.60');
    expect(lineDiscountDerived).toContain('₹430.00');
  });

  it('includes Grand Total, Discount, Taxable Total, and Extra Discount in Totals sections and exposes merge tokens without double-counting', async () => {
    const { groups: mergeGroups } = await getMergeFieldsForModule(db, companyId, 'invoices');
    const docGroup = mergeGroups.find((g) => g.tokens?.some((t) => t.token === '${document.grand_total}'));
    const allTokens = mergeGroups.flatMap((g) => (g.tokens || []).map((t) => t.token));
    expect(allTokens).toContain('${document.gross_total}');
    expect(allTokens).toContain('${document.discount_total}');
    expect(allTokens).toContain('${document.taxable_total}');
    expect(allTokens).toContain('${document.extra_discount}');
    expect(docGroup).toBeDefined();

    const html = `
      <div class="right-pane">
        <div class="grand-total-row"><span>Total</span><span>₹\${document.grand_total}</span></div>
      </div>
      <div class="custom-tokens">
        <span data-t="taxable">\${document.taxable_total}</span>
        <span data-t="extra">\${document.extra_discount}</span>
      </div>
    `;

    // Line discount = 50.00, Extra Discount = 25.00, combined discount_total = 75.00
    const compiled = compileTemplateHtml(html, {
      company: { legal_name: 'GST Org', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total: '500.00',
        discount_total: '75.00',
        extra_discount: '25.00',
        subtotal: '450.00',
        tax_total: '22.50',
        cgst_total: '11.25',
        sgst_total: '11.25',
        grand_total: '447.50',
        place_of_supply: '33-Tamil Nadu',
      },
      lines: [
        { product_name: 'Millet Cookies', quantity: 5, unit_price: '100.00', discountPercent: 10 },
      ],
    });

    const grandIdx = compiled.indexOf('Grand Total');
    const discIdx = compiled.indexOf('Discount');
    const taxableIdx = compiled.indexOf('Taxable Total');
    const extraIdx = compiled.indexOf('Extra Discount');
    const netIdx = compiled.indexOf('Net Amount');

    expect(grandIdx).toBeGreaterThan(-1);
    expect(discIdx).toBeGreaterThan(grandIdx);
    expect(taxableIdx).toBeGreaterThan(discIdx);
    expect(extraIdx).toBeGreaterThan(taxableIdx);
    expect(netIdx).toBeGreaterThan(extraIdx);

    // Discount shows line-item discount (- ₹50.00), Extra Discount shows - ₹25.00
    expect(compiled).toContain('- ₹50.00');
    expect(compiled).toContain('- ₹25.00');
    expect(compiled).toContain('<span data-t="taxable">450.00</span>');
    expect(compiled).toContain('<span data-t="extra">25.00</span>');
  });

  it('applies GST After Discount for tax-inclusive 5% bills and renders the Tax-Inclusive Totals Summary layout', async () => {
    const items = [
      { productName: 'Organic Ragi Malt 500g', quantity: 2, unitPrice: 250, taxPercent: 5, isTaxInclusive: true },
      { productName: 'Millet Health Mix 1kg', quantity: 1, unitPrice: 550, taxPercent: 5, isTaxInclusive: true },
    ];

    // 1. Intra-state ₹1,050 gross incl. 5% GST minus ₹50 extraDiscount -> ₹1,000.00 net -> Taxable ₹952.38 + CGST ₹23.81 + SGST ₹23.81
    const calcIntra = calculateInvoiceTaxes({
      items,
      placeOfSupply: '33-Tamil Nadu',
      supplierState: '33-Tamil Nadu',
      extraDiscount: 50,
      roundOff: false,
      gstEnabled: true,
    });
    expect(calcIntra.hasTaxInclusiveItems).toBe(true);
    expect(calcIntra.grossTotalInclGst).toBe(1050);
    expect(calcIntra.totalDiscount).toBe(50);
    expect(calcIntra.subtotal).toBe(952.38);
    expect(calcIntra.cgstTotal).toBe(23.81);
    expect(calcIntra.sgstTotal).toBe(23.81);
    expect(calcIntra.taxTotal).toBe(47.62);
    expect(calcIntra.grandTotal).toBe(1000);

    // 2. Inter-state -> IGST ₹47.62
    const calcInter = calculateInvoiceTaxes({
      items,
      placeOfSupply: '29-Karnataka',
      supplierState: '33-Tamil Nadu',
      extraDiscount: 50,
      roundOff: false,
      gstEnabled: true,
    });
    expect(calcInter.igstTotal).toBe(47.62);
    expect(calcInter.cgstTotal).toBe(0);
    expect(calcInter.sgstTotal).toBe(0);
    expect(calcInter.grandTotal).toBe(1000);

    // 3. Merge token exported
    const { groups: mergeGroups } = await getMergeFieldsForModule(db, companyId, 'invoices');
    const allTokens = mergeGroups.flatMap((g) => (g.tokens || []).map((t) => t.token));
    expect(allTokens).toContain('${document.gross_total_incl_gst}');

    // 4. Template renders Total Amount -> Discount -> GST Breakup (Taxable Total, CGST, SGST) -> Invoice Total -> Already Paid -> Total / Balance Due
    const templateHtml = `
      <div data-block="totals" data-totals-mode="inclusive" style="display: flex; justify-content: flex-end; width: 100%;">
        <div class="right-pane">
          <div class="grand-total-row"><span>Total</span><span>₹\${document.net_amount}</span></div>
          <div>Amount in words: \${document.amount_in_words}</div>
        </div>
      </div>
    `;
    const compiledPaid = compileTemplateHtml(templateHtml, {
      company: { legal_name: 'AK Millets', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total_incl_gst: '1050.00',
        discount_total: '50.00',
        subtotal: '952.38',
        cgst_total: '23.81',
        sgst_total: '23.81',
        tax_total: '47.62',
        grand_total: '1000.00',
        amount_paid: '400.00',
        place_of_supply: '33-Tamil Nadu',
      },
      lines: [
        { product_name: 'Organic Ragi Malt 500g', quantity: 2, unit_price: '250.00', tax_rate: '5', is_tax_inclusive: true },
        { product_name: 'Millet Health Mix 1kg', quantity: 1, unit_price: '550.00', tax_rate: '5', is_tax_inclusive: true },
      ],
    });

    const idxGross = compiledPaid.indexOf('Total Amount');
    const idxDisc = compiledPaid.indexOf('Discount:');
    const idxTaxable = compiledPaid.indexOf('Taxable Total:');
    const idxCgst = compiledPaid.indexOf('CGST:');
    const idxSgst = compiledPaid.indexOf('SGST:');
    const idxInvTotal = compiledPaid.indexOf('Invoice Total:');
    const idxPaid = compiledPaid.indexOf('Already Paid:');
    const idxBalance = compiledPaid.indexOf('Total / Balance Due:');

    expect(idxGross).toBeGreaterThan(-1);
    expect(idxDisc).toBeGreaterThan(idxGross);
    expect(idxTaxable).toBeGreaterThan(idxDisc);
    expect(idxCgst).toBeGreaterThan(idxTaxable);
    expect(idxSgst).toBeGreaterThan(idxCgst);
    expect(idxInvTotal).toBeGreaterThan(idxSgst);
    expect(idxPaid).toBeGreaterThan(idxInvTotal);
    expect(idxBalance).toBeGreaterThan(idxPaid);
    expect(compiledPaid).toContain('class="gst-breakup-box"');
    expect(compiledPaid).toContain('GST Breakup (Post-Discount)');
    expect(compiledPaid).toContain('margin-left: auto');
    expect(compiledPaid).toContain('display: flex; justify-content: space-between');
    expect(compiledPaid).toContain('Amount in words:');
    expect(compiledPaid).toContain('₹1050.00');
    expect(compiledPaid).toContain('- ₹50.00');
    expect(compiledPaid).toContain('₹952.38');
    expect(compiledPaid).toContain('₹23.81');
    expect(compiledPaid).toContain('- ₹400.00');
    expect(compiledPaid).toContain('₹600.00');

    // 5. Unpaid invoice collapses Invoice Total + Balance Due into a single "Total:" row
    const compiledUnpaid = compileTemplateHtml(templateHtml, {
      company: { legal_name: 'AK Millets', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total_incl_gst: '1050.00',
        discount_total: '50.00',
        subtotal: '952.38',
        cgst_total: '23.81',
        sgst_total: '23.81',
        tax_total: '47.62',
        grand_total: '1000.00',
        amount_paid: '0.00',
        place_of_supply: '33-Tamil Nadu',
      },
      lines: [
        { product_name: 'Organic Ragi Malt 500g', quantity: 2, unit_price: '250.00', tax_rate: '5', is_tax_inclusive: true },
      ],
    });
    expect(compiledUnpaid).not.toContain('Already Paid');
    expect(compiledUnpaid).not.toContain('Invoice Total');
    expect(compiledUnpaid).toContain('Total:</span>');
    expect(compiledUnpaid).toContain('₹1000.00');

    // 6. Option to show Total section without GST section (totals_mode: 'no-gst' or data-totals-mode="no-gst")
    const noGstTotalsCompiled = compileTemplateHtml(templateHtml, {
      company: { legal_name: 'AK Millets', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        totals_mode: 'no-gst',
        gross_total_incl_gst: '1050.00',
        discount_total: '50.00',
        subtotal: '952.38',
        cgst_total: '23.81',
        sgst_total: '23.81',
        tax_total: '47.62',
        grand_total: '1000.00',
        amount_paid: '400.00',
        place_of_supply: '33-Tamil Nadu',
      },
      lines: [
        { product_name: 'Organic Ragi Malt 500g', quantity: 2, unit_price: '250.00', tax_rate: '5', is_tax_inclusive: true },
        { product_name: 'Millet Health Mix 1kg', quantity: 1, unit_price: '550.00', tax_rate: '5', is_tax_inclusive: true },
      ],
    });
    expect(noGstTotalsCompiled).toContain('Total Amount');
    expect(noGstTotalsCompiled).toContain('₹1050.00');
    expect(noGstTotalsCompiled).toContain('- ₹50.00');
    expect(noGstTotalsCompiled).toContain('Invoice Total:');
    expect(noGstTotalsCompiled).toContain('Already Paid:');
    expect(noGstTotalsCompiled).toContain('- ₹400.00');
    expect(noGstTotalsCompiled).toContain('Total / Balance Due:');
    expect(noGstTotalsCompiled).toContain('₹600.00');
    expect(noGstTotalsCompiled).not.toContain('Taxable Total');
    expect(noGstTotalsCompiled).not.toContain('CGST');
    expect(noGstTotalsCompiled).not.toContain('SGST');
    expect(noGstTotalsCompiled).not.toContain('IGST');
    expect(noGstTotalsCompiled).not.toContain('GST Breakup');

    // Also respects template attribute data-totals-mode="no-gst" without document.totals_mode
    const templateNoGstAttr = `
      <div data-block="totals" data-totals-mode="no-gst" style="display: flex; justify-content: flex-end; width: 100%;">
        <div class="right-pane">
          <div class="grand-total-row"><span>Total</span><span>₹\${document.net_amount}</span></div>
        </div>
      </div>
    `;
    const attrCompiled = compileTemplateHtml(templateNoGstAttr, {
      company: { legal_name: 'AK Millets', gstin: '33AABCU9603R1ZM', gst_enabled: true },
      document: {
        gross_total_incl_gst: '430.00',
        discount_total: '43.00',
        subtotal: '368.57',
        cgst_total: '9.23',
        sgst_total: '9.20',
        tax_total: '18.43',
        grand_total: '387.00',
        amount_paid: '0.00',
        place_of_supply: '33-Tamil Nadu',
      },
      lines: [
        { product_name: 'Adhirasam', quantity: 1, unit_price: '430.00', tax_rate: '5', is_tax_inclusive: true },
      ],
    });
    expect(attrCompiled).toContain('Total Amount');
    expect(attrCompiled).toContain('₹430.00');
    expect(attrCompiled).toContain('- ₹43.00');
    expect(attrCompiled).toContain('Total:</span>');
    expect(attrCompiled).toContain('₹387.00');
    expect(attrCompiled).not.toContain('Taxable Total');
    expect(attrCompiled).not.toContain('CGST');
    expect(attrCompiled).not.toContain('SGST');
  });

  it('preserves tax-inclusive gross total without double-applying GST when preview or document generate is called with only entityId (mobile app flow)', async () => {
    // Switch company back to GST-registered and ensure product + invoice are persisted in DB
    await db.query(
      `UPDATE company_gst_profiles SET registration_type = 'REGULAR', gstin = '33BYVPA5417R1ZT' WHERE company_id = $1;`,
      [companyId]
    );

    const createInvRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: {
        authorization: `Bearer ${ownerToken}`,
        'x-company-id': companyId,
      },
      body: {
        customerName: 'Mr. Subramaniyan',
        placeOfSupply: '33-Tamil Nadu',
        items: [
          {
            productName: 'Varagu Thenkuzhal',
            quantity: 0.5,
            unit: 'KG',
            unitPrice: 600,
            discountPercent: 25,
            taxRate: 5,
            isTaxInclusive: true,
          },
          {
            productName: 'Thooyamalli Butter Murukku',
            quantity: 0.5,
            unit: 'KG',
            unitPrice: 600,
            discountPercent: 25,
            taxRate: 5,
            isTaxInclusive: true,
          },
          {
            productName: 'Kambu Mixture',
            quantity: 0.25,
            unit: 'KG',
            unitPrice: 600,
            discountPercent: 25,
            taxRate: 5,
            isTaxInclusive: true,
          },
        ],
      },
    });
    expect(createInvRes.status).toBe(201);
    const createdInv = createInvRes.body.data;

    // Install an inclusive totals-block template matching production template structure
    await db.query(
      `UPDATE document_templates
       SET content_html = $1
       WHERE id = $2 AND company_id = $3;`,
      [
        `<div class="invoice-sheet">
           <table><tbody>{{#lines}}<tr><td>\${lines.product_name}</td><td>\${lines.unit_price}</td><td>\${lines.line_total}</td></tr>{{/lines}}</tbody></table>
           <div class="totals-bank-grid">
             <div class="right-pane">
               <div class="calc-row"><span>Grand Total</span><span>₹\${document.grand_total}</span></div>
             </div>
           </div>
         </div>`,
        tmplId,
        companyId,
      ]
    );

    // Simulate mobile app calling preview with ONLY { entityId, moduleApiName: 'invoices' } (no data payload)
    const previewRes = await request(app, 'POST', `/api/v1/templates/${tmplId}/preview`, {
      headers: {
        authorization: `Bearer ${ownerToken}`,
        'x-company-id': companyId,
      },
      body: {
        entityId: createdInv.id,
        moduleApiName: 'invoices',
      },
    });
    expect(previewRes.status).toBe(200);
    const renderedHtml = previewRes.body.data.rendered_html;
    expect(renderedHtml).toContain('Total Amount');
    expect(renderedHtml).toContain('₹750.00');
    expect(renderedHtml).not.toContain('₹787.50');
    expect(renderedHtml).toContain('Taxable Total');
    expect(renderedHtml).toContain('₹535.72');
    expect(renderedHtml).toContain('₹563.00');

    // Simulate /documents/generate called with recordId + documentNumber without client-side data
    const genRes = await request(app, 'POST', '/api/v1/documents/generate', {
      headers: {
        authorization: `Bearer ${ownerToken}`,
        'x-company-id': companyId,
      },
      body: {
        moduleApiName: 'invoices',
        recordId: createdInv.id,
        documentNumber: createdInv.invoice_number,
        templateId: tmplId,
        outputFormat: 'HTML',
      },
    });
    expect([200, 201]).toContain(genRes.status);
    const genDocId = genRes.body.data?.id;
    expect(genDocId).toBeTruthy();
    const docSnapRes = await db.query(
      `SELECT content_snapshot_html, data_snapshot FROM generated_documents WHERE id = $1;`,
      [genDocId]
    );
    const snapHtml = docSnapRes.rows[0]?.content_snapshot_html || '';
    const snapData = typeof docSnapRes.rows[0]?.data_snapshot === 'string'
      ? JSON.parse(docSnapRes.rows[0].data_snapshot)
      : docSnapRes.rows[0]?.data_snapshot;
    expect(snapHtml).toContain('₹750.00');
    expect(snapHtml).not.toContain('₹787.50');
    expect(snapData?.document?.gross_total_incl_gst).toBe('750.00');
    expect(snapData?.document?.has_tax_inclusive_items).toBe('true');
    expect(snapData?.lines?.every((l) => l.is_tax_inclusive === true)).toBe(true);
  });
});
