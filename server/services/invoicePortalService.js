import crypto from 'crypto';
import QRCode from 'qrcode';
import { buildUpiUri, resolveDynamicUpiQr } from '../lib/upiHelper.js';
import { escapeHtml } from './documentEngine.js';
import {
  createCashfreeGatewayOrder,
  getCashfreeConfig,
  normalizeCashfreePhone,
  resolvePublicBaseUrl,
  sanitizeCashfreeId,
  verifyAndFulfillCashfreeOrder,
} from './cashfreeService.js';

export function buildInvoicePortalUrl(baseUrl, token) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  return `${cleanBase}/portal/invoice/${encodeURIComponent(token)}`;
}

async function resolveCompanyBankAndUpi(db, companyId, invoiceRow) {
  const snapshotBanking =
    invoiceRow?.issue_snapshot && typeof invoiceRow.issue_snapshot === 'object'
      ? invoiceRow.issue_snapshot.banking || {}
      : {};

  let paymentMethods = [];
  try {
    const pmRes = await db.query(
      `SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'payment_methods';`,
      [companyId]
    );
    if (pmRes.rows[0]?.setting_value) {
      const raw = pmRes.rows[0].setting_value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed)) paymentMethods = parsed;
    }
  } catch {
    // Optional fallback
  }

  const activeBank =
    paymentMethods.find((m) => m.id === snapshotBanking.paymentMethodId) ||
    paymentMethods.find((m) => m.type === 'BANK' && m.is_default && m.enabled !== false) ||
    paymentMethods.find((m) => m.type === 'BANK' && m.enabled !== false) ||
    paymentMethods.find((m) => m.type === 'UPI' && m.enabled !== false) ||
    {};

  const upiId = String(
    snapshotBanking.upiId || snapshotBanking.upi_id || activeBank.upi_id || activeBank.upiId || ''
  ).trim();

  return {
    bankName: snapshotBanking.bankName || snapshotBanking.bank_name || activeBank.bank_name || activeBank.name || '',
    accountHolder:
      snapshotBanking.accountHolder || snapshotBanking.account_holder || activeBank.account_holder || '',
    accountNumber:
      snapshotBanking.accountNumber || snapshotBanking.account_number || activeBank.account_number || '',
    ifsc: snapshotBanking.ifsc || snapshotBanking.ifsc_code || activeBank.ifsc_code || '',
    branch: snapshotBanking.branch || activeBank.branch || '',
    upiId,
    qrCodeUrl: snapshotBanking.qrCodeUrl || snapshotBanking.qr_code_url || activeBank.qr_code_url || '',
    qrCodeData: snapshotBanking.qrCodeData || snapshotBanking.qr_code_data || activeBank.qr_code_data || '',
  };
}

/**
 * Finds or creates a durable, unguessable share token for an invoice's Customer Portal link.
 */
export async function createOrGetInvoicePortalToken(
  db,
  { companyId, invoiceId, userId = null, expiresInDays = 90 }
) {
  const invRes = await db.query(
    `SELECT * FROM invoices
     WHERE company_id = $1
       AND deleted_at IS NULL
       AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
     LIMIT 1;`,
    [companyId, String(invoiceId)]
  );
  if (invRes.rows.length === 0) {
    const err = new Error('Invoice not found.');
    err.statusCode = 404;
    err.code = 'INVOICE_NOT_FOUND';
    throw err;
  }
  const invoice = invRes.rows[0];

  const existingRes = await db.query(
    `SELECT * FROM invoice_portal_tokens WHERE company_id = $1 AND invoice_id = $2 LIMIT 1;`,
    [companyId, invoice.id]
  );

  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
  if (existingRes.rows[0]) {
    const row = existingRes.rows[0];
    if (!row.expires_at || new Date(row.expires_at).getTime() > Date.now()) {
      return { tokenRow: row, invoice };
    }
    const freshToken = crypto.randomBytes(24).toString('hex');
    const upd = await db.query(
      `UPDATE invoice_portal_tokens
       SET token = $1, expires_at = $2, updated_at = now()
       WHERE id = $3
       RETURNING *;`,
      [freshToken, expiresAt, row.id]
    );
    return { tokenRow: upd.rows[0], invoice };
  }

  const token = crypto.randomBytes(24).toString('hex');
  const ins = await db.query(
    `INSERT INTO invoice_portal_tokens (
       company_id, invoice_id, token, allow_payment_claim, expires_at, created_by_user_id
     ) VALUES ($1, $2, $3, true, $4, $5)
     RETURNING *;`,
    [companyId, invoice.id, token, expiresAt, userId]
  );
  return { tokenRow: ins.rows[0], invoice };
}

