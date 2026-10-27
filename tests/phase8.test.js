import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const akmCompanyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks

async function request(app, method, url, { body, headers = {} } = {}) {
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
  let responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Phase 8 — Payment Ledger, Allocations, Refunds, Expenses & Inventory Foundations', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    ownerToken = login.body.data.token;
  });

  // Helper to create test customer
  async function createCustomer(name) {
    const code = `CUST-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;
    const res = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { customerCode: code, displayName: name, phone: '+91 98401 23456' }
    });
    return res.body.data;
  }

  // Helper to create test invoice
  async function createInvoice(customer, grandTotal) {
    const res = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: customer.id,
        customerName: customer.display_name || 'Valued Customer',
        grandTotal,
        subtotal: grandTotal,
        taxTotal: 0,
        placeOfSupply: '33',
        status: 'ISSUED',
        issueDate: '2026-10-25',
        dueDate: '2026-11-25',
        items: [{ title: 'Millets Pack', quantity: 10, unitPrice: grandTotal / 10, amount: grandTotal }]
      }
    });
    return res.body.data;
  }

  it('1. Partial Payment: Updates invoice balance due and marks status PARTIALLY_PAID', async () => {
    const cust = await createCustomer('Chennai Organic Supermarket');
    const inv = await createInvoice(cust, 1000.00);

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 400.00,
        paymentMethod: 'UPI',
        referenceNumber: 'UPI-PARTIAL-001',
        allocations: [{ invoiceId: inv.id, invoiceNumber: inv.invoice_number, amount: 400.00 }]
      }
    });

    expect(payRes.status).toBe(201);
    expect(payRes.body.data.payment_number).toMatch(/^PAY-\d{8}-\d{4}$/);
    expect(parseFloat(payRes.body.data.amount)).toBe(400.00);
    expect(parseFloat(payRes.body.data.unallocated_amount)).toBe(0.00);

    // Verify invoice balance was updated
    const getInv = await request(app, 'GET', `/api/v1/invoices/${inv.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(parseFloat(getInv.body.data.amount_paid)).toBe(400.00);
    expect(parseFloat(getInv.body.data.balance_due)).toBe(600.00);
    expect(getInv.body.data.status).toBe('PARTIALLY_PAID');
  });

  it('2. Split Payment: Completes remaining balance with multiple payment methods', async () => {
    const cust = await createCustomer('Coimbatore Millets Hub');
    const inv = await createInvoice(cust, 1000.00);

    // First payment: Cash ₹400
    await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 400.00,
        paymentMethod: 'CASH',
        allocations: [{ invoiceId: inv.id, amount: 400.00 }]
      }
    });

    // Second payment: Bank Transfer ₹600
    const pay2Res = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 600.00,
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'NEFT-SPLIT-9922',
        allocations: [{ invoiceId: inv.id, amount: 600.00 }]
      }
    });
    expect(pay2Res.status).toBe(201);

    // Verify invoice is fully PAID
    const getInv = await request(app, 'GET', `/api/v1/invoices/${inv.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(parseFloat(getInv.body.data.amount_paid)).toBe(1000.00);
    expect(parseFloat(getInv.body.data.balance_due)).toBe(0.00);
    expect(getInv.body.data.status).toBe('PAID');
  });

  it('3. Multi-Invoice Allocation: Single payment distributed across multiple invoices', async () => {
    const cust = await createCustomer('Salem Wholesale Traders');
    const invA = await createInvoice(cust, 1500.00);
    const invB = await createInvoice(cust, 2500.00);

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 3000.00,
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'IMPS-MULTI-7788',
        allocations: [
          { invoiceId: invA.id, amount: 1500.00 },
          { invoiceId: invB.id, amount: 1500.00 }
        ]
      }
    });

    expect(payRes.status).toBe(201);
    expect(payRes.body.data.allocations.length).toBe(2);

    // Verify Invoice A is fully PAID
    const getInvA = await request(app, 'GET', `/api/v1/invoices/${invA.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(parseFloat(getInvA.body.data.amount_paid)).toBe(1500.00);
    expect(parseFloat(getInvA.body.data.balance_due)).toBe(0.00);
    expect(getInvA.body.data.status).toBe('PAID');

    // Verify Invoice B is PARTIALLY_PAID with remaining 1000
    const getInvB = await request(app, 'GET', `/api/v1/invoices/${invB.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(parseFloat(getInvB.body.data.amount_paid)).toBe(1500.00);
    expect(parseFloat(getInvB.body.data.balance_due)).toBe(1000.00);
    expect(getInvB.body.data.status).toBe('PARTIALLY_PAID');
  });

  it('4. Advance Payment: Records unallocated balance when payment exceeds invoice allocation', async () => {
    const cust = await createCustomer('Madurai Organics Co');
    const inv = await createInvoice(cust, 2000.00);

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 5000.00, // Pays 5000 (2000 for invoice + 3000 advance on account)
        paymentMethod: 'UPI',
        referenceNumber: 'UPI-ADV-1122',
        allocations: [{ invoiceId: inv.id, amount: 2000.00 }]
      }
    });

    expect(payRes.status).toBe(201);
    expect(parseFloat(payRes.body.data.amount)).toBe(5000.00);
    expect(parseFloat(payRes.body.data.unallocated_amount)).toBe(3000.00);

    const getInv = await request(app, 'GET', `/api/v1/invoices/${inv.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(getInv.body.data.status).toBe('PAID');
    expect(parseFloat(getInv.body.data.balance_due)).toBe(0.00);
  });

  it('5. Over-Allocation Guard: Rejects payment allocating more than remaining invoice balance', async () => {
    const cust = await createCustomer('Trichy Distributors');
    const inv = await createInvoice(cust, 500.00);

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 800.00,
        allocations: [{ invoiceId: inv.id, amount: 800.00 }] // Exceeds balance 500
      }
    });

    expect(payRes.status).toBe(422);
    expect(payRes.body.error.code).toBe('OVER_ALLOCATION_NOT_ALLOWED');
  });

  it('6. Allocation Sum Guard: Rejects when sum of allocations exceeds total payment amount', async () => {
    const cust = await createCustomer('Tirunelveli Health Foods');
    const inv = await createInvoice(cust, 2000.00);

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 500.00, // Total payment only 500
        allocations: [{ invoiceId: inv.id, amount: 1000.00 }] // Sum of allocations 1000
      }
    });

    expect(payRes.status).toBe(422);
    expect(payRes.body.error.code).toBe('ALLOCATIONS_EXCEED_PAYMENT');
  });

  it('7. Idempotency Key: Prevents duplicate financial effect on repeated submission', async () => {
    const cust = await createCustomer('Idempotent Client');
    const inv = await createInvoice(cust, 800.00);
    const key = `idem-key-${Date.now()}`;

    // First call
    const res1 = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}`, 'idempotency-key': key },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 400.00,
        paymentMethod: 'UPI',
        allocations: [{ invoiceId: inv.id, amount: 400.00 }]
      }
    });
    expect(res1.status).toBe(201);
    const originalPaymentId = res1.body.data.id;

    // Repeated call with same key
    const res2 = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}`, 'idempotency-key': key },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 400.00,
        paymentMethod: 'UPI',
        allocations: [{ invoiceId: inv.id, amount: 400.00 }]
      }
    });
    expect(res2.status).toBe(200);
    expect(res2.body.data.id).toBe(originalPaymentId);

    // Verify invoice was only credited once
    const getInv = await request(app, 'GET', `/api/v1/invoices/${inv.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(parseFloat(getInv.body.data.amount_paid)).toBe(400.00);
    expect(parseFloat(getInv.body.data.balance_due)).toBe(400.00);
  });

  it('8. Refunds / Reversals: Preserves original payment and restores invoice balance due', async () => {
    const cust = await createCustomer('Refund Test Customer');
    const inv = await createInvoice(cust, 1200.00);

    // Pay full 1200
    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 1200.00,
        paymentMethod: 'BANK_TRANSFER',
        allocations: [{ invoiceId: inv.id, amount: 1200.00 }]
      }
    });
    const payId = payRes.body.data.id;

    // Refund 500
    const refRes = await request(app, 'POST', `/api/v1/payments/${payId}/refund`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        amount: 500.00,
        reason: 'Customer batch return (damaged pack)',
        referenceNumber: 'REF-BANK-5566'
      }
    });

    expect(refRes.status).toBe(201);
    expect(refRes.body.data.refund_number).toMatch(/^REF-\d{8}-\d{4}$/);
    expect(parseFloat(refRes.body.data.amount)).toBe(500.00);

    // Verify original payment record remains intact
    const getPay = await request(app, 'GET', `/api/v1/payments/${payId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(getPay.status).toBe(200);
    expect(parseFloat(getPay.body.data.amount)).toBe(1200.00);
    expect(getPay.body.data.refunds.length).toBe(1);

    // Verify invoice balance due restored by 500 and status reverted to PARTIALLY_PAID
    const getInv = await request(app, 'GET', `/api/v1/invoices/${inv.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(parseFloat(getInv.body.data.amount_paid)).toBe(700.00);
    expect(parseFloat(getInv.body.data.balance_due)).toBe(500.00);
    expect(getInv.body.data.status).toBe('PARTIALLY_PAID');
  });

  it('9. Refund Limit Guard: Cannot refund more than remaining refundable amount', async () => {
    const cust = await createCustomer('Over-refund Test');
    const inv = await createInvoice(cust, 500.00);

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: cust.id,
        customerName: cust.display_name,
        amount: 500.00,
        allocations: [{ invoiceId: inv.id, amount: 500.00 }]
      }
    });

    const refRes = await request(app, 'POST', `/api/v1/payments/${payRes.body.data.id}/refund`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        amount: 600.00, // Exceeds 500
        reason: 'Excess refund test'
      }
    });

    expect(refRes.status).toBe(422);
    expect(refRes.body.error.code).toBe('EXCEEDS_REFUNDABLE_AMOUNT');
  });

  it('10. Bulk Mark-Paid: Settles eligible invoices with auditable payment records', async () => {
    const cust = await createCustomer('Bulk Settle Retailers');
    const inv1 = await createInvoice(cust, 750.00);
    const inv2 = await createInvoice(cust, 450.00);

    const bulkRes = await request(app, 'POST', '/api/v1/payments/bulk-mark-paid', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceIds: [inv1.id, inv2.id],
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'BULK-OCT26-01'
      }
    });

    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.settledCount).toBe(2);

    // Both invoices should be marked PAID
    const getInv1 = await request(app, 'GET', `/api/v1/invoices/${inv1.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const getInv2 = await request(app, 'GET', `/api/v1/invoices/${inv2.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(getInv1.body.data.status).toBe('PAID');
    expect(parseFloat(getInv1.body.data.balance_due)).toBe(0.00);
    expect(getInv2.body.data.status).toBe('PAID');
    expect(parseFloat(getInv2.body.data.balance_due)).toBe(0.00);
  });

  it('11. Gateway Webhook Adapter & Idempotency: Auto-allocates payment and ignores replayed callbacks', async () => {
    const cust = await createCustomer('Gateway Online Buyer');
    const inv = await createInvoice(cust, 999.00);
    const gatewayId = `pay_razorpay_mock_${Date.now()}`;

    // First Webhook event
    const hookRes1 = await request(app, 'POST', '/api/v1/payments/webhook', {
      headers: { 'x-gateway-signature': 'valid_mock_signature' },
      body: {
        companyId: akmCompanyId,
        gatewayProvider: 'RAZORPAY',
        gatewayPaymentId: gatewayId,
        gatewayOrderId: 'order_rzp_123',
        amount: 999.00,
        customerName: cust.display_name,
        invoiceId: inv.id,
        invoiceNumber: inv.invoice_number,
        event: 'payment.captured'
      }
    });

    expect(hookRes1.status).toBe(200);
    expect(hookRes1.body.status).toBe('success');
    expect(hookRes1.body.data.source_type).toBe('GATEWAY');

    // Verify invoice marked PAID
    const getInv = await request(app, 'GET', `/api/v1/invoices/${inv.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(getInv.body.data.status).toBe('PAID');

    // Repeated Webhook callback with same gateway payment ID
    const hookRes2 = await request(app, 'POST', '/api/v1/payments/webhook', {
      headers: { 'x-gateway-signature': 'valid_mock_signature' },
      body: {
        companyId: akmCompanyId,
        gatewayPaymentId: gatewayId,
        amount: 999.00,
        invoiceId: inv.id
      }
    });

    expect(hookRes2.status).toBe(200);
    expect(hookRes2.body.status).toBe('already_processed');
  });

  it('12. Reconciliation Summary: Returns correct ledger metrics', async () => {
    const reconRes = await request(app, 'GET', '/api/v1/payments/reconciliation', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(reconRes.status).toBe(200);
    expect(reconRes.body.data.payments).toBeDefined();
    expect(reconRes.body.data.invoices).toBeDefined();
    expect(reconRes.body.data.methods).toBeInstanceOf(Array);
    expect(parseFloat(reconRes.body.data.payments.total_payments)).toBeGreaterThan(0);
  });

  it('13. Expenses Engine: Creates custom category and records business operational expense', async () => {
    // Create category
    const catRes = await request(app, 'POST', '/api/v1/expenses/categories', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Equipment Maintenance',
        description: 'Roasting and grinding machinery upkeep',
        isTaxDeductible: true
      }
    });
    expect(catRes.status).toBe(201);
    const catId = catRes.body.data.id;

    // Create expense
    const expRes = await request(app, 'POST', '/api/v1/expenses', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        categoryId: catId,
        amount: 12000.00,
        taxAmount: 2160.00, // 18% GST
        vendorName: 'Coimbatore Machine Works',
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'NEFT-MACH-4455',
        notes: 'Monthly quarterly preventive service for roaster machine'
      }
    });

    expect(expRes.status).toBe(201);
    expect(expRes.body.data.expense_number).toMatch(/^EXP-\d{8}-\d{4}$/);
    expect(parseFloat(expRes.body.data.total_amount)).toBe(14160.00);

    // List expenses
    const listRes = await request(app, 'GET', `/api/v1/expenses?categoryId=${catId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('14. Inventory Movements Ledger: Records traceable movement and aggregates warehouse summary', async () => {
    // Get product ID for AK Millet Snacks
    const prodRes = await request(app, 'GET', '/api/v1/products', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const prod = prodRes.body.data[0];

    // Record stock receipt: 250 units
    const movRes = await request(app, 'POST', '/api/v1/inventory/movements', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        productId: prod.id,
        productName: prod.name,
        movementType: 'PURCHASE_RECEIPT',
        quantity: 250,
        unitCost: 80.00,
        referenceType: 'PO_RECEIPT',
        referenceId: 'PO-202610-099',
        notes: 'Factory harvest intake batch #902'
      }
    });

    expect(movRes.status).toBe(201);
    expect(movRes.body.data.movement_number).toMatch(/^STK-\d{8}-\d{4}$/);
    expect(parseFloat(movRes.body.data.quantity)).toBe(250.00);

    // Verify summary reflects stock change
    const sumRes = await request(app, 'GET', '/api/v1/inventory/summary', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(sumRes.status).toBe(200);
    const item = sumRes.body.data.items.find((i) => i.product_id === prod.id);
    expect(item).toBeDefined();
    expect(parseFloat(item.current_stock)).toBeGreaterThanOrEqual(250);
    expect(sumRes.body.data.summary.totalStockUnits).toBeGreaterThan(0);
  });
});
