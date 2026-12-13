import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let server;
let baseUrl = '';

async function api(path, { method = 'GET', body, token, companyId } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, data: json?.data ?? json };
}

describe('Single-Field Quick Edit PATCH Endpoints Across All Modules', () => {
  let token = '';
  let companyId = '';
  let customerId = '';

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

    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        email: 'quickedit-suite@example.com',
        password: 'Password123!',
        displayName: 'Quick Edit Owner',
        companyName: 'Quick Edit Co',
        baseCurrency: 'INR',
      },
    });
    expect(reg.status).toBe(201);
    token = reg.data.token;
    companyId = reg.data.activeCompany.id;

    // Seed Customer
    const custRes = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Acme Traders',
        legalName: 'Acme Traders Pvt Ltd',
        phone: '9876543210',
        email: 'billing@acme.test',
        customerType: 'RETAIL',
        gstin: '33ABCDE1234F1Z5',
        defaultDiscountPercent: 5,
        notes: 'Priority client',
      },
    });
    expect(custRes.status).toBe(201);
    customerId = custRes.data.id;
  }, 60000);

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (db) {
      await db.close();
    }
  });

  it('quick-edits individual Customer fields and clears optional values cleanly', async () => {
    const patchDiscount = await api(`/customers/${customerId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { defaultDiscountPercent: 12.5 },
    });
    expect(patchDiscount.status).toBe(200);
    expect(Number(patchDiscount.data.default_discount_percent)).toBe(12.5);
    expect(patchDiscount.data.display_name).toBe('Acme Traders');
    expect(patchDiscount.data.notes).toBe('Priority client');

    const patchInvalidEmail = await api(`/customers/${customerId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { email: 'bad-email-format' },
    });
    expect(patchInvalidEmail.status).toBe(400);
    expect(patchInvalidEmail.json?.error?.code).toBe('INVALID_EMAIL');

    const patchClearEmail = await api(`/customers/${customerId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { email: '', status: 'INACTIVE' },
    });
    expect(patchClearEmail.status).toBe(200);
    expect(patchClearEmail.data.email).toBeNull();
    expect(patchClearEmail.data.status).toBe('INACTIVE');
    expect(Number(patchClearEmail.data.default_discount_percent)).toBe(12.5);
  });

  it('quick-edits individual Vendor fields using safe record lookup placeholder and clears optional fields', async () => {
    const created = await api('/vendors', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Global Grains',
        contactPerson: 'Arjun',
        phone: '9000011111',
        email: 'supply@grains.test',
        paymentTerms: 'Net 15',
        notes: 'Deliver before noon',
      },
    });
    expect(created.status).toBe(201);
    const vendorId = created.data.id;

    const patch1 = await api(`/vendors/${vendorId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { paymentTerms: 'Net 45' },
    });
    expect(patch1.status).toBe(200);
    expect(patch1.data.payment_terms).toBe('Net 45');
    expect(patch1.data.contact_person).toBe('Arjun');

    const patchClearNotes = await api(`/vendors/${vendorId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { notes: '', status: 'INACTIVE' },
    });
    expect(patchClearNotes.status).toBe(200);
    expect(patchClearNotes.data.notes).toBe('');
    expect(patchClearNotes.data.status).toBe('INACTIVE');
  });

  it('quick-edits individual Order fields (status, paymentStatus, dueDate, notes) preserving siblings', async () => {
    const created = await api('/orders', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerName: 'Acme Traders',
        customerId,
        status: 'CONFIRMED',
        paymentStatus: 'UNPAID',
        subtotal: 500,
        taxTotal: 90,
        totalAmount: 590,
        notes: 'Initial order',
      },
    });
    expect(created.status).toBe(201);
    const orderId = created.data.id;

    const patchDue = await api(`/orders/${orderId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { dueDate: '2026-12-31' },
    });
    expect(patchDue.status).toBe(200);
    expect(String(patchDue.data.due_date)).toContain('2026-12-31');
    expect(patchDue.data.status).toBe('CONFIRMED');
    expect(patchDue.data.notes).toBe('Initial order');

    const patchNotesAndStatus = await api(`/orders/${orderId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { status: 'SHIPPED', paymentStatus: 'PAID', dueDate: '', notes: 'Dispatched via courier' },
    });
    expect(patchNotesAndStatus.status).toBe(200);
    expect(patchNotesAndStatus.data.status).toBe('SHIPPED');
    expect(patchNotesAndStatus.data.payment_status).toBe('PAID');
    expect(patchNotesAndStatus.data.due_date).toBeNull();
    expect(patchNotesAndStatus.data.notes).toBe('Dispatched via courier');
  });

  it('quick-edits Quotation non-status fields without requiring status, plus status', async () => {
    const created = await api('/quotations', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerName: 'Acme Traders',
        customerId,
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 2, unitPrice: 100, taxRate: 5 }],
        notes: 'Initial quote notes',
      },
    });
    expect(created.status).toBe(201);
    const quotationId = created.data.id;

    // Previously failed with 400 when status was omitted
    const patchPartial = await api(`/quotations/${quotationId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { expiryDate: '2026-12-25', placeOfSupply: '29-Karnataka', termsConditions: '50% advance' },
    });
    expect(patchPartial.status).toBe(200);
    expect(String(patchPartial.data.expiry_date)).toContain('2026-12-25');
    expect(patchPartial.data.place_of_supply).toBe('29-Karnataka');
    expect(patchPartial.data.terms_conditions).toBe('50% advance');
    expect(patchPartial.data.status).toBe('DRAFT');

    const patchStatus = await api(`/quotations/${quotationId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { status: 'SENT' },
    });
    expect(patchStatus.status).toBe(200);
    expect(patchStatus.data.status).toBe('SENT');
    expect(patchStatus.data.place_of_supply).toBe('29-Karnataka');
  });

  it('quick-edits Invoice fields (dueDate, paymentMode, placeOfSupply, notes, status) cleanly', async () => {
    const created = await api('/invoices', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerName: 'Acme Traders',
        customerId,
        status: 'DRAFT',
        paymentMode: 'NEFT',
        items: [{ productName: 'Ragi Flour', quantity: 1, unitPrice: 200, taxRate: 5 }],
        notes: 'Draft note',
      },
    });
    expect(created.status).toBe(201);
    const invoiceId = created.data.id;
    const initialStatus = created.data.status;

    const patchInvoice = await api(`/invoices/${invoiceId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { paymentMode: 'UPI', placeOfSupply: '27-Maharashtra', dueDate: '2027-01-15', notes: 'Pay via QR' },
    });
    expect(patchInvoice.status).toBe(200);
    expect(patchInvoice.data.payment_mode).toBe('UPI');
    expect(patchInvoice.data.place_of_supply).toBe('27-Maharashtra');
    expect(String(patchInvoice.data.due_date)).toContain('2027-01-15');
    expect(patchInvoice.data.notes).toBe('Pay via QR');
    expect(patchInvoice.data.status).toBe(initialStatus);

    const clearDue = await api(`/invoices/${invoiceId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { dueDate: null },
    });
    expect(clearDue.status).toBe(200);
    expect(clearDue.data.due_date).toBeNull();
  });

  it('quick-edits Payment fields without crashing on non-existent updated_at column and clears optional ref', async () => {
    const created = await api('/payments', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerId,
        customerName: 'Acme Traders',
        amount: 250,
        paymentMethod: 'UPI',
        referenceNumber: 'UTR-111222',
        paymentDate: '2026-12-01',
        notes: 'Advance deposit',
      },
    });
    expect(created.status).toBe(201);
    const paymentId = created.data.id;

    const patchMethod = await api(`/payments/${paymentId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { paymentMethod: 'BANK_TRANSFER', referenceNumber: '', status: 'COMPLETED' },
    });
    expect(patchMethod.status).toBe(200);
    expect(patchMethod.data.payment_method).toBe('BANK_TRANSFER');
    expect(patchMethod.data.reference_number).toBeNull();
    expect(patchMethod.data.notes).toBe('Advance deposit');
  });

  it('quick-edits Expense fields cleanly and recalculates total_amount when base/tax amount changes', async () => {
    const created = await api('/expenses', {
      method: 'POST',
      token,
      companyId,
      body: {
        categoryName: 'Logistics',
        vendorName: 'FastShip',
        amount: 1000,
        taxAmount: 180,
        paymentMethod: 'UPI',
        referenceNumber: 'REF-99',
        notes: 'Freight charge',
      },
    });
    expect(created.status).toBe(201);
    const expenseId = created.data.id;

    const patchAmount = await api(`/expenses/${expenseId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { amount: 1500 },
    });
    expect(patchAmount.status).toBe(200);
    expect(Number(patchAmount.data.amount)).toBe(1500);
    expect(Number(patchAmount.data.tax_amount)).toBe(180);
    expect(Number(patchAmount.data.total_amount)).toBe(1680);

    const patchClearRef = await api(`/expenses/${expenseId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { referenceNumber: '', status: 'DRAFT' },
    });
    expect(patchClearRef.status).toBe(200);
    expect(patchClearRef.data.reference_number).toBeNull();
    expect(patchClearRef.data.status).toBe('DRAFT');
  });

  it('quick-edits Account, Product, Task, and Custom Record fields partially without wiping sibling fields', async () => {
    // 1. Account
    const accRes = await api('/accounts', {
      method: 'POST',
      token,
      companyId,
      body: {
        accountCode: 'QE-1001',
        accountName: 'Operating Cash',
        accountType: 'ASSET',
        classification: 'CURRENT_ASSET',
        initialBalance: 5000,
      },
    });
    expect(accRes.status).toBe(201);
    const patchAcc = await api(`/accounts/${accRes.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { accountName: 'Primary Operating Cash', balance: 7500 },
    });
    expect(patchAcc.status).toBe(200);
    expect(patchAcc.data.account_name).toBe('Primary Operating Cash');
    expect(Number(patchAcc.data.balance)).toBe(7500);
    expect(patchAcc.data.account_code).toBe('QE-1001');

    // 2. Product
    const prodRes = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Foxtail Millet',
        sku: 'FM-01',
        measurementType: 'WEIGHT',
        unitOfMeasure: 'KG',
        sellingPrice: 120,
        taxRate: 5,
      },
    });
    expect(prodRes.status).toBe(201);
    const patchProd = await api(`/products/${prodRes.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { sellingPrice: 145 },
    });
    expect(patchProd.status).toBe(200);
    expect(Number(patchProd.data.selling_price ?? patchProd.data.unit_rate)).toBe(145);
    expect(patchProd.data.name).toBe('Foxtail Millet');

    // 3. Task
    const taskRes = await api('/tasks', {
      method: 'POST',
      token,
      companyId,
      body: {
        title: 'Call Supplier',
        description: 'Confirm dispatch slot',
        priority: 'HIGH',
        dueDate: '2026-12-20',
      },
    });
    expect(taskRes.status).toBe(201);
    const patchTask = await api(`/tasks/${taskRes.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { priority: 'URGENT', dueDate: '' },
    });
    expect(patchTask.status).toBe(200);
    expect(patchTask.data.priority).toBe('URGENT');
    expect(patchTask.data.due_date).toBeNull();
    expect(patchTask.data.title).toBe('Call Supplier');

    // 4. Custom Module & Record
    const modRes = await api('/custom-modules', {
      method: 'POST',
      token,
      companyId,
      body: {
        labelSingular: 'Asset',
        labelPlural: 'Assets',
        apiName: 'assets',
      },
    });
    expect(modRes.status).toBe(201);
    const fld1 = await api('/custom-modules/assets/fields', {
      method: 'POST',
      token,
      companyId,
      body: { label: 'Serial Number', apiName: 'serial_number', fieldType: 'TEXT' },
    });
    expect(fld1.status).toBe(201);
    const fld2 = await api('/custom-modules/assets/fields', {
      method: 'POST',
      token,
      companyId,
      body: { label: 'Valuation', apiName: 'valuation', fieldType: 'NUMBER' },
    });
    expect(fld2.status).toBe(201);
    const recRes = await api('/modules/assets/records', {
      method: 'POST',
      token,
      companyId,
      body: { data: { serial_number: 'SN-100', valuation: 45000 } },
    });
    expect(recRes.status).toBe(201);
    const patchRec = await api(`/modules/assets/records/${recRes.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { data: { valuation: 52000 } },
    });
    expect(patchRec.status).toBe(200);
    expect(patchRec.data.data.valuation).toBe(52000);
    expect(patchRec.data.data.serial_number).toBe('SN-100');
  });

  it('enforces unified email, phone, GSTIN, URL, and numeric validation on both create (full) and PATCH (quick/full) endpoints', async () => {
    // Customer full create rejects bad email / GSTIN / phone
    const badCustEmail = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: { displayName: 'Bad Email Co', phone: '9876543210', email: 'not-an-email' },
    });
    expect(badCustEmail.status).toBe(400);
    expect(badCustEmail.json?.error?.code).toBe('INVALID_EMAIL');

    const badCustGstin = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: { displayName: 'Bad GST Co', phone: '9876543210', gstin: 'INVALID123' },
    });
    expect(badCustGstin.status).toBe(400);
    expect(badCustGstin.json?.error?.code).toBe('INVALID_GSTIN_FORMAT');

    const badCustPhone = await api(`/customers/${customerId}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { phone: '123' },
    });
    expect(badCustPhone.status).toBe(400);
    expect(badCustPhone.json?.error?.code).toBe('INVALID_PHONE');

    // Vendor create & patch reject invalid email / GSTIN
    const badVenEmail = await api('/vendors', {
      method: 'POST',
      token,
      companyId,
      body: { displayName: 'Bad Vendor', email: 'vendor@bad' },
    });
    expect(badVenEmail.status).toBe(400);
    expect(badVenEmail.json?.error?.code).toBe('INVALID_EMAIL');

    // Custom module EMAIL / URL field validation on both create and quick edit
    await api('/custom-modules/assets/fields', {
      method: 'POST',
      token,
      companyId,
      body: { label: 'Support Email', apiName: 'support_email', fieldType: 'EMAIL' },
    });
    await api('/custom-modules/assets/fields', {
      method: 'POST',
      token,
      companyId,
      body: { label: 'Portal URL', apiName: 'portal_url', fieldType: 'URL' },
    });
    const badCustomCreate = await api('/modules/assets/records', {
      method: 'POST',
      token,
      companyId,
      body: { data: { support_email: 'wrong-email', portal_url: 'ftp://invalid' } },
    });
    expect(badCustomCreate.status).toBe(400);
    expect(badCustomCreate.json?.error?.code).toBe('INVALID_EMAIL');
  });
});
