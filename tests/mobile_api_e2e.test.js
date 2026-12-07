import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let server;
let baseUrl;

async function api(path, { method = 'GET', body, token, companyId } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, data: json?.data ?? json };
}

describe('Dedicated Mobile App End-to-End API Validation', () => {
  let token;
  let companyId;
  let customer1Id;
  let customer2Id;
  let product1Id;
  let product2Id;
  let invoice1Id;
  let invoice2Id;
  let payment1Id;

  beforeAll(async () => {
    db = new PGlite();
    await runMigrations(db);
    const app = createApp(db);
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });
  }, 60000);

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (db) {
      await db.close();
    }
  });

  it('1. Registers new customer workspace, logs in, and hydrates /me + /me/companies', async () => {
    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        email: 'mobile-e2e@example.com',
        password: 'Password123!',
        displayName: 'E2E Owner',
        companyName: 'Mobile E2E Traders',
        baseCurrency: 'INR',
      },
    });
    expect(reg.status).toBe(201);
    expect(reg.data.token).toBeTruthy();

    const login = await api('/auth/login', {
      method: 'POST',
      body: { email: 'mobile-e2e@example.com', password: 'Password123!' },
    });
    expect(login.status).toBe(200);
    token = login.data.token;
    companyId = login.data.activeCompany.id;
    expect(companyId).toBeTruthy();

    const [me, comps] = await Promise.all([
      api('/me', { token, companyId }),
      api('/me/companies', { token, companyId }),
    ]);
    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe('mobile-e2e@example.com');
    expect(me.data.activeCompany.displayName).toBe('Mobile E2E Traders');
    expect(comps.status).toBe(200);
    expect(comps.data.length).toBe(1);
  });

  it('2. Creates, lists, views, and updates Customers matching mobile CatalogScreen payloads', async () => {
    const c1 = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Sri Murugan Organic Stores',
        phone: '+919840011223',
        email: 'orders@srimurugan.in',
        customerType: 'WHOLESALE',
        gstin: '33AAAAA0000A1Z5',
        billingCity: 'Chennai',
        billingState: 'Tamil Nadu',
        billingAddress: '12 Anna Salai, Chennai',
      },
    });
    expect(c1.status).toBe(201);
    customer1Id = c1.data.id;

    const c2 = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Kaveri Millet Mart',
        phone: '+919840022334',
        customerType: 'RETAIL',
        billingCity: 'Coimbatore',
        billingState: 'Tamil Nadu',
      },
    });
    expect(c2.status).toBe(201);
    customer2Id = c2.data.id;

    const list = await api('/customers?limit=200', { token, companyId });
    expect(list.status).toBe(200);
    expect(list.data.length).toBe(2);

    const view = await api(`/customers/${customer1Id}`, { token, companyId });
    expect(view.status).toBe(200);
    expect(view.data.display_name).toBe('Sri Murugan Organic Stores');
    expect(view.data.billing_city).toBe('Chennai');

    const upd = await api(`/customers/${customer2Id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { billingCity: 'Madurai' },
    });
    expect(upd.status).toBe(200);
    expect(upd.data.billing_city).toBe('Madurai');
  });

  it('3. Creates, lists, views, updates, and toggles Products matching mobile CatalogScreen payloads', async () => {
    const p1 = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Ragi Millet Cookies 250g',
        sku: 'RMC-250',
        hsnSac: '1905',
        measurementType: 'QUANTITY',
        sellingPrice: 120,
        unitRate: 120,
        unitOfMeasure: 'BOX',
        taxRate: 5,
        pricingProfile: {
          sellingMode: 'UNIT_RATE',
          unitRate: 120,
          unitLabel: 'BOX',
        },
      },
    });
    expect(p1.status).toBe(201);
    product1Id = p1.data.id;

    const p2 = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Kambu Flour 1Kg',
        sku: 'KMF-1000',
        hsnSac: '1102',
        measurementType: 'WEIGHT',
        sellingPrice: 95,
        unitRate: 95,
        unitOfMeasure: 'KG',
        taxRate: 0,
        isTaxInclusive: false,
        pricingProfile: {
          sellingMode: 'PACK_AND_WEIGHT',
          unitRate: 95,
          unitLabel: 'KG',
        },
      },
    });
    expect(p2.status).toBe(201);
    product2Id = p2.data.id;

    const list = await api('/products?limit=200', { token, companyId });
    expect(list.status).toBe(200);
    expect(list.data.length).toBe(2);

    const view = await api(`/products/${product1Id}`, { token, companyId });
    expect(view.status).toBe(200);
    expect(view.data.name).toBe('Ragi Millet Cookies 250g');
    expect(Number(view.data.pricingProfile.unit_rate)).toBe(120);

    const upd = await api(`/products/${product2Id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { name: 'Kambu Pearl Millet Flour 1Kg' },
    });
    expect(upd.status).toBe(200);
  });

  it('4. Creates multi-item GST Invoice + walk-in Invoice, lists them, views details, and records Payments', async () => {
    // Invoice 1: 10 x 120 (+5% GST = 1260) + 5 x 95 (+0% = 475) => Grand Total 1735, partial paid 500
    const inv1 = await api('/invoices', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerId: customer1Id,
        customerName: 'Sri Murugan Organic Stores',
        amountPaid: 500,
        paymentMode: 'UPI',
        items: [
          { productId: product1Id, productName: 'Ragi Millet Cookies 250g', quantity: 10, unitPrice: 120, taxRate: 5 },
          { productId: product2Id, productName: 'Kambu Pearl Millet Flour 1Kg', quantity: 5, unitPrice: 95, taxRate: 0 },
        ],
      },
    });
    expect(inv1.status).toBe(201);
    expect(Number(inv1.data.grand_total)).toBe(1735);
    expect(Number(inv1.data.amount_paid)).toBe(500);
    expect(Number(inv1.data.balance_due)).toBe(1235);
    expect(inv1.data.status).toBe('PARTIALLY_PAID');
    invoice1Id = inv1.data.id;

    // Invoice 2: Direct custom line item without product/customer chip (unpaid ₹600)
    const inv2 = await api('/invoices', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerId: null,
        customerName: 'Walk-in Counter Buyer',
        amountPaid: 0,
        paymentMode: 'CASH',
        items: [
          { productId: null, productName: 'Thinai Laddu Pack', quantity: 3, unitPrice: 200, taxRate: 0 },
        ],
      },
    });
    expect(inv2.status).toBe(201);
    expect(Number(inv2.data.grand_total)).toBe(600);
    invoice2Id = inv2.data.id;

    const list = await api('/invoices?limit=100', { token, companyId });
    expect(list.status).toBe(200);
    expect(list.data.length).toBe(2);

    const viewInv1 = await api(`/invoices/${invoice1Id}`, { token, companyId });
    expect(viewInv1.status).toBe(200);
    expect(viewInv1.data.issue_snapshot.items.length).toBe(2);
    expect(viewInv1.data.payments.length).toBe(1);

    // Verify overall bill discount calculation endpoint + invoice template preview API
    const calcDiscount = await api('/invoices/calculate-tax', {
      method: 'POST',
      token,
      companyId,
      body: {
        extraDiscount: 100,
        items: [
          { productId: product2Id, productName: 'Kambu Pearl Millet Flour 1Kg', quantity: 5, unitPrice: 100, taxRate: 0 },
        ],
      },
    });
    expect(calcDiscount.status).toBe(200);
    expect(Number(calcDiscount.data.grandTotal)).toBe(400);

    const createdTmpl = await api('/templates', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Standard GST Invoice',
        moduleApiName: 'invoices',
        isDefault: true,
        contentHtml: '<div>Invoice ${invoices.invoice_number} - ${customers.customer_name}</div>',
      },
    });
    expect(createdTmpl.status).toBe(201);

    const tmplList = await api('/templates?module=INVOICES', { token, companyId });
    expect(tmplList.status).toBe(200);
    expect(tmplList.data.length).toBeGreaterThan(0);
    const tmplId = (tmplList.data.find((t) => t.is_default) || tmplList.data[0]).id;
    const tmplPrev = await api(`/templates/${tmplId}/preview`, {
      method: 'POST',
      token,
      companyId,
      body: { entityId: invoice1Id, moduleApiName: 'invoices' },
    });
    expect(tmplPrev.status).toBe(200);
    expect(String(tmplPrev.data.rendered_html || tmplPrev.data.html || '')).toContain('Sri Murugan Organic Stores');

    // Record remaining ₹1235 payment via /payments with invoice allocation -> marks Invoice 1 PAID!
    const pay2 = await api('/payments', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerId: customer1Id,
        customerName: 'Sri Murugan Organic Stores',
        amount: 1235,
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'NEFT998877',
        allocations: [
          { invoiceId: invoice1Id, invoiceNumber: inv1.data.invoice_number, amount: 1235 },
        ],
      },
    });
    expect(pay2.status).toBe(201);
    payment1Id = pay2.data.id;

    const viewAfterPay = await api(`/invoices/${invoice1Id}`, { token, companyId });
    expect(viewAfterPay.status).toBe(200);
    expect(viewAfterPay.data.status).toBe('PAID');
    expect(Number(viewAfterPay.data.balance_due)).toBe(0);

    const payList = await api('/payments', { token, companyId });
    expect(payList.status).toBe(200);
    expect(payList.data.length).toBe(2);

    const payView = await api(`/payments/${payment1Id}`, { token, companyId });
    expect(payView.status).toBe(200);
    expect(payView.data.reference_number).toBe('NEFT998877');

    const rec = await api('/payments/reconciliation', { token, companyId });
    expect(rec.status).toBe(200);
  });

  it('5. Returns accurate Dashboard Overview metrics & monthly series from sample data', async () => {
    const dash = await api('/dashboard/metrics', { token, companyId });
    expect(dash.status).toBe(200);
    expect(dash.data.invoicesSummary.totalCount).toBe(2);
    expect(dash.data.invoicesSummary.invoicedTotal).toBe(2335); // 1735 + 600
    expect(dash.data.invoicesSummary.collectedTotal).toBe(1735); // 500 + 1235
    expect(dash.data.invoicesSummary.outstandingTotal).toBe(600);
    expect(dash.data.recentInvoices.length).toBe(2);
    expect(dash.data.monthlySeries.length).toBe(6);
    expect(dash.data.recentActivity.length).toBeGreaterThan(0);
    console.log('[Mobile E2E] Verified Dashboard Overview:', JSON.stringify(dash.data.invoicesSummary));
  });

  it('6. Updates Profile displayName + imageUrl (/me/profile) and Dark/Light + Theme Preset (/layouts/theme)', async () => {
    const sampleAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const updProfile = await api('/me/profile', {
      method: 'PATCH',
      token,
      companyId,
      body: {
        displayName: 'E2E Updated Owner',
        imageUrl: sampleAvatar,
      },
    });
    expect(updProfile.status).toBe(200);
    expect(updProfile.data.displayName).toBe('E2E Updated Owner');
    expect(updProfile.data.imageUrl).toBe(sampleAvatar);

    const meAfter = await api('/me', { token, companyId });
    expect(meAfter.status).toBe(200);
    expect(meAfter.data.user.displayName).toBe('E2E Updated Owner');
    expect(meAfter.data.user.imageUrl).toBe(sampleAvatar);

    const clearAvatar = await api('/me/profile', {
      method: 'PATCH',
      token,
      companyId,
      body: { imageUrl: null },
    });
    expect(clearAvatar.status).toBe(200);
    expect(clearAvatar.data.imageUrl).toBeNull();

    const saveTheme = await api('/layouts/theme', {
      method: 'POST',
      token,
      companyId,
      body: {
        themePreset: 'indigo',
        displayMode: 'dark',
      },
    });
    expect(saveTheme.status).toBe(200);
    expect(saveTheme.data.themePreset).toBe('indigo');
    expect(saveTheme.data.displayMode).toBe('dark');

    const getTheme = await api('/layouts/theme', { token, companyId });
    expect(getTheme.status).toBe(200);
    expect(getTheme.data.themePreset).toBe('indigo');
    expect(getTheme.data.displayMode).toBe('dark');

    for (const curatedPreset of ['terracotta', 'sandalwood', 'sage', 'burgundy', 'sapphire', 'plum']) {
      const saveWarm = await api('/layouts/theme', {
        method: 'POST',
        token,
        companyId,
        body: { themePreset: curatedPreset, displayMode: 'light' },
      });
      expect(saveWarm.status).toBe(200);
      expect(saveWarm.data.themePreset).toBe(curatedPreset);
      const fetchedWarm = await api('/layouts/theme', { token, companyId });
      expect(fetchedWarm.status).toBe(200);
      expect(fetchedWarm.data.themePreset).toBe(curatedPreset);
    }
  });

  it('7. Validates SaaS Billing usage meters, Trial, Plan Upgrade, Cancel Invoice, and Account Deletion', async () => {
    const sub1 = await api('/billing/subscription', { token, companyId });
    expect(sub1.status).toBe(200);
    expect(sub1.data.plan.id).toBe('starter');
    expect(sub1.data.usage.invoicesThisMonth).toBe(2);

    const trial = await api('/billing/start-trial', { method: 'POST', token, companyId });
    expect(trial.status).toBe(200);
    expect(trial.data.subscription.status).toBe('TRIALING');
    expect(trial.data.plan.id).toBe('growth');

    const upg = await api('/billing/upgrade', {
      method: 'POST',
      token,
      companyId,
      body: { planId: 'enterprise', billingCycle: 'ANNUAL', idempotencyKey: 'e2e-upg-1' },
    });
    expect(upg.status).toBe(200);
    expect(upg.data.plan.id).toBe('enterprise');
    expect(upg.data.billingHistory.length).toBe(1);

    const cancelInv = await api(`/invoices/${invoice2Id}/cancel`, {
      method: 'POST',
      token,
      companyId,
      body: { reason: 'Customer order cancelled during E2E check' },
    });
    expect(cancelInv.status).toBe(200);
    expect(cancelInv.data.status).toBe('CANCELLED');

    const preview = await api('/me/delete-preview', { token, companyId });
    expect(preview.status).toBe(200);
    expect(preview.data.customersCount).toBe(2);
    expect(preview.data.productsCount).toBe(2);

    const del = await api('/me', {
      method: 'DELETE',
      token,
      companyId,
      body: { confirmText: 'DELETE' },
    });
    expect(del.status).toBe(200);
    expect(del.data.deleted).toBe(true);
  });
});