/**
 * Loads the sanitized public invoice portal payload and dynamic UPI QR code.
 */
export async function getPublicInvoicePortalPayload(db, token, { incrementView = true } = {}) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    const err = new Error('Portal token is required.');
    err.statusCode = 400;
    err.code = 'INVALID_TOKEN';
    throw err;
  }

  const tokRes = await db.query(
    `SELECT * FROM invoice_portal_tokens WHERE token = $1 LIMIT 1;`,
    [cleanToken]
  );
  if (tokRes.rows.length === 0) {
    const err = new Error('Invoice portal link not found or revoked.');
    err.statusCode = 404;
    err.code = 'PORTAL_NOT_FOUND';
    throw err;
  }
  let tokenRow = tokRes.rows[0];

  if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    const err = new Error('This invoice link has expired. Please request a fresh link from the seller.');
    err.statusCode = 410;
    err.code = 'PORTAL_LINK_EXPIRED';
    throw err;
  }

  const invRes = await db.query(
    `SELECT i.*,
            c.display_name AS cust_display_name, c.email AS cust_email, c.phone AS cust_phone,
            c.gstin AS cust_gstin, c.billing_address AS cust_billing_address,
            comp.display_name AS company_display_name, comp.legal_name AS company_legal_name,
            comp.base_currency,
            cp.address_line1, cp.address_line2, cp.city, cp.state_region, cp.postal_code,
            cp.contact_email AS company_contact_email, cp.contact_phone AS company_contact_phone,
            cp.logo_file_id AS company_logo_url,
            g.gstin AS company_gstin
     FROM invoices i
     JOIN companies comp ON comp.id = i.company_id
     LEFT JOIN customers c ON c.id = i.customer_id
     LEFT JOIN company_profiles cp ON cp.company_id = i.company_id
     LEFT JOIN company_gst_profiles g ON g.company_id = i.company_id
     WHERE i.id = $1 AND i.company_id = $2 AND i.deleted_at IS NULL
     LIMIT 1;`,
    [tokenRow.invoice_id, tokenRow.company_id]
  );
  if (invRes.rows.length === 0) {
    const err = new Error('Invoice is no longer available.');
    err.statusCode = 404;
    err.code = 'INVOICE_NOT_FOUND';
    throw err;
  }
  const inv = invRes.rows[0];

  const rawItems = (() => {
    if (Array.isArray(inv.items)) return inv.items;
    if (typeof inv.items === 'string') {
      try {
        const parsed = JSON.parse(inv.items);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  })();

  if (incrementView) {
    const upd = await db.query(
      `UPDATE invoice_portal_tokens
       SET view_count = view_count + 1,
           last_viewed_at = now(),
           updated_at = now()
       WHERE id = $1
       RETURNING *;`,
      [tokenRow.id]
    );
    if (upd.rows[0]) tokenRow = upd.rows[0];
  }

  const banking = await resolveCompanyBankAndUpi(db, inv.company_id, inv);
  const amountDue = Number(inv.balance_due ?? inv.grand_total ?? 0);
  const payeeName = banking.accountHolder || inv.company_display_name || inv.company_legal_name || 'Merchant';

  let upiUri = '';
  let qrDataUrl = null;
  if (amountDue > 0 && banking.upiId) {
    const dyn = resolveDynamicUpiQr({
      upiId: banking.upiId,
      payeeName,
      amount: amountDue,
      note: `Invoice ${inv.invoice_number}`,
      qrCodeUrl: banking.qrCodeUrl,
      qrCodeData: banking.qrCodeData,
    });
    upiUri = dyn.upiUri || buildUpiUri({ upiId: banking.upiId, payeeName, amount: amountDue, note: `Invoice ${inv.invoice_number}` });
    if (upiUri) {
      qrDataUrl = await QRCode.toDataURL(upiUri, { width: 220, margin: 1 }).catch(() => null);
    } else if (dyn.qrUrl && dyn.qrUrl.startsWith('data:')) {
      qrDataUrl = dyn.qrUrl;
    }
  }

  const cfCfg = getCashfreeConfig();

  const addressParts = [
    inv.address_line1,
    inv.address_line2,
    inv.city,
    inv.state_region,
    inv.postal_code,
  ].filter(Boolean);

  return {
    invoice: {
      id: inv.public_id || inv.id,
      internalId: inv.id,
      invoiceNumber: inv.invoice_number,
      status: inv.status,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      placeOfSupply: inv.place_of_supply,
      subtotal: Number(inv.subtotal || 0),
      taxTotal: Number(inv.tax_total || 0),
      grandTotal: Number(inv.grand_total || 0),
      amountPaid: Number(inv.amount_paid || 0),
      balanceDue: amountDue,
      notes: inv.notes || '',
      currency: inv.base_currency || 'INR',
    },
    company: {
      displayName: inv.company_display_name || inv.company_legal_name,
      legalName: inv.company_legal_name,
      gstin: inv.company_gstin || null,
      address: addressParts.join(', '),
      contactEmail: inv.company_contact_email || null,
      contactPhone: inv.company_contact_phone || null,
      logoUrl: inv.company_logo_url || null,
    },
    customer: {
      name: inv.cust_display_name || inv.customer_name,
      email: inv.cust_email || null,
      phone: inv.cust_phone || null,
      gstin: inv.cust_gstin || null,
      billingAddress: inv.cust_billing_address || null,
    },
    items: rawItems.map((it, idx) => {
      const qty = Number(it.quantity ?? it.qty ?? 1);
      const unitPrice = Number(it.unitPrice ?? it.unit_price ?? it.rate ?? it.price ?? 0);
      const taxRate = Number(it.taxRate ?? it.tax_rate ?? it.taxPercent ?? 0);
      const discountPercent = Number(it.discountPercent ?? it.discount_percent ?? 0);
      const discountAmount = Number(it.discountAmount ?? it.discount_amount ?? 0);
      const taxAmount = Number(
        it.taxAmount ?? it.tax_amount ?? Number(it.cgstAmount || 0) + Number(it.sgstAmount || 0) + Number(it.igstAmount || 0)
      );
      const lineTotal = Number(it.lineTotal ?? it.line_total ?? it.total ?? it.amount ?? qty * unitPrice + taxAmount);
      return {
        productName: it.productName || it.product_name || it.item_name || it.name || `Item ${idx + 1}`,
        description: it.description || null,
        hsnCode: it.hsnCode || it.hsn_code || it.hsnSac || it.hsn || null,
        quantity: qty,
        uom: it.uom || it.unit || 'PCS',
        unitPrice,
        taxRate,
        discountPercent,
        discountAmount,
        taxAmount,
        lineTotal,
      };
    }),
    payment: {
      amountDue,
      upiId: banking.upiId || null,
      upiUri: upiUri || null,
      qrDataUrl,
      bankName: banking.bankName || null,
      accountHolder: banking.accountHolder || null,
      accountNumberMasked: banking.accountNumber
        ? `••••${String(banking.accountNumber).slice(-4)}`
        : null,
      ifsc: banking.ifsc || null,
      branch: banking.branch || null,
      cashfree: {
        enabled: cfCfg.configured,
        mode: cfCfg.mode,
      },
    },
    portal: {
      token: tokenRow.token,
      allowPaymentClaim: Boolean(tokenRow.allow_payment_claim),
      expiresAt: tokenRow.expires_at,
      viewCount: Number(tokenRow.view_count || 0),
      lastViewedAt: tokenRow.last_viewed_at,
      paymentClaimedAt: tokenRow.payment_claimed_at,
      claimedUtr: tokenRow.claimed_utr,
      claimedAmount: tokenRow.claimed_amount == null ? null : Number(tokenRow.claimed_amount),
      claimedMethod: tokenRow.claimed_method,
      claimedNote: tokenRow.claimed_note,
    },
  };
}

/**
 * Records a customer's payment confirmation (UTR / bank ref) from the public portal and alerts the seller.
 */
export async function submitInvoicePortalPaymentClaim(
  db,
  token,
  { utrReference, amountPaid, paymentMethod = 'UPI', note = '' }
) {
  const cleanUtr = String(utrReference || '').trim();
  if (!cleanUtr || cleanUtr.length < 4) {
    const err = new Error('Please enter a valid UPI UTR or payment reference number.');
    err.statusCode = 400;
    err.code = 'INVALID_REFERENCE';
    throw err;
  }

  const payload = await getPublicInvoicePortalPayload(db, token, { incrementView: false });
  if (!payload.portal.allowPaymentClaim) {
    const err = new Error('Online payment claims are disabled for this invoice.');
    err.statusCode = 403;
    err.code = 'CLAIM_DISABLED';
    throw err;
  }

  const amountNum = Number(amountPaid || payload.invoice.balanceDue || 0);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    const err = new Error('Payment amount must be greater than zero.');
    err.statusCode = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }

  const cleanMethod = String(paymentMethod || 'UPI').trim().toUpperCase().slice(0, 30);
  const cleanNote = String(note || '').trim().slice(0, 400) || null;

  const tokRes = await db.query(
    `UPDATE invoice_portal_tokens
     SET payment_claimed_at = now(),
         claimed_utr = $1,
         claimed_amount = $2,
         claimed_method = $3,
         claimed_note = $4,
         updated_at = now()
     WHERE token = $5
     RETURNING *;`,
    [cleanUtr.slice(0, 120), amountNum, cleanMethod, cleanNote, payload.portal.token]
  );

  // Alert business owner inside in-app notifications cleanly
  const tokRow = tokRes.rows[0];
  await db
    .query(
      `INSERT INTO in_app_notifications (
         company_id, user_id, title, message, category,
         link_url, action_url, source_type, source_id, event_key, is_read
       ) VALUES (
         $1, NULL, $2, $3, 'PAYMENT',
         $4, $4, 'INVOICE', $5, $6, false
       )
       ON CONFLICT (company_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;`,
      [
        tokRow.company_id,
        `Customer Paid ${payload.invoice.invoiceNumber} (₹${amountNum.toLocaleString('en-IN')})`,
        `${payload.customer.name} submitted ${cleanMethod} payment reference ${cleanUtr} for invoice ${payload.invoice.invoiceNumber}. Verify and record payment.`,
        `#invoices/${payload.invoice.id}`,
        String(payload.invoice.internalId || payload.invoice.id),
        `portal-claim:${payload.invoice.internalId || payload.invoice.id}:${cleanUtr}`,
      ]
    )
    .catch(() => {});

  return {
    paymentClaimedAt: tokRow.payment_claimed_at,
    claimedUtr: tokRow.claimed_utr,
    claimedAmount: Number(tokRow.claimed_amount || amountNum),
    claimedMethod: tokRow.claimed_method,
    claimedNote: tokRow.claimed_note,
  };
}

