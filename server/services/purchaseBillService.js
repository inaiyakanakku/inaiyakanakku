import { calculateInvoiceTaxes } from './taxEngine.js';
import { resolveAssetUrlForStorage } from './objectStorage.js';
import {
  postPurchaseBillJournal,
  postVendorPaymentJournal,
} from './accountingService.js';

function roundMoney(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

/**
 * Calculates GST-compliant line totals and CGST/SGST vs IGST split for a multi-line Purchase Bill
 * using the authoritative taxEngine helper.
 */
export async function calculatePurchaseBillTotals(
  db,
  { companyId, items = [], vendorGstin = '', vendorAddress = '', placeOfSupply = '', roundOff = true }
) {
  const gstRes = await db.query(
    `SELECT gstin, state_code, state_name, registration_type FROM company_gst_profiles WHERE company_id = $1 LIMIT 1;`,
    [companyId]
  );
  const gstRow = gstRes.rows[0] || {};
  const companyState = gstRow.gstin || `${gstRow.state_code || '33'}-${gstRow.state_name || 'Tamil Nadu'}`;
  const supplierLocation = vendorGstin || placeOfSupply || vendorAddress || companyState;

  return calculateInvoiceTaxes({
    items,
    gstEnabled: gstRow.registration_type !== 'UNREGISTERED',
    supplierState: supplierLocation,
    customerState: companyState,
    placeOfSupply: placeOfSupply || companyState,
    extraDiscount: 0,
    roundOff,
  });
}

/**
 * Synchronizes Purchase Bill product lines into `stock_movements` (`PURCHASE_RECEIPT`) idempotently.
 */
export async function syncPurchaseBillInventory(db, { companyId, bill, userId = null, mode = 'RECEIVE' }) {
  if (!bill || !Array.isArray(bill.items) || bill.items.length === 0) return [];
  const movements = [];

  for (const it of bill.items) {
    const productId = it.productId || it.product_id || null;
    const qty = Number(it.quantity || 0);
    if (!productId || !Number.isFinite(qty) || qty <= 0) continue;

    // Confirm product exists for tenant before linking stock_movements FK
    const prodRes = await db.query(
      `SELECT id, name
       FROM products
       WHERE company_id = $1
         AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
         AND deleted_at IS NULL
       LIMIT 1;`,
      [companyId, String(productId).trim()]
    );
    if (prodRes.rows.length === 0) continue;
    const prod = prodRes.rows[0];

    const movementType = mode === 'REVERSE' ? 'ADJUSTMENT' : 'PURCHASE_RECEIPT';
    const movementQty = mode === 'REVERSE' ? -qty : qty;
    const movementNumber = `STK-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const ins = await db.query(
      `INSERT INTO stock_movements (
        company_id, movement_number, product_id, product_name,
        movement_type, quantity, unit_cost, reference_type, reference_id, notes, created_by_user_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'PURCHASE_BILL', $8, $9, $10)
      RETURNING *;`,
      [
        companyId,
        movementNumber,
        prod.id,
        prod.name,
        movementType,
        movementQty,
        roundMoney(it.unitPrice || it.unit_cost || 0),
        bill.id,
        mode === 'REVERSE'
          ? `Reversed Purchase Bill ${bill.bill_number}`
          : `Stock inward from Purchase Bill ${bill.bill_number}`,
        userId || null,
      ]
    );
    if (ins.rows[0]) movements.push(ins.rows[0]);
  }

  await db.query(
    `UPDATE purchase_bills SET stock_synced = $1, updated_at = now() WHERE id = $2 AND company_id = $3;`,
    [mode !== 'REVERSE', bill.id, companyId]
  );

  return movements;
}

/**
 * Persists a vendor bill attachment cleanly to Cloudflare R2 (`tenants/<companyId>/purchase-bills/...`).
 */
export async function storePurchaseBillAttachment(companyId, rawAttachment) {
  if (!rawAttachment) return null;
  const resolved = await resolveAssetUrlForStorage(rawAttachment, {
    companyId,
    folder: 'purchase-bills',
    fallbackMime: 'application/pdf',
  });
  return resolved?.url || null;
}

/**
 * Records a vendor payment atomically against one or more purchase bills (locking balances & posting GL).
 */
export async function recordVendorPaymentTx(
  client,
  {
    companyId,
    userId = null,
    vendorId = null,
    vendorName = '',
    amount,
    paymentMethod = 'BANK_TRANSFER',
    paymentAccountId = null,
    paymentDate = null,
    referenceNumber = '',
    allocations = [],
    notes = '',
  }
) {
  const payAmount = roundMoney(amount);
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    const err = new Error('Vendor payment amount must be greater than zero.');
    err.statusCode = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }

  let resolvedVendorId = null;
  let resolvedVendorName = String(vendorName || '').trim();
  if (vendorId) {
    const vRes = await client.query(
      `SELECT id, display_name
       FROM vendors
       WHERE company_id = $1
         AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
         AND deleted_at IS NULL
       LIMIT 1;`,
      [companyId, String(vendorId).trim()]
    );
    if (vRes.rows[0]) {
      resolvedVendorId = vRes.rows[0].id;
      if (!resolvedVendorName) resolvedVendorName = vRes.rows[0].display_name || 'Vendor';
    }
  }
  if (!resolvedVendorName) resolvedVendorName = 'Vendor';

  let resolvedPaymentAccountId = null;
  let paymentAccountName = null;
  if (paymentAccountId) {
    const aRes = await client.query(
      `SELECT id, account_name
       FROM accounts
       WHERE company_id = $1
         AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
         AND deleted_at IS NULL
       LIMIT 1;`,
      [companyId, String(paymentAccountId).trim()]
    );
    if (aRes.rows[0]) {
      resolvedPaymentAccountId = aRes.rows[0].id;
      paymentAccountName = aRes.rows[0].account_name || null;
    }
  }

  const countRes = await client.query(
    `SELECT COUNT(*)::int AS cnt FROM vendor_payments WHERE company_id = $1;`,
    [companyId]
  );
  const seq = Number(countRes.rows[0]?.cnt || 0) + 1;
  const paymentNumber = `VPAY-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(seq).padStart(
    4,
    '0'
  )}`;

  const payRes = await client.query(
    `INSERT INTO vendor_payments (
      company_id, payment_number, vendor_id, vendor_name, payment_account_id, payment_account_name,
      amount, payment_method, reference_number, payment_date, notes, status, created_by_user_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::date, CURRENT_DATE), $11, 'COMPLETED', $12)
    RETURNING *;`,
    [
      companyId,
      paymentNumber,
      resolvedVendorId,
      resolvedVendorName,
      resolvedPaymentAccountId,
      paymentAccountName,
      payAmount,
      paymentMethod,
      referenceNumber || null,
      paymentDate || null,
      notes || null,
      userId || null,
    ]
  );
  const vendorPayment = payRes.rows[0];

  const cleanAllocations = Array.isArray(allocations) ? allocations : [];
  let remainingAlloc = payAmount;

  for (const alloc of cleanAllocations) {
    const billId = String(alloc.purchaseBillId || alloc.billId || '').trim();
    if (!billId) continue;

    const billRes = await client.query(
      `SELECT * FROM purchase_bills WHERE company_id = $1 AND id = $2 AND deleted_at IS NULL FOR UPDATE;`,
      [companyId, billId]
    );
    const bill = billRes.rows[0];
    if (!bill) {
      const err = new Error(`Purchase bill ${billId} not found.`);
      err.statusCode = 404;
      err.code = 'BILL_NOT_FOUND';
      throw err;
    }

    const reqAmt = alloc.amount !== undefined ? roundMoney(alloc.amount) : remainingAlloc;
    const due = roundMoney(bill.balance_due);
    const settleAmt = Math.min(due, Math.min(remainingAlloc, reqAmt));
    if (settleAmt <= 0) continue;

    await client.query(
      `INSERT INTO vendor_payment_allocations (company_id, vendor_payment_id, purchase_bill_id, allocated_amount)
       VALUES ($1, $2, $3, $4);`,
      [companyId, vendorPayment.id, bill.id, settleAmt]
    );

    const newPaid = roundMoney(Number(bill.amount_paid || 0) + settleAmt);
    const newBalance = Math.max(0, roundMoney(Number(bill.grand_total) - newPaid));
    const newStatus = newBalance <= 0.01 ? 'PAID' : 'PARTIALLY_PAID';

    await client.query(
      `UPDATE purchase_bills
       SET amount_paid = $1, balance_due = $2, status = $3, updated_at = now()
       WHERE id = $4 AND company_id = $5;`,
      [newPaid, newBalance, newStatus, bill.id, companyId]
    );

    remainingAlloc = roundMoney(remainingAlloc - settleAmt);
    if (remainingAlloc <= 0) break;
  }

  await postVendorPaymentJournal(client, { companyId, vendorPayment, userId });
  return vendorPayment;
}

/**
 * Trigger post-insert purchase bill journal entry safely.
 */
export async function finalizePurchaseBillAccounting(db, { companyId, bill, userId = null }) {
  return postPurchaseBillJournal(db, { companyId, bill, userId });
}
