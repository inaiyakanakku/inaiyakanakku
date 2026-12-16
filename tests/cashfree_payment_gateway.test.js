import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import crypto from 'crypto';
import http from 'http';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { resolvePublicBaseUrl, setCashfreeClientFactoryForTest } from '../server/services/cashfreeService.js';

let db;
let app;
let server;
let baseUrl;
let ownerToken;
const akmCompanyId = '11111111-1111-1111-1111-111111111111';

const mockGatewayOrders = new Map();
const mockGatewayPayments = new Map();

async function apiFetch(path, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

function signCashfreeWebhook(rawBody, timestamp, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}${rawBody}`)
    .digest('base64');
}

describe('Cashfree Payment Gateway Integration (Subscriptions, Portal & Webhooks)', () => {
  const prevAppId = process.env.CASHFREE_APP_ID;
  const prevSecret = process.env.CASHFREE_SECRET_KEY;
  const prevEnv = process.env.CASHFREE_ENV;

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const loginRes = await apiFetch('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = loginRes.body.data.token;

    setCashfreeClientFactoryForTest(() => ({
      PGCreateOrder: async (payload) => {
        const cfOrderId = `cf_${Date.now()}`;
        const created = {
          cf_order_id: cfOrderId,
          order_id: payload.order_id,
          order_amount: payload.order_amount,
          order_currency: payload.order_currency || 'INR',
          order_status: 'ACTIVE',
          payment_session_id: `session_${payload.order_id}`,
        };
        mockGatewayOrders.set(payload.order_id, created);
        return { data: created };
      },
      PGFetchOrder: async (orderId) => {
        const order = mockGatewayOrders.get(orderId);
        if (!order) {
          const e = new Error('Order not found');
          e.response = { status: 404, data: { code: 'order_not_found', message: 'Order not found' } };
          throw e;
        }
        return { data: order };
      },
      PGOrderFetchPayments: async (orderId) => {
        return { data: mockGatewayPayments.get(orderId) || [] };
      },
    }));
  });

  afterAll(async () => {
    setCashfreeClientFactoryForTest(null);
    process.env.CASHFREE_APP_ID = prevAppId;
    process.env.CASHFREE_SECRET_KEY = prevSecret;
    process.env.CASHFREE_ENV = prevEnv;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (db) await db.close();
  });

  beforeEach(() => {
    mockGatewayOrders.clear();
    mockGatewayPayments.clear();
    process.env.CASHFREE_APP_ID = 'TEST_APP_ID_123';
    process.env.CASHFREE_SECRET_KEY = 'TEST_SECRET_KEY_ABC';
    process.env.CASHFREE_ENV = 'SANDBOX';
  });

  it('reports cashfree disabled cleanly when env keys are missing and rejects create-order with 503', async () => {
    delete process.env.CASHFREE_APP_ID;
    delete process.env.CASHFREE_SECRET_KEY;

    const preview = await apiFetch('/api/v1/billing/checkout-preview', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'growth', billingCycle: 'MONTHLY' },
    });
    expect(preview.status).toBe(200);
    expect(preview.body.data.payment.cashfree).toEqual({ enabled: false, mode: 'sandbox' });

    const createRes = await apiFetch('/api/v1/billing/cashfree/create-order', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'growth', billingCycle: 'MONTHLY' },
    });
    expect(createRes.status).toBe(503);
    expect(createRes.body.error.code).toBe('CASHFREE_NOT_CONFIGURED');
  });

  it('creates an authoritative Cashfree subscription order, refuses unpaid fulfillment, and activates idempotently on PAID', async () => {
    // 1. Checkout preview advertises Cashfree sandbox mode (never exposes appId/secretKey)
    const preview = await apiFetch('/api/v1/billing/checkout-preview', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'growth', billingCycle: 'ANNUAL' },
    });
    expect(preview.status).toBe(200);
    expect(preview.body.data.payment.cashfree).toEqual({ enabled: true, mode: 'sandbox' });
    expect(preview.headers.get('content-security-policy')).toContain('https://sdk.cashfree.com');
    expect(preview.headers.get('permissions-policy')).toContain('https://sdk.cashfree.com');

    // 2. Create order (server computes amount = 499 * 12 = 5988, ignoring any client-supplied amount)
    const createRes = await apiFetch('/api/v1/billing/cashfree/create-order', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'growth', billingCycle: 'ANNUAL', amount: 1 },
    });
    expect(createRes.status).toBe(200);
    const { orderId, paymentSessionId, mode, amountInr } = createRes.body.data;
    expect(orderId).toMatch(/^CFSUB-/);
    expect(paymentSessionId).toBe(`session_${orderId}`);
    expect(mode).toBe('sandbox');
    expect(amountInr).toBeGreaterThan(1);

    // 3. Attempting verify while Cashfree still says ACTIVE does NOT fulfill
    const activeVerify = await apiFetch('/api/v1/billing/cashfree/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { orderId },
    });
    expect(activeVerify.status).toBe(200);
    expect(activeVerify.body.data.paid).toBe(false);
    expect(activeVerify.body.data.status).toBe('ACTIVE');

    // 4. Mark gateway order PAID and add payment attempt
    const gwOrder = mockGatewayOrders.get(orderId);
    mockGatewayOrders.set(orderId, { ...gwOrder, order_status: 'PAID' });
    mockGatewayPayments.set(orderId, [
      { cf_payment_id: 'cfpay_sub_999', payment_status: 'SUCCESS', payment_group: 'upi' },
    ]);

    const verifyPaid = await apiFetch('/api/v1/billing/cashfree/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { orderId },
    });
    expect(verifyPaid.status).toBe(200);
    expect(verifyPaid.body.data.paid).toBe(true);
    expect(verifyPaid.body.data.verified).toBe(true);
    expect(verifyPaid.body.data.subscription.plan.id).toBe('growth');
    expect(verifyPaid.body.data.subscription.billingHistory[0].paymentMethod).toBe('CASHFREE');
    const subRowRes = await db.query(
      `SELECT payment_provider FROM company_subscriptions WHERE company_id = $1;`,
      [akmCompanyId]
    );
    expect(subRowRes.rows[0].payment_provider).toBe('CASHFREE');

    // 5. Re-verifying / webhook replay must stay strictly idempotent (only 1 subscription invoice row)
    const secondVerify = await apiFetch('/api/v1/billing/cashfree/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { orderId },
    });
    expect(secondVerify.status).toBe(200);
    expect(secondVerify.body.data.alreadyFulfilled).toBe(true);

    const invCountRes = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM subscription_invoices WHERE idempotency_key = $1;`,
      [`cf:${orderId}`]
    );
    expect(invCountRes.rows[0].cnt).toBe(1);
  });

  it('verifies Cashfree webhook rawBody HMAC-SHA256 signatures and settles Invoice Portal payments idempotently', async () => {
    // 1. Fetch an existing invoice with positive balance_due for AK Millet Snacks
    const custRes = await db.query(`SELECT id, display_name FROM customers WHERE company_id = $1 LIMIT 1;`, [akmCompanyId]);
    const cust = custRes.rows[0];
    const invCreate = await apiFetch('/api/v1/invoices', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        items: [{ productName: 'Millet Cookies Pack', quantity: 2, uom: 'PAC', unitPrice: 250, taxRate: 0 }],
      },
    });
    expect(invCreate.status).toBe(201);
    const invoice = invCreate.body.data;

    // 2. Issue public portal share token
    const shareRes = await apiFetch(`/api/v1/invoices/${invoice.id}/portal-link`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {},
    });
    expect(shareRes.status).toBe(200);
    const portalToken = shareRes.body.data.token;

    // 3. Create Cashfree order from public portal (rejecting overpayment > balance_due)
    const overpay = await apiFetch(`/api/v1/public/portal/invoice/${portalToken}/cashfree-order`, {
      method: 'POST',
      body: { amount: 99999 },
    });
    expect(overpay.status).toBe(400);
    expect(overpay.body.error.code).toBe('AMOUNT_EXCEEDS_BALANCE');

    const orderRes = await apiFetch(`/api/v1/public/portal/invoice/${portalToken}/cashfree-order`, {
      method: 'POST',
      body: { amount: Number(invoice.grand_total) },
    });
    expect(orderRes.status).toBe(200);
    const { orderId, amount } = orderRes.body.data;
    expect(orderId).toMatch(/^CFINV-/);
    expect(amount).toBe(Number(invoice.grand_total));

    // 4. Webhook rejects missing or invalid signature over rawBody
    const rawWebhookPayload = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      event_time: new Date().toISOString(),
      data: {
        order: { order_id: orderId, order_amount: amount.toFixed(2) },
        payment: { cf_payment_id: 'cfpay_inv_777', payment_status: 'SUCCESS', payment_group: 'upi' },
      },
    });
    const ts = String(Date.now());

    const invalidWebhook = await apiFetch('/api/v1/payments/cashfree/webhook', {
      method: 'POST',
      headers: {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': 'invalid_sig',
      },
      body: rawWebhookPayload,
    });
    expect(invalidWebhook.status).toBe(401);

    // 5. Mark gateway order PAID, send valid signed webhook preserving decimal formatting in rawBody
    const gwOrder = mockGatewayOrders.get(orderId);
    mockGatewayOrders.set(orderId, { ...gwOrder, order_status: 'PAID' });
    mockGatewayPayments.set(orderId, [
      { cf_payment_id: 'cfpay_inv_777', payment_status: 'SUCCESS', payment_group: 'upi' },
    ]);

    const validSig = signCashfreeWebhook(rawWebhookPayload, ts, process.env.CASHFREE_SECRET_KEY);
    const validWebhook = await apiFetch('/api/v1/payments/cashfree/webhook', {
      method: 'POST',
      headers: {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': validSig,
        'x-idempotency-key': `idem-${orderId}`,
      },
      body: rawWebhookPayload,
    });
    expect(validWebhook.status).toBe(200);
    expect(validWebhook.body.paid).toBe(true);

    // 6. Invoice is now PAID with 0 balance_due and exactly 1 Cashfree payment record
    const invCheck = await db.query(
      `SELECT status, amount_paid, balance_due FROM invoices WHERE id::text = $1 OR public_id::text = $1 LIMIT 1;`,
      [String(invoice.id)]
    );
    expect(invCheck.rows[0].status).toBe('PAID');
    expect(Number(invCheck.rows[0].balance_due)).toBe(0);

    const payCheck = await db.query(
      `SELECT gateway_provider, payment_method, amount FROM payments WHERE company_id = $1 AND gateway_order_id = $2;`,
      [akmCompanyId, orderId]
    );
    expect(payCheck.rows).toHaveLength(1);
    expect(payCheck.rows[0].gateway_provider).toBe('CASHFREE');
    expect(payCheck.rows[0].payment_method).toBe('UPI');

    // 7. Replay duplicate webhook -> strictly idempotent, no second payment created
    const replayWebhook = await apiFetch('/api/v1/payments/cashfree/webhook', {
      method: 'POST',
      headers: {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': validSig,
        'x-idempotency-key': `idem-${orderId}`,
      },
      body: rawWebhookPayload,
    });
    expect(replayWebhook.status).toBe(200);
    expect(replayWebhook.body.alreadyProcessed).toBe(true);

    const payCountAfter = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM payments WHERE company_id = $1 AND gateway_order_id = $2;`,
      [akmCompanyId, orderId]
    );
    expect(payCountAfter.rows[0].cnt).toBe(1);
  });

  it('enforces paid-upgrade gateway requirement, 5-minute webhook replay window, and safe base URL resolution', async () => {
    // 1. Direct /api/v1/billing/upgrade must reject paid upgrades when Cashfree is configured
    const bypassTry = await apiFetch('/api/v1/billing/upgrade', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'enterprise', billingCycle: 'ANNUAL', paymentMethod: 'TEST_CONFIRMATION' },
    });
    expect(bypassTry.status).toBe(400);
    expect(bypassTry.body.error.code).toBe('PAYMENT_GATEWAY_REQUIRED');

    // Free starter downgrade still works directly
    const starterRes = await apiFetch('/api/v1/billing/upgrade', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'starter', billingCycle: 'ANNUAL', paymentMethod: 'FREE_DOWNGRADE' },
    });
    expect(starterRes.status).toBe(200);

    // 2. Stale webhook timestamp (> 5 minutes old) is rejected even with valid HMAC signature
    const stalePayload = JSON.stringify({
      type: 'PAYMENT_FAILED_WEBHOOK',
      data: { order: { order_id: 'CFINV-STALE-1' } },
    });
    const staleTs = String(Date.now() - 10 * 60 * 1000);
    const staleSig = signCashfreeWebhook(stalePayload, staleTs, process.env.CASHFREE_SECRET_KEY);
    const staleRes = await apiFetch('/api/v1/payments/cashfree/webhook', {
      method: 'POST',
      headers: {
        'x-webhook-timestamp': staleTs,
        'x-webhook-signature': staleSig,
      },
      body: stalePayload,
    });
    expect(staleRes.status).toBe(401);
    expect(staleRes.body.error.code).toBe('EXPIRED_WEBHOOK_TIMESTAMP');

    // 3. Spoofed X-Forwarded-Host / Host cannot poison return_url or notify_url when APP_URL is unset
    const prevAppUrl = process.env.APP_URL;
    const prevVercelUrl = process.env.VERCEL_URL;
    const prevVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.APP_URL;
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    try {
      const safeBase = resolvePublicBaseUrl({
        headers: {
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'evil-attacker.example',
          host: 'evil-attacker.example',
        },
      });
      expect(safeBase).toBe('https://www.inaiyakanakku.com');
    } finally {
      if (prevAppUrl !== undefined) process.env.APP_URL = prevAppUrl;
      if (prevVercelUrl !== undefined) process.env.VERCEL_URL = prevVercelUrl;
      if (prevVercelProd !== undefined) process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercelProd;
    }
  });
});
