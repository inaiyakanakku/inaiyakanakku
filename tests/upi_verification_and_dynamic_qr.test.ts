import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import QRCode from 'qrcode';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { validateUpiId, buildUpiUri, COMMON_PSP_HANDLES } from '../src/lib/qrCodeHelper';
// @ts-ignore
import { validateUpiId as serverValidateUpiId, buildUpiUri as serverBuildUpiUri, resolveDynamicUpiQr } from '../server/lib/upiHelper.js';
// @ts-ignore
import { compileTemplateHtml } from '../server/services/documentEngine.js';

let db: any;
let app: any;
let token: string;
let companyId: string;

async function request(app: any, method: string, url: string, { body, headers = {} }: any = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req: any = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...normalizedHeaders },
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  let responseHeaders: any = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: any) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('UPI ID Verification & Dynamic Bill Payment QR Generation', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });

    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  describe('UPI ID Validation Logic (Client & Server Parity)', () => {
    it('accepts valid NPCI UPI formats with diverse handles', () => {
      const validCases = [
        '9841788855@upi',
        'akmillets@okhdfcbank',
        'payment.store@okaxis',
        'user-123@oksbi',
        'sundar_billing@paytm',
        'merchant@ybl',
        'bill@barodampay',
        'store@postbank',
      ];

      for (const upi of validCases) {
        const clientRes = validateUpiId(upi);
        const serverRes = serverValidateUpiId(upi);

        expect(clientRes.isValid).toBe(true);
        expect(serverRes.isValid).toBe(true);
        expect(clientRes.handle).toBeDefined();
        expect(serverRes.handle).toBeDefined();
      }
    });

    it('identifies recognized bank PSP handles accurately', () => {
      const gpayCheck = validateUpiId('billing@okhdfcbank');
      expect(gpayCheck.isValid).toBe(true);
      expect(gpayCheck.pspName).toBe('Google Pay (HDFC Bank)');

      const phonePeCheck = validateUpiId('billing@ybl');
      expect(phonePeCheck.isValid).toBe(true);
      expect(phonePeCheck.pspName).toBe('PhonePe (Yes Bank)');

      const paytmCheck = validateUpiId('billing@paytm');
      expect(paytmCheck.isValid).toBe(true);
      expect(paytmCheck.pspName).toBe('Paytm Payments Bank');
    });

    it('rejects invalid UPI formats and provides guidance for 10-digit mobile numbers', () => {
      // 10-digit number without handle
      const phoneOnly = validateUpiId('9841788855');
      expect(phoneOnly.isValid).toBe(false);
      expect(phoneOnly.message).toContain('10-digit mobile number detected');
      expect(phoneOnly.message).toContain('Please append your bank handle');

      // Empty or invalid formats
      expect(validateUpiId('').isValid).toBe(false);
      expect(validateUpiId('   ').isValid).toBe(false);
      expect(validateUpiId('plainstring').isValid).toBe(false);
      expect(validateUpiId('@okhdfcbank').isValid).toBe(false);
      expect(validateUpiId('user@').isValid).toBe(false);
      expect(validateUpiId('user@bank@extra').isValid).toBe(false);
      expect(validateUpiId('user with space@upi').isValid).toBe(false);
    });
  });

  describe('UPI Payment URI Scheme (NPCI Compliance)', () => {
    it('builds standard upi://pay URI preserving unencoded @ for pa parameter', () => {
      const uri = buildUpiUri({
        upiId: 'akmillets@okhdfcbank',
        payeeName: 'AK Millet Snacks',
        amount: 1260,
        note: 'Bill INV-2026-001',
      });

      expect(uri).toContain('upi://pay?pa=akmillets@okhdfcbank');
      expect(uri).toContain('pn=AK%20Millet%20Snacks');
      expect(uri).toContain('cu=INR');
      expect(uri).toContain('am=1260.00');
      expect(uri).toContain('tn=Bill%20INV-2026-001');
    });
  });

  describe('Company Settings API - UPI Verification on Save', () => {
    it('rejects saving payment methods with invalid UPI ID format (HTTP 400)', async () => {
      const res = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          payment_methods: [
            {
              id: 'bank-test',
              name: 'Invalid Bank Method',
              type: 'BANK',
              enabled: true,
              is_default: true,
              bank_name: 'Indian Bank',
              account_number: '788368647',
              ifsc_code: 'IDIB000R053',
              upi_id: '9841788855', // Missing handle
            },
          ],
        },
      });

      expect(res.status).toBe(400);
      expect(res.body.error?.code).toBe('INVALID_UPI_ID');
      expect(res.body.error?.message).toContain('Invalid UPI ID');
    });

    it('successfully saves payment methods with verified UPI ID (HTTP 200)', async () => {
      const res = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          payment_methods: [
            {
              id: 'bank-verified',
              name: 'Indian Bank',
              type: 'BANK',
              enabled: true,
              is_default: true,
              bank_name: 'Indian Bank',
              account_holder: 'Karunakaran Srinivasan',
              account_number: '788368647',
              ifsc_code: 'IDIB000R053',
              branch: 'RAJAKILPAKKAM',
              upi_id: '9841788855@upi', // Verified UPI ID
            },
          ],
        },
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const savedBank = res.body.data.payment_methods.find((m: any) => m.id === 'bank-verified');
      expect(savedBank).toBeDefined();
      expect(savedBank.upi_id).toBe('9841788855@upi');
    });
  });

  describe('Invoice Generation & Preview - Dynamic QR Code for Bill Amount', () => {
    it('generates dynamic payment QR code with exact amount when previewing template', async () => {
      const previewRes = await request(app, 'POST', '/api/v1/templates/a3333333-3333-3333-3333-333333333333/preview', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          data: {
            document: {
              document_number: 'INV-2026-001',
              amount_payable: '1260.00',
              grand_total: '1260.00',
            },
          },
        },
      });

      expect(previewRes.status).toBe(200);
      const html = previewRes.body.data?.rendered_html || previewRes.body.data?.html;
      expect(html).toBeDefined();

      // Must contain QR Code image data
      expect(html).toContain('data:image/png;base64,');
      // Must contain Scan to Pay indicator (alt or text)
      expect(html.toLowerCase()).toContain('scan to pay');
      // Must contain bank details
      expect(html).toContain('Indian Bank');
      expect(html).toContain('788368647');
      expect(html).toContain('IDIB000R053');
    });

    it('replaces freestanding ${company.payment_qr_code} and ${document.payment_qr_code} with dynamic visual QR code', async () => {
      // @ts-ignore
      const { compileTemplateHtml } = await import('../server/services/documentEngine.js');
      const sampleTemplate = `
        <div class="test-doc">
          <h1>Invoice \${document.document_number}</h1>
          <p>Total: ₹\${document.grand_total}</p>
          <div class="custom-qr-spot">
            \${company.payment_qr_code}
          </div>
          <div class="doc-qr-spot">
            \${document.payment_qr_code}
          </div>
          <p>UPI: \${company.bank_upi_id}</p>
          <p>Account Type: \${company.bank_account_type}</p>
          <p>GPay: \${company.bank_gpay}</p>
        </div>
      `;

      const ctx = {
        document: {
          document_number: 'INV-2026-999',
          grand_total: '2450.00',
        },
        company: {
          bank_name: 'Central Bank of India',
          bank_account_holder: 'AK MILLET SNACKS',
          bank_account_no: '4174825560',
          bank_ifsc: 'CBIN0283692',
          bank_branch: 'TAMBARAM, SELIAYUR',
          bank_upi_id: '202611prtvvsy4lwa9npstqrsbrp@cbin',
          bank_account_type: 'Current Account',
          bank_gpay: '9025978855',
          payment_qr_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIA...',
        },
      };

      const compiled = compileTemplateHtml(sampleTemplate, '', ctx);

      // Verify freestanding merge fields were transformed into visual <img> tags
      expect(compiled).toContain('<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIA..."');
      expect(compiled).toContain('class="payment-qr-code"');
      expect(compiled).toContain('202611prtvvsy4lwa9npstqrsbrp@cbin');
      expect(compiled).toContain('Current Account');
      expect(compiled).toContain('9025978855');
    });

    it('renders bank details along with upi id, account type, gpay and QR side-by-side', async () => {
      // @ts-ignore
      const { compileTemplateHtml } = await import('../server/services/documentEngine.js');
      // @ts-ignore
      const { SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS } = await import('../src/lib/defaultInvoiceTemplate.ts');

      const ctx = {
        document: {
          document_number: 'INV-2026-777',
          grand_total: '1260.00',
          amount_payable: '1260.00',
          amount_in_words: 'One Thousand Two Hundred Sixty Rupees Only',
          total_items: '3',
          total_qty: '7',
        },
        company: {
          legal_name: 'AK MILLET SNACKS',
          bank_name: 'Central Bank of India',
          bank_account_holder: 'AK MILLET SNACKS',
          bank_account_no: '4174825560',
          bank_ifsc: 'CBIN0283692',
          bank_branch: 'TAMBARAM ,SELIAYUR',
          bank_upi_id: '202611prtvvsy4lwa9npstqrsbrp@cbin',
          bank_account_type: 'Current Account',
          bank_gpay: '9025978855',
          payment_qr_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIA...',
        },
      };

      const compiled = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, ctx);

      // Verify required bank details are rendered
      expect(compiled).toContain('Central Bank of India');
      expect(compiled).toContain('AK MILLET SNACKS');
      expect(compiled).toContain('4174825560');
      expect(compiled).toContain('CBIN0283692');
      expect(compiled).toContain('TAMBARAM ,SELIAYUR');
      expect(compiled).toContain('Current Account');
      expect(compiled).toContain('9025978855');
      // When QR code is generated, the raw UPI ID value must NOT be displayed in preview/PDF
      expect(compiled).not.toContain('202611prtvvsy4lwa9npstqrsbrp@cbin');
      expect(compiled).not.toContain('UPI ID:');
      // Verify QR is present with width: 78px
      expect(compiled).toContain('width: 78px; height: 78px');
      expect(compiled).toContain('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIA...');

      // Also verify that when bank_upi_id is provided without pre-computed QR, documentEngine auto-generates QR and suppresses raw UPI ID
      const ctxAutoQr = {
        ...ctx,
        company: {
          ...ctx.company,
          payment_qr_url: '',
          payment_qr: '',
          payment_qr_code: '',
          qr_code_url: '',
        },
      };
      const compiledAutoQr = compileTemplateHtml(SWIPE_GRID_TEMPLATE_HTML, SWIPE_GRID_TEMPLATE_CSS, ctxAutoQr);
      expect(compiledAutoQr).toContain('width: 78px; height: 78px');
      expect(compiledAutoQr).not.toContain('202611prtvvsy4lwa9npstqrsbrp@cbin');
      expect(compiledAutoQr).not.toContain('UPI ID:');
    });

    it('creates an invoice with verified UPI and generates dynamic QR code for exact bill amount', async () => {
      const invRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Aarav Patel',
          placeOfSupply: '33-Tamil Nadu',
          paymentMode: 'Bank',
          bankDetails: {
            bankName: 'Indian Bank',
            accountHolder: 'Karunakaran Srinivasan',
            accountNumber: '788368647',
            ifsc: 'IDIB000R053',
            branch: 'RAJAKILPAKKAM',
            upiId: '9841788855@upi',
          },
          items: [
            {
              productName: 'Millet Cookies Pack',
              quantity: 7,
              unitPrice: 180,
              discountPercent: 0,
              taxPercent: 0,
            },
          ],
        },
      });

      expect(invRes.status).toBe(201);
      const invData = invRes.body.data;
      expect(Number(invData.grand_total)).toBe(1260);

      const banking = invData.issue_snapshot?.banking;
      expect(banking).toBeDefined();
      expect(banking.upi_id).toBe('9841788855@upi');
      expect(banking.qr_code_url).toBeDefined();
      expect(banking.qr_code_url.startsWith('data:image/png;base64,')).toBe(true);

      // Verify the QR payload includes exact amount 1260.00 and invoice number
      expect(banking.qr_code_data).toContain('upi://pay?pa=9841788855@upi');
      expect(banking.qr_code_data).toContain('am=1260.00');
      expect(banking.qr_code_data).toContain(`tn=Bill%20${invData.invoice_number}`);
    });

    it('enforces rule: shows QR when UPI ID is mentioned in content, and shows NO QR when UPI ID is not mentioned', () => {
      // 1. Template mentioning UPI ID -> Must show QR
      const templateWithUpi = `
        <div class="bank-details-box">
          <p>Bank: HDFC Bank</p>
          <p>Account #: 123456789</p>
          <p class="bank-upi-row"><strong>UPI ID:</strong> \${company.bank_upi_id}</p>
        </div>
      `;
      const compiledWithUpi = compileTemplateHtml(templateWithUpi, '', {
        company: {
          bank_name: 'HDFC Bank',
          bank_upi_id: 'merchant@hdfc',
          bank_account_holder: 'Merchant Name',
        },
        document: {
          amount_payable: '750.00',
          document_number: 'INV-101',
        },
      });
      // QR must be generated and rendered
      expect(compiledWithUpi).toContain('Scan to Pay');
      expect(compiledWithUpi).toContain('data:image');
      // Raw UPI ID text must be suppressed since QR is shown
      expect(compiledWithUpi).not.toContain('merchant@hdfc');

      // 2. Template with existing uncompiled payment_qr_url that had display: none from editor -> Must unhide and show QR
      const templateWithHiddenQr = `
        <div style="flex-shrink: 0; text-align: center; margin-left: auto; display: none;">
          <img src="\${company.payment_qr_url}" alt="Scan to Pay" style="width: 78px; height: 78px; display: block;" onerror="this.parentElement.style.display='none'" />
        </div>
      `;
      const compiledUnhidden = compileTemplateHtml(templateWithHiddenQr, '', {
        company: {
          bank_upi_id: 'merchant@hdfc',
        },
        document: {
          amount_payable: '750.00',
        },
      });
      expect(compiledUnhidden).toContain('data:image');
      expect(compiledUnhidden).not.toContain('display: none');
      expect(compiledUnhidden).not.toContain('onerror=');

      // 3. Template NOT mentioning UPI ID or QR -> Must show NO QR
      const templateWithoutUpi = `
        <div class="bank-details-box">
          <p>Bank: Indian Bank</p>
          <p>Account #: 987654321</p>
          <p>IFSC Code: IDIB0001</p>
        </div>
      `;
      const compiledWithoutUpi = compileTemplateHtml(templateWithoutUpi, '', {
        company: {
          bank_name: 'Indian Bank',
          bank_upi_id: 'merchant@indianbank',
          payment_qr_url: 'data:image/png;base64,sampleQrData',
        },
      });
      expect(compiledWithoutUpi).not.toContain('data:image');
      expect(compiledWithoutUpi).not.toContain('Scan to Pay');
      expect(compiledWithoutUpi).not.toContain('payment-qr');
    });

    it('prepareHtmlForCanvas keeps data-qr-token inside <img> and self-heals previously leaked text', async () => {
      const { prepareHtmlForCanvas } = await import('../src/components/views/RichDocumentEditor');

      // 1. Fresh template with self-closing <img>
      const freshHtml =
        '<div class="bank-qr-col"><img src="${company.payment_qr_url}" alt="Scan to Pay" class="payment-qr-img" /></div>';
      const canvasHtml = prepareHtmlForCanvas(freshHtml);
      expect(canvasHtml).toContain('src="/sample-payment-qr.png"');
      expect(canvasHtml).toContain('data-qr-token="${company.payment_qr_url}"');
      // Must remain strictly INSIDE the <img> tag, never after />
      expect(canvasHtml).not.toMatch(/\/>\s*data-qr-token=/);
      expect(canvasHtml).toMatch(/<img[^>]*data-qr-token="\$\{company\.payment_qr_url\}"[^>]*\/>/);

      // 2. Previously corrupted saved HTML with leaked literal text after <img>
      const corruptedHtml =
        '<div class="bank-qr-col"><img src="/sample-payment-qr.png" alt="Scan to Pay" /> data-qr-token="${company.payment_qr_url}"</div>';
      const healedCanvas = prepareHtmlForCanvas(corruptedHtml);
      expect(healedCanvas).not.toContain('data-qr-token=');

      const compiledHealed = compileTemplateHtml(corruptedHtml, '', {
        company: {
          bank_upi_id: 'merchant@hdfc',
        },
        document: {
          amount_payable: '500.00',
        },
      });
      expect(compiledHealed).toContain('data:image/svg+xml');
      expect(compiledHealed).not.toContain('data-qr-token');
    });
  });

  describe('Bill-Specific QR Overrides Stale/Seeded QR Values (Regression for hardcoded 1260)', () => {
    it('resolveDynamicUpiQr replaces seeded am=1260.00 QR with actual bill amount while preserving custom non-UPI QRs', async () => {
      const seededUri = serverBuildUpiUri({
        upiId: '202611prtvvsy4lwa9npstqrsbrp@cbin',
        payeeName: 'AK MILLET SNACKS',
        amount: '1260.00',
        note: 'Bill INV-2026-001',
      });
      const seededQrUrl = await QRCode.toDataURL(seededUri, { margin: 2, width: 256 });

      const resolved = await resolveDynamicUpiQr({
        upiId: '202611prtvvsy4lwa9npstqrsbrp@cbin',
        payeeName: 'AK MILLET SNACKS',
        amount: 450,
        invoiceNumber: 'AKMS-245',
        existingQrUrl: seededQrUrl,
        existingQrData: seededUri,
      });

      expect(resolved.regenerated).toBe(true);
      expect(resolved.qrCodeData).toContain('am=450.00');
      expect(resolved.qrCodeData).not.toContain('1260.00');
      expect(resolved.qrCodeUrl).not.toBe(seededQrUrl);

      // Custom non-UPI gateway QR (no UPI ID, explicit https link payload) must be preserved
      const customRes = await resolveDynamicUpiQr({
        upiId: '',
        existingQrUrl: 'data:image/png;base64,customGatewayPng',
        existingQrData: 'https://rzp.io/i/merchant-link',
      });
      expect(customRes.regenerated).toBe(false);
      expect(customRes.qrCodeUrl).toBe('data:image/png;base64,customGatewayPng');
    });

    it('compileTemplateHtml replaces hardcoded/src-first payment QR imgs regardless of attribute order', async () => {
      const seededUri = serverBuildUpiUri({
        upiId: 'merchant@hdfc',
        payeeName: 'AK MILLET SNACKS',
        amount: '1260.00',
        note: 'Bill INV-2026-001',
      });
      const seededQrUrl = await QRCode.toDataURL(seededUri, { margin: 2, width: 256 });

      const srcFirstTemplate = `
        <div class="bank-qr-col">
          <img src="${seededQrUrl}" alt="Scan to Pay" class="payment-qr-img" />
        </div>
      `;

      const compiled = compileTemplateHtml(srcFirstTemplate, '', {
        company: {
          bank_upi_id: 'merchant@hdfc',
          bank_account_holder: 'AK MILLET SNACKS',
          payment_qr_url: seededQrUrl,
          payment_qr_data: seededUri,
        },
        document: {
          document_number: 'AKMS-245',
          amount_payable: '450.00',
        },
      });

      expect(compiled).toContain('data:image/svg+xml');
      expect(compiled).not.toContain(seededQrUrl);
    });

    it('POST /api/v1/invoices and POST /api/v1/documents/generate encode actual invoice payable amount instead of seeded 1260.00', async () => {
      const seededUri = serverBuildUpiUri({
        upiId: '202611prtvvsy4lwa9npstqrsbrp@cbin',
        payeeName: 'AK MILLET SNACKS',
        amount: '1260.00',
        note: 'Bill INV-2026-001',
      });
      const seededQrUrl = await QRCode.toDataURL(seededUri, { margin: 2, width: 256 });

      const settingsRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          payment_methods: [
            {
              id: 'bank-1260-seed',
              name: 'Central Bank',
              type: 'BANK',
              bank_name: 'Central Bank of India',
              account_holder: 'AK MILLET SNACKS',
              account_number: '4174825560',
              ifsc_code: 'CBIN0283692',
              upi_id: '202611prtvvsy4lwa9npstqrsbrp@cbin',
              qr_code_url: seededQrUrl,
              qr_code_data: seededUri,
              enabled: true,
              is_default: true,
            },
          ],
        },
      });
      expect(settingsRes.status).toBe(200);

      // Pick existing customer & product from seeded company
      const custRes = await db.query(`SELECT id FROM customers WHERE company_id = $1 LIMIT 1`, [companyId]);
      const customerId = custRes.rows[0].id;

      // Create an invoice with grandTotal = 450.00 while forwarding the seeded 1260.00 QR
      const createInvRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerId,
          customerName: 'Aarav Patel',
          status: 'ISSUED',
          placeOfSupply: '33-Tamil Nadu',
          bankDetails: {
            bankName: 'Central Bank of India',
            accountHolder: 'AK MILLET SNACKS',
            accountNumber: '4174825560',
            ifsc: 'CBIN0283692',
            upiId: '202611prtvvsy4lwa9npstqrsbrp@cbin',
            qrCodeUrl: seededQrUrl,
            qrCodeData: seededUri,
          },
          items: [
            {
              productName: 'Foxtail Millet Pack',
              quantity: 2,
              unitPrice: 225,
              discountPercent: 0,
              taxPercent: 0,
            },
          ],
        },
      });

      expect([200, 201]).toContain(createInvRes.status);
      const createdInv = createInvRes.body.data;
      expect(Number(createdInv.grand_total)).toBe(450);

      const snapshotBanking = createdInv.issue_snapshot?.banking || {};
      expect(snapshotBanking.qr_code_data).toContain('am=450.00');
      expect(snapshotBanking.qr_code_data).not.toContain('1260.00');
      expect(snapshotBanking.qr_code_url).not.toBe(seededQrUrl);

      const expectedBillQrUrl = await QRCode.toDataURL(
        serverBuildUpiUri({
          upiId: '202611prtvvsy4lwa9npstqrsbrp@cbin',
          payeeName: 'AK MILLET SNACKS',
          amount: '450.00',
          note: `Bill ${createdInv.invoice_number}`,
        }),
        { margin: 2, width: 256 }
      );
      expect(snapshotBanking.qr_code_url).toBe(expectedBillQrUrl);

      // Generate document (PDF pipeline) with a template that has src before alt="Scan to Pay"
      const tplRes = await request(app, 'POST', '/api/v1/templates', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          name: 'Dynamic QR Test Template',
          moduleApiName: 'invoices',
          contentHtml: `<div><img src="/sample-payment-qr.png" alt="Scan to Pay" class="payment-qr-img" /><div>Payable: \${document.amount_payable}</div></div>`,
        },
      });
      expect([200, 201]).toContain(tplRes.status);
      const tplId = tplRes.body.data.id;

      const genRes = await request(app, 'POST', '/api/v1/documents/generate', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          moduleApiName: 'invoices',
          entityId: createdInv.id,
          documentNumber: createdInv.invoice_number,
          templateId: tplId,
          data: {
            document: {
              amount_payable: '450.00',
              net_amount: '450.00',
              grand_total: '450.00',
            },
          },
        },
      });
      expect([200, 201]).toContain(genRes.status);

      const docRowRes = await db.query(
        `SELECT content_snapshot_html, data_snapshot FROM generated_documents WHERE company_id = $1 AND record_id = $2 ORDER BY created_at DESC LIMIT 1`,
        [companyId, createdInv.id]
      );
      const docRow = docRowRes.rows[0];
      const parsedSnapshot = typeof docRow.data_snapshot === 'string'
        ? JSON.parse(docRow.data_snapshot)
        : docRow.data_snapshot;

      expect(parsedSnapshot.company.payment_qr_data).toContain('am=450.00');
      expect(parsedSnapshot.company.payment_qr_data).not.toContain('1260.00');
      expect(parsedSnapshot.company.payment_qr_url).toBe(expectedBillQrUrl);
      expect(docRow.content_snapshot_html).toContain(expectedBillQrUrl);
      expect(docRow.content_snapshot_html).not.toContain(seededQrUrl);
    }, 30000);
  });
});