/**
 * Creates a Cashfree PG order for a public invoice portal link using authoritative invoice balance.
 */
export async function createInvoicePortalCashfreeOrder(db, token, { amount = null, req = null } = {}) {
  const cfCfg = getCashfreeConfig();
  if (!cfCfg.configured) {
    const err = new Error('Cashfree online payments are not configured yet.');
    err.statusCode = 503;
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const payload = await getPublicInvoicePortalPayload(db, token, { incrementView: false });
  const balanceDue = Number(payload.invoice?.balanceDue || 0);
  if (balanceDue <= 0 || String(payload.invoice?.status || '').toUpperCase() === 'PAID') {
    const err = new Error('This invoice is already paid in full.');
    err.statusCode = 400;
    err.code = 'INVOICE_ALREADY_PAID';
    throw err;
  }

  const requestedAmount = amount === null || amount === undefined || amount === '' ? balanceDue : Number(amount);
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    const err = new Error('Payment amount must be greater than zero.');
    err.statusCode = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }
  if (requestedAmount - balanceDue > 0.01) {
    const err = new Error(`Payment amount cannot exceed balance due (${balanceDue.toFixed(2)}).`);
    err.statusCode = 400;
    err.code = 'AMOUNT_EXCEEDS_BALANCE';
    throw err;
  }

  const orderAmount = Math.round(Math.min(requestedAmount, balanceDue) * 100) / 100;
  const tokRes = await db.query(
    `SELECT company_id, invoice_id FROM invoice_portal_tokens WHERE token = $1 LIMIT 1;`,
    [payload.portal.token]
  );
  const tokRow = tokRes.rows[0];
  const orderId = `CFINV-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const baseUrl = resolvePublicBaseUrl(req);
  const returnUrl = buildInvoicePortalUrl(baseUrl, payload.portal.token);
  const notifyUrl = `${baseUrl}/api/v1/payments/cashfree/webhook`;

  const insRes = await db.query(
    `INSERT INTO cashfree_payment_orders (
       company_id, purpose, order_id, order_amount, order_currency, order_status,
       invoice_id, portal_token, metadata
     )
     VALUES ($1, 'INVOICE_PORTAL', $2, $3, $4, 'CREATED', $5, $6, $7::jsonb)
     RETURNING *;`,
    [
      tokRow.company_id,
      orderId,
      orderAmount,
      payload.invoice.currency || 'INR',
      tokRow.invoice_id,
      payload.portal.token,
      JSON.stringify({ invoiceNumber: payload.invoice.invoiceNumber }),
    ]
  );
  const localOrder = insRes.rows[0];

  const gatewayOrder = await createCashfreeGatewayOrder({
    order_id: orderId,
    order_amount: orderAmount,
    order_currency: payload.invoice.currency || 'INR',
    customer_details: {
      customer_id: sanitizeCashfreeId(`inv_${payload.invoice.invoiceNumber}`),
      customer_name: String(payload.customer?.name || 'Customer').slice(0, 100),
      customer_email: String(payload.customer?.email || payload.company?.contactEmail || 'customer@inaiyakanakku.com').slice(0, 100),
      customer_phone: normalizeCashfreePhone(payload.customer?.phone || payload.company?.contactPhone),
    },
    order_meta: {
      return_url: returnUrl,
      notify_url: notifyUrl,
    },
    order_note: `Invoice ${payload.invoice.invoiceNumber}`.slice(0, 180),
  });

  await db.query(
    `UPDATE cashfree_payment_orders
     SET cf_order_id = $2,
         payment_session_id = $3,
         order_status = 'ACTIVE',
         gateway_status = $4,
         updated_at = now()
     WHERE id = $1;`,
    [
      localOrder.id,
      gatewayOrder?.cf_order_id ? String(gatewayOrder.cf_order_id) : null,
      gatewayOrder?.payment_session_id || null,
      gatewayOrder?.order_status || 'ACTIVE',
    ]
  );

  return {
    orderId,
    cfOrderId: gatewayOrder?.cf_order_id || null,
    paymentSessionId: gatewayOrder?.payment_session_id,
    mode: cfCfg.mode,
    amount: orderAmount,
    currency: payload.invoice.currency || 'INR',
  };
}

/**
 * Verifies a Cashfree order from the public portal and settles the invoice atomically when PAID.
 */
export async function verifyInvoicePortalCashfreeOrder(db, token, { orderId, ipAddress = null } = {}) {
  const cleanOrderId = String(orderId || '').trim();
  if (!cleanOrderId) {
    const err = new Error('orderId is required.');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const orderRes = await db.query(
    `SELECT * FROM cashfree_payment_orders
     WHERE order_id = $1 AND portal_token = $2 AND purpose = 'INVOICE_PORTAL'
     LIMIT 1;`,
    [cleanOrderId, String(token || '').trim()]
  );
  const orderRow = orderRes.rows[0];
  if (!orderRow) {
    const err = new Error('Cashfree payment order not found for this invoice link.');
    err.statusCode = 404;
    err.code = 'ORDER_NOT_FOUND';
    throw err;
  }

  const verifyResult = await verifyAndFulfillCashfreeOrder(db, {
    orderRow,
    ipAddress,
  });
  const updatedPayload = await getPublicInvoicePortalPayload(db, token, { incrementView: false });

  return {
    orderId: cleanOrderId,
    status: verifyResult.status,
    paid: Boolean(verifyResult.paid),
    verified: Boolean(verifyResult.verified),
    alreadyFulfilled: Boolean(verifyResult.alreadyFulfilled),
    portal: updatedPayload,
  };
}

/**
 * Generates clean HTML suitable for `generatePdfResult` from the public portal payload.
 */
export function renderPortalInvoiceHtml(payload) {
  const { invoice, company, customer, items } = payload;
  const rowsHtml = items
    .map(
      (it, idx) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(it.productName)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(it.hsnCode || '-')}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${it.quantity} ${escapeHtml(it.uom)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${it.unitPrice.toFixed(2)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${it.taxRate}%</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">₹${it.lineTotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(invoice.invoiceNumber)}</title></head>
<body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;padding:32px;max-width:820px;margin:0 auto;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:16px;margin-bottom:20px;">
    <div>
      <h1 style="margin:0;font-size:22px;">${escapeHtml(company.displayName)}</h1>
      ${company.gstin ? `<p style="margin:4px 0 0;font-size:12px;color:#475569;">GSTIN: ${escapeHtml(company.gstin)}</p>` : ''}
      ${company.address ? `<p style="margin:2px 0 0;font-size:12px;color:#475569;">${escapeHtml(company.address)}</p>` : ''}
    </div>
    <div style="text-align:right;">
      <div style="font-size:12px;font-weight:bold;text-transform:uppercase;color:#059669;">Tax Invoice</div>
      <div style="font-size:18px;font-weight:bold;margin-top:4px;">${escapeHtml(invoice.invoiceNumber)}</div>
      <div style="font-size:12px;color:#475569;margin-top:2px;">Date: ${escapeHtml(String(invoice.issueDate).slice(0, 10))}</div>
    </div>
  </div>
  <div style="background:#f8fafc;padding:12px 16px;border-radius:8px;margin-bottom:20px;font-size:13px;">
    <strong>Billed To:</strong> ${escapeHtml(customer.name)}
    ${customer.gstin ? `<br/>GSTIN: ${escapeHtml(customer.gstin)}` : ''}
    ${customer.billingAddress ? `<br/>${escapeHtml(customer.billingAddress)}` : ''}
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
    <thead>
      <tr style="background:#f1f5f9;text-align:left;">
        <th style="padding:8px;">#</th>
        <th style="padding:8px;">Item</th>
        <th style="padding:8px;text-align:center;">HSN</th>
        <th style="padding:8px;text-align:right;">Qty</th>
        <th style="padding:8px;text-align:right;">Rate</th>
        <th style="padding:8px;text-align:right;">GST</th>
        <th style="padding:8px;text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div style="text-align:right;font-size:13px;line-height:1.7;">
    <div>Subtotal: <strong>₹${invoice.subtotal.toFixed(2)}</strong></div>
    <div>Tax Total: <strong>₹${invoice.taxTotal.toFixed(2)}</strong></div>
    <div style="font-size:16px;margin-top:4px;">Grand Total: <strong>₹${invoice.grandTotal.toFixed(2)}</strong></div>
    <div>Balance Due: <strong style="color:#059669;">₹${invoice.balanceDue.toFixed(2)}</strong></div>
  </div>
</body>
</html>`;
}
