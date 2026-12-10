import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;

let customerToken;
let customerCompanyId;
let adminToken;
let adminCompanyId;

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
      setHeader(k, v) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      send(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      end(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
    };
    appInstance.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('SaaS Subscriptions, Module Limits (5/20/40), Checkout & Single-Use Coupons', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const custReg = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'owner@customerbiz.com',
        password: 'Password123!',
        displayName: 'Customer Owner',
        companyName: 'Customer Biz Pvt Ltd',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });
    expect(custReg.status).toBe(201);
    customerToken = custReg.body.data.token;
    customerCompanyId = custReg.body.data.activeCompany.id;

    const adminReg = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'inaiyakanakku@gmail.com',
        password: 'Password123!',
        displayName: 'Inaiya Kanakku Admin',
        companyName: 'Inaiya Kanakku HQ',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });
    expect(adminReg.status).toBe(201);
    adminToken = adminReg.body.data.token;
    adminCompanyId = adminReg.body.data.activeCompany.id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. Lists the 3 updated plans (Free / Growth / Enterprise) with 5/20/40 custom module limits and monthly/yearly INR pricing', async () => {
    const res = await request(app, 'GET', '/api/v1/billing/plans');
    expect(res.status).toBe(200);
    const plans = res.body.data;
    expect(plans.length).toBe(3);

    const [freePlan, growthPlan, entPlan] = plans;
    expect(freePlan.name).toBe('Free');
    expect(freePlan.monthlyPriceInr).toBe(0);
    expect(freePlan.annualPriceInr).toBe(0);
    expect(freePlan.limits.customModules).toBe(5);
    expect(freePlan.limits.invoicesPerMonth).toBe(50);

    expect(growthPlan.name).toBe('Growth');
    expect(growthPlan.monthlyPriceInr).toBe(299);
    expect(growthPlan.annualPriceInr).toBe(249);
    expect(growthPlan.limits.customModules).toBe(20);
    expect(growthPlan.allowedFeatures).toContain('pos_billing');
    expect(growthPlan.allowedFeatures).toContain('gst_exports');

    expect(entPlan.name).toBe('Enterprise');
    expect(entPlan.monthlyPriceInr).toBe(799);
    expect(entPlan.annualPriceInr).toBe(649);
    expect(entPlan.limits.customModules).toBe(40);
    expect(entPlan.allowedFeatures).toContain('workflows_automation');
    expect(entPlan.allowedFeatures).toContain('customization_transfer');
  });

  it('2. Restricts coupon generation strictly to inaiyakanakku@gmail.com and enforces 10%-100% range', async () => {
    const custSub = await request(app, 'GET', '/api/v1/billing/subscription', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
    });
    expect(custSub.status).toBe(200);
    expect(custSub.body.data.isCouponAdmin).toBe(false);

    const forbiddenCreate = await request(app, 'POST', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { discountPercent: 50, code: 'HACK50' },
    });
    expect(forbiddenCreate.status).toBe(403);
    expect(forbiddenCreate.body.error.code).toBe('COUPON_ADMIN_ONLY');

    const adminSub = await request(app, 'GET', '/api/v1/billing/subscription', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
    });
    expect(adminSub.status).toBe(200);
    expect(adminSub.body.data.isCouponAdmin).toBe(true);

    const lowPct = await request(app, 'POST', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
      body: { discountPercent: 5 },
    });
    expect(lowPct.status).toBe(400);

    const highPct = await request(app, 'POST', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
      body: { discountPercent: 105 },
    });
    expect(highPct.status).toBe(400);
  });

  it('3. Checkout preview calculates 50% coupon discount + UPI QR and single-use coupon expires immediately upon redemption', async () => {
    // Admin generates a 50% promo coupon
    const genRes = await request(app, 'POST', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
      body: {
        discountPercent: 50,
        code: 'LAUNCH50',
        note: 'First launch customer 50% off',
      },
    });
    expect(genRes.status).toBe(201);
    expect(genRes.body.data.status).toBe('ACTIVE');
    expect(genRes.body.data.discountPercent).toBe(50);

    // Checkout preview on Growth Monthly (₹299 -> ₹150) with LAUNCH50
    const previewRes = await request(app, 'POST', '/api/v1/billing/checkout-preview', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        planId: 'growth',
        billingCycle: 'MONTHLY',
        couponCode: 'launch50',
      },
    });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.pricing.baseAmountInr).toBe(299);
    expect(previewRes.body.data.pricing.discountPercent).toBe(50);
    expect(previewRes.body.data.pricing.discountAmountInr).toBe(150);
    expect(previewRes.body.data.pricing.finalAmountInr).toBe(149);
    expect(previewRes.body.data.payment.upiUri).toContain('am=149.00');
    expect(previewRes.body.data.payment.upiQrDataUrl).toMatch(/^data:image\/png;base64,/);

    // Customer completes UPI payment with UTR reference
    const upgradeRes = await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        planId: 'growth',
        billingCycle: 'MONTHLY',
        couponCode: 'LAUNCH50',
        paymentMethod: 'UPI',
        paymentReference: 'UTR412345678901',
        idempotencyKey: 'chk-launch50-1',
      },
    });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.data.subscription.planId).toBe('growth');
    expect(upgradeRes.body.data.billingHistory[0].couponCode).toBe('LAUNCH50');
    expect(upgradeRes.body.data.billingHistory[0].amountInr).toBe(149);
    expect(upgradeRes.body.data.billingHistory[0].paymentReference).toBe('UTR412345678901');

    // Coupon must now be EXPIRED and fail any second validation/redemption
    const secondValidate = await request(app, 'POST', '/api/v1/billing/coupons/validate', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'enterprise', billingCycle: 'ANNUAL', couponCode: 'LAUNCH50' },
    });
    expect(secondValidate.status).toBe(400);
    expect(secondValidate.body.error.code).toBe('COUPON_EXPIRED');

    const adminList = await request(app, 'GET', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
    });
    const usedRow = adminList.body.data.coupons.find((c) => c.code === 'LAUNCH50');
    expect(usedRow.status).toBe('EXPIRED');
    expect(usedRow.redeemedCount).toBe(1);
    expect(usedRow.redeemedByEmail).toBe('owner@customerbiz.com');
  });

  it('4. 100% coupon activates Enterprise Yearly cleanly at ₹0 without payment and expires immediately', async () => {
    const gen100 = await request(app, 'POST', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
      body: {
        discountPercent: 100,
        applicablePlanId: 'enterprise',
        applicableCycle: 'ANNUAL',
      },
    });
    expect(gen100.status).toBe(201);
    const freeCode = gen100.body.data.code;
    expect(freeCode).toMatch(/^IK100-/);

    // Mismatched plan must be rejected cleanly
    const mismatch = await request(app, 'POST', '/api/v1/billing/coupons/validate', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'growth', billingCycle: 'ANNUAL', couponCode: freeCode },
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.code).toBe('COUPON_PLAN_MISMATCH');

    const upgradeFree = await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        planId: 'enterprise',
        billingCycle: 'ANNUAL',
        couponCode: freeCode,
        idempotencyKey: 'chk-free100-1',
      },
    });
    expect(upgradeFree.status).toBe(200);
    expect(upgradeFree.body.data.subscription.planId).toBe('enterprise');
    expect(upgradeFree.body.data.billingHistory[0].amountInr).toBe(0);
    expect(upgradeFree.body.data.billingHistory[0].paymentMethod).toBe('COUPON_100');
  });

  it('5. Enforces 5 custom module quota on Free plan and unlocks more on Growth (20)', async () => {
    // Downgrade customer back to Free
    const downRes = await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'starter', billingCycle: 'MONTHLY', paymentMethod: 'FREE_DOWNGRADE' },
    });
    expect(downRes.status).toBe(200);
    expect(downRes.body.data.subscription.planId).toBe('starter');

    for (let i = 1; i <= 5; i += 1) {
      const mRes = await request(app, 'POST', '/api/v1/custom-modules', {
        headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
        body: {
          apiName: `custom_mod_${i}`,
          labelSingular: `Mod ${i}`,
          labelPlural: `Mods ${i}`,
        },
      });
      expect(mRes.status).toBe(201);
    }

    // 6th custom module exceeds Free limit of 5
    const blockedRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        apiName: 'custom_mod_6',
        labelSingular: 'Mod 6',
        labelPlural: 'Mods 6',
      },
    });
    expect(blockedRes.status).toBe(402);
    expect(blockedRes.body.error.code).toBe('PLAN_QUOTA_EXCEEDED');
    expect(blockedRes.body.error.limit).toBe(5);

    // Upgrade to Growth -> 6th custom module succeeds
    const upgGrowth = await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'growth', billingCycle: 'MONTHLY', paymentMethod: 'TEST_CONFIRMATION' },
    });
    expect(upgGrowth.status).toBe(200);

    const sixthRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        apiName: 'custom_mod_6',
        labelSingular: 'Mod 6',
        labelPlural: 'Mods 6',
      },
    });
    expect(sixthRes.status).toBe(201);
  });

  it('6. Allows admin to revoke an unused coupon so it can no longer be applied', async () => {
    const genRes = await request(app, 'POST', '/api/v1/billing/coupons', {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
      body: { discountPercent: 25, code: 'REVOKE25' },
    });
    expect(genRes.status).toBe(201);

    const revokeRes = await request(app, 'POST', `/api/v1/billing/coupons/${genRes.body.data.id}/revoke`, {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
    });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.status).toBe('REVOKED');

    const validateRevoked = await request(app, 'POST', '/api/v1/billing/coupons/validate', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'growth', billingCycle: 'ANNUAL', couponCode: 'REVOKE25' },
    });
    expect(validateRevoked.status).toBe(400);
    expect(validateRevoked.body.error.code).toBe('COUPON_REVOKED');
  });

  it('7. Enforces daily email limits by plan (50 Free / 1000 Growth / 2000 Enterprise) & configures inbox From/Reply-To', async () => {
    const plansRes = await request(app, 'GET', '/api/v1/billing/plans');
    expect(plansRes.status).toBe(200);
    const byId = Object.fromEntries(plansRes.body.data.map((p) => [p.id, p]));
    expect(byId.starter.limits.emailsPerDay).toBe(50);
    expect(byId.growth.limits.emailsPerDay).toBe(1000);
    expect(byId.enterprise.limits.emailsPerDay).toBe(2000);

    // Downgrade customer back to Free (50/day)
    await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'starter', billingCycle: 'MONTHLY', paymentMethod: 'FREE_DOWNGRADE' },
    });

    // Save custom inbox as From + Reply-To without manually repeating smtpUser
    const inboxRes = await request(app, 'PUT', '/api/v1/communications/email-settings', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        mode: 'CUSTOM',
        fromName: 'My Shop Billing',
        fromEmail: 'myshop@gmail.com',
        smtpPass: 'app-pass-16-chars',
      },
    });
    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.data.mode).toBe('CUSTOM');
    expect(inboxRes.body.data.provider).toBe('GMAIL_SMTP');
    expect(inboxRes.body.data.fromEmail).toBe('myshop@gmail.com');
    expect(inboxRes.body.data.replyTo).toBe('myshop@gmail.com');
    expect(inboxRes.body.data.smtpUser).toBe('myshop@gmail.com');
    expect(inboxRes.body.data.dailyEmailUsage.limit).toBe(50);

    // Seed 50 sent outbound emails for today
    for (let i = 1; i <= 50; i += 1) {
      await db.query(
        `INSERT INTO message_dispatches (
          company_id, dispatch_number, channel, direction, recipient, body_text, status
        ) VALUES ($1, $2, 'EMAIL', 'OUTBOUND', 'c@example.com', 'hello', 'DELIVERED');`,
        [customerCompanyId, `SEED-EMAIL-${i}`]
      );
    }

    // 51st email today is blocked by Free plan's 50/day cap
    const blockedEmail = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        channel: 'EMAIL',
        recipient: 'buyer@example.com',
        subject: 'Invoice #51',
        bodyText: 'Invoice attached.',
      },
    });
    expect(blockedEmail.status).toBe(402);
    expect(blockedEmail.body.error.code).toBe('PLAN_QUOTA_EXCEEDED');
    expect(blockedEmail.body.error.limit).toBe(50);

    // Upgrade to Growth (1,000/day) -> 51st email succeeds
    const upgGrowth = await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'growth', billingCycle: 'ANNUAL', paymentMethod: 'TEST_CONFIRMATION' },
    });
    expect(upgGrowth.status).toBe(200);
    expect(upgGrowth.body.data.plan.limits.emailsPerDay).toBe(1000);

    const allowedEmail = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        channel: 'EMAIL',
        recipient: 'buyer@example.com',
        subject: 'Invoice #51',
        bodyText: 'Invoice attached.',
      },
    });
    expect(allowedEmail.status).toBe(201);
  });

  it('8. Allows requesting extra daily email quota on additional payment and unlocks upon admin approval', async () => {
    // Move customer back to Free (50/day), where 51 emails were already sent today in test 7
    await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { planId: 'starter', billingCycle: 'MONTHLY', paymentMethod: 'FREE_DOWNGRADE' },
    });

    // Quote preview for +500/day -> ₹99/mo + UPI QR
    const quoteRes = await request(app, 'GET', '/api/v1/communications/email-settings/limit-requests/quote?additional=500', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
    });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.estimatedMonthlyAddonInr).toBe(99);
    expect(quoteRes.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    // Submit add-on request
    const reqCreate = await request(app, 'POST', '/api/v1/communications/email-settings/limit-requests', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        requestedAdditionalPerDay: 500,
        paymentPreference: 'UPI',
        paymentReference: 'UTR9900112233',
        businessReason: 'Festive billing batch',
      },
    });
    expect(reqCreate.status).toBe(201);
    expect(reqCreate.body.data.status).toBe('PENDING');
    expect(reqCreate.body.data.estimatedMonthlyAddonInr).toBe(99);
    const reqId = reqCreate.body.data.id;

    // Customer cannot self-approve
    const nonAdminReview = await request(app, 'POST', `/api/v1/communications/email-settings/limit-requests/${reqId}/review`, {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: { decision: 'APPROVED' },
    });
    expect(nonAdminReview.status).toBe(403);
    expect(nonAdminReview.body.error.code).toBe('EMAIL_LIMIT_ADMIN_ONLY');

    // Platform admin approves -> customer effective limit rises from 50 to 550/day
    const adminReview = await request(app, 'POST', `/api/v1/communications/email-settings/limit-requests/${reqId}/review`, {
      headers: { Authorization: `Bearer ${adminToken}`, 'X-Company-Id': adminCompanyId },
      body: { decision: 'APPROVED', adminNote: 'UTR verified' },
    });
    expect(adminReview.status).toBe(200);
    expect(adminReview.body.data.status).toBe('APPROVED');

    const settingsAfter = await request(app, 'GET', '/api/v1/communications/email-settings', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
    });
    expect(settingsAfter.status).toBe(200);
    expect(settingsAfter.body.data.dailyEmailUsage.baseLimit).toBe(50);
    expect(settingsAfter.body.data.dailyEmailUsage.extraLimit).toBe(500);
    expect(settingsAfter.body.data.dailyEmailUsage.limit).toBe(550);

    // Sending another email today now succeeds under 550/day allowance
    const postApprovalSend = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { Authorization: `Bearer ${customerToken}`, 'X-Company-Id': customerCompanyId },
      body: {
        channel: 'EMAIL',
        recipient: 'extra@example.com',
        subject: 'Invoice #52',
        bodyText: 'Unlocked with add-on quota.',
      },
    });
    expect(postApprovalSend.status).toBe(201);
  });
});
