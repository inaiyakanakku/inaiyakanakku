import crypto from 'crypto';
import { allocateOrgRecordId, generatePublicId } from './idAllocator.js';

export const SYSTEM_CHART_OF_ACCOUNTS = [
  { code: '1000', name: 'Cash & Bank', type: 'ASSET', classification: 'CASH_AND_BANK', role: 'CASH_BANK' },
  { code: '1100', name: 'Accounts Receivable', type: 'ASSET', classification: 'RECEIVABLE', role: 'ACCOUNTS_RECEIVABLE' },
  { code: '1310', name: 'Input CGST Receivable', type: 'ASSET', classification: 'GST_ITC', role: 'INPUT_CGST' },
  { code: '1320', name: 'Input SGST Receivable', type: 'ASSET', classification: 'GST_ITC', role: 'INPUT_SGST' },
  { code: '1330', name: 'Input IGST Receivable', type: 'ASSET', classification: 'GST_ITC', role: 'INPUT_IGST' },
  { code: '1400', name: 'Inventory Asset', type: 'ASSET', classification: 'INVENTORY', role: 'INVENTORY_ASSET' },
  { code: '2100', name: 'Accounts Payable', type: 'LIABILITY', classification: 'PAYABLE', role: 'ACCOUNTS_PAYABLE' },
  { code: '2210', name: 'Output CGST Payable', type: 'LIABILITY', classification: 'GST_PAYABLE', role: 'OUTPUT_CGST' },
  { code: '2220', name: 'Output SGST Payable', type: 'LIABILITY', classification: 'GST_PAYABLE', role: 'OUTPUT_SGST' },
  { code: '2230', name: 'Output IGST Payable', type: 'LIABILITY', classification: 'GST_PAYABLE', role: 'OUTPUT_IGST' },
  { code: '3000', name: 'Owner Equity / Capital', type: 'EQUITY', classification: 'EQUITY', role: 'OWNERS_EQUITY' },
  { code: '4000', name: 'Sales Revenue', type: 'REVENUE', classification: 'OPERATING_REVENUE', role: 'SALES_REVENUE' },
  { code: '5000', name: 'Purchases & Cost of Goods', type: 'EXPENSE', classification: 'COGS', role: 'PURCHASES_COGS' },
  { code: '5100', name: 'Operating Expenses', type: 'EXPENSE', classification: 'OPERATING_EXPENSE', role: 'OPERATING_EXPENSE' },
];

const DEBIT_NORMAL_TYPES = new Set(['ASSET', 'EXPENSE']);

function roundMoney(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

/**
 * Ensures standard system Chart of Accounts rows exist for a tenant without colliding with custom user codes.
 * Returns a Map keyed by `system_role`.
 */
export async function ensureDefaultChartOfAccounts(db, companyId) {
  if (!db || !companyId) return new Map();

  const existingRes = await db.query(
    `SELECT * FROM accounts WHERE company_id = $1 AND deleted_at IS NULL;`,
    [companyId]
  );
  const byCode = new Map(existingRes.rows.map((r) => [String(r.account_code).trim(), r]));
  const byRole = new Map(
    existingRes.rows.filter((r) => r.system_role).map((r) => [String(r.system_role).trim(), r])
  );

  for (const def of SYSTEM_CHART_OF_ACCOUNTS) {
    if (byRole.has(def.role)) continue;

    const existingCode = byCode.get(def.code);
    if (existingCode) {
      const upd = await db.query(
        `UPDATE accounts SET system_role = $1, updated_at = now() WHERE id = $2 RETURNING *;`,
        [def.role, existingCode.id]
      );
      if (upd.rows[0]) {
        byRole.set(def.role, upd.rows[0]);
      }
      continue;
    }

    const publicId = generatePublicId();
    const orgRecordId = await allocateOrgRecordId(companyId, 'accounts', db);
    const ins = await db.query(
      `INSERT INTO accounts (
        company_id, account_code, account_name, account_type, classification,
        balance, currency, status, system_role, public_id, org_record_id
      ) VALUES ($1, $2, $3, $4, $5, 0.00, 'INR', 'ACTIVE', $6, $7, $8)
      ON CONFLICT (company_id, account_code) DO UPDATE
        SET system_role = COALESCE(accounts.system_role, EXCLUDED.system_role)
      RETURNING *;`,
      [companyId, def.code, def.name, def.type, def.classification, def.role, publicId, orgRecordId]
    );
    if (ins.rows[0]) {
      byRole.set(def.role, ins.rows[0]);
      byCode.set(def.code, ins.rows[0]);
    }
  }

  return byRole;
}

/**
 * Validates and posts a strictly balanced double-entry journal entry, updating every touched account's balance.
 */
export async function postJournalEntry(
  db,
  {
    companyId,
    entryDate = null,
    sourceType = 'MANUAL',
    sourceId = null,
    description = '',
    lines = [],
    createdByUserId = null,
  }
) {
  const cleanLines = (Array.isArray(lines) ? lines : [])
    .map((ln) => ({
      accountId: String(ln.accountId || '').trim(),
      debit: roundMoney(ln.debit || 0),
      credit: roundMoney(ln.credit || 0),
      memo: String(ln.memo || '').trim(),
    }))
    .filter((ln) => ln.accountId && (ln.debit > 0 || ln.credit > 0));

  if (cleanLines.length < 2) {
    const err = new Error('A journal entry requires at least 2 non-zero lines.');
    err.statusCode = 400;
    err.code = 'INVALID_JOURNAL_LINES';
    throw err;
  }

  for (const ln of cleanLines) {
    if (ln.debit > 0 && ln.credit > 0) {
      const err = new Error('A journal line cannot have both a non-zero debit and credit.');
      err.statusCode = 400;
      err.code = 'INVALID_JOURNAL_LINE';
      throw err;
    }
  }

  const totalDebit = roundMoney(cleanLines.reduce((acc, ln) => acc + ln.debit, 0));
  const totalCredit = roundMoney(cleanLines.reduce((acc, ln) => acc + ln.credit, 0));
  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) >= 0.01) {
    const err = new Error(
      `Journal entry is out of balance (Debit ₹${totalDebit.toFixed(2)} vs Credit ₹${totalCredit.toFixed(2)}).`
    );
    err.statusCode = 400;
    err.code = 'UNBALANCED_JOURNAL_ENTRY';
    throw err;
  }

  const accountIds = Array.from(new Set(cleanLines.map((ln) => String(ln.accountId))));
  const acctRes = await db.query(
    `SELECT * FROM accounts
     WHERE company_id = $1
       AND (id::text = ANY($2::text[]) OR public_id::text = ANY($2::text[]) OR org_record_id::text = ANY($2::text[]))
       AND deleted_at IS NULL;`,
    [companyId, accountIds]
  );
  const acctMap = new Map();
  for (const a of acctRes.rows) {
    acctMap.set(String(a.id), a);
    if (a.public_id) acctMap.set(String(a.public_id), a);
    if (a.org_record_id != null) acctMap.set(String(a.org_record_id), a);
  }
  for (const id of accountIds) {
    if (!acctMap.has(id)) {
      const err = new Error(`Ledger account ${id} not found.`);
      err.statusCode = 400;
      err.code = 'ACCOUNT_NOT_FOUND';
      throw err;
    }
  }

  const entryNumber = `JE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const jeRes = await db.query(
    `INSERT INTO journal_entries (
      company_id, entry_number, entry_date, source_type, source_id,
      description, total_debit, total_credit, status, created_by_user_id
    ) VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4, $5, $6, $7, $8, 'POSTED', $9)
    RETURNING *;`,
    [
      companyId,
      entryNumber,
      entryDate || null,
      String(sourceType || 'MANUAL').toUpperCase(),
      sourceId ? String(sourceId) : null,
      String(description || '').trim(),
      totalDebit,
      totalCredit,
      createdByUserId || null,
    ]
  );
  const entry = jeRes.rows[0];

  const insertedLines = [];
  for (const ln of cleanLines) {
    const acct = acctMap.get(ln.accountId);
    const lineIns = await db.query(
      `INSERT INTO journal_lines (
        company_id, journal_entry_id, account_id, account_code, account_name, debit, credit, memo
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *;`,
      [companyId, entry.id, acct.id, acct.account_code, acct.account_name, ln.debit, ln.credit, ln.memo || null]
    );
    insertedLines.push(lineIns.rows[0]);

    const delta = DEBIT_NORMAL_TYPES.has(acct.account_type)
      ? roundMoney(ln.debit - ln.credit)
      : roundMoney(ln.credit - ln.debit);

    await db.query(
      `UPDATE accounts SET balance = COALESCE(balance, 0) + $1, updated_at = now() WHERE id = $2 AND company_id = $3;`,
      [delta, acct.id, companyId]
    );
  }

  return { entry, lines: insertedLines };
}

/**
 * Posts balanced purchase bill journal entries (Dr Purchases/Inventory + Dr Input GST, Cr Accounts Payable).
 */
export async function postPurchaseBillJournal(db, { companyId, bill, userId = null }) {
  if (!bill || bill.status === 'DRAFT' || bill.status === 'CANCELLED') return null;
  const grandTotal = roundMoney(bill.grand_total);
  if (grandTotal <= 0) return null;

  const roleMap = await ensureDefaultChartOfAccounts(db, companyId);
  const apAccount = roleMap.get('ACCOUNTS_PAYABLE');
  const purchaseAccount = roleMap.get('PURCHASES_COGS') || roleMap.get('INVENTORY_ASSET');
  const inputCgst = roleMap.get('INPUT_CGST');
  const inputSgst = roleMap.get('INPUT_SGST');
  const inputIgst = roleMap.get('INPUT_IGST');

  if (!apAccount || !purchaseAccount) return null;

  const cgst = bill.is_itc_eligible ? roundMoney(bill.cgst_total) : 0;
  const sgst = bill.is_itc_eligible ? roundMoney(bill.sgst_total) : 0;
  const igst = bill.is_itc_eligible ? roundMoney(bill.igst_total) : 0;
  const nonItcTax = bill.is_itc_eligible ? 0 : roundMoney(bill.tax_total);

  // Debit sum matches grandTotal cleanly (including round-off on purchase expense line)
  const debitBase = roundMoney(grandTotal - cgst - sgst - igst);
  const lines = [
    {
      accountId: purchaseAccount.id,
      debit: debitBase > 0 ? debitBase : roundMoney(Number(bill.subtotal || 0) + nonItcTax),
      credit: 0,
      memo: `Purchase Bill ${bill.bill_number} - ${bill.vendor_name}`,
    },
  ];

  if (cgst > 0 && inputCgst) {
    lines.push({ accountId: inputCgst.id, debit: cgst, credit: 0, memo: `Input CGST (${bill.bill_number})` });
  }
  if (sgst > 0 && inputSgst) {
    lines.push({ accountId: inputSgst.id, debit: sgst, credit: 0, memo: `Input SGST (${bill.bill_number})` });
  }
  if (igst > 0 && inputIgst) {
    lines.push({ accountId: inputIgst.id, debit: igst, credit: 0, memo: `Input IGST (${bill.bill_number})` });
  }

  // Ensure exact balance if any rounding diff occurred on missing GST account
  const totalDr = roundMoney(lines.reduce((s, l) => s + l.debit, 0));
  if (Math.abs(totalDr - grandTotal) >= 0.01) {
    lines[0].debit = roundMoney(lines[0].debit + (grandTotal - totalDr));
  }

  lines.push({
    accountId: apAccount.id,
    debit: 0,
    credit: grandTotal,
    memo: `Payable to ${bill.vendor_name} (${bill.bill_number})`,
  });

  return postJournalEntry(db, {
    companyId,
    entryDate: bill.bill_date,
    sourceType: 'PURCHASE_BILL',
    sourceId: bill.id,
    description: `Purchase Bill ${bill.bill_number} from ${bill.vendor_name}`,
    lines,
    createdByUserId: userId,
  });
}

/**
 * Posts balanced vendor payment journal entry (Dr Accounts Payable, Cr Cash & Bank).
 */
export async function postVendorPaymentJournal(db, { companyId, vendorPayment, userId = null }) {
  const amt = roundMoney(vendorPayment?.amount);
  if (!vendorPayment || amt <= 0) return null;

  const roleMap = await ensureDefaultChartOfAccounts(db, companyId);
  const apAccount = roleMap.get('ACCOUNTS_PAYABLE');
  const bankAccount = vendorPayment.payment_account_id
    ? { id: vendorPayment.payment_account_id }
    : roleMap.get('CASH_BANK');

  if (!apAccount || !bankAccount) return null;

  return postJournalEntry(db, {
    companyId,
    entryDate: vendorPayment.payment_date,
    sourceType: 'VENDOR_PAYMENT',
    sourceId: vendorPayment.id,
    description: `Vendor payment ${vendorPayment.payment_number} to ${vendorPayment.vendor_name}`,
    lines: [
      {
        accountId: apAccount.id,
        debit: amt,
        credit: 0,
        memo: `Settlement to ${vendorPayment.vendor_name}`,
      },
      {
        accountId: bankAccount.id,
        debit: 0,
        credit: amt,
        memo: `${vendorPayment.payment_method} (${vendorPayment.payment_number})`,
      },
    ],
    createdByUserId: userId,
  });
}

/**
 * Computes Trial Balance across all active accounts from posted journal lines + opening balances.
 */
export async function getTrialBalance(db, companyId, { startDate = null, endDate = null } = {}) {
  await ensureDefaultChartOfAccounts(db, companyId);

  const params = [companyId];
  let dateClause = '';
  if (startDate) {
    params.push(startDate);
    dateClause += ` AND je.entry_date >= $${params.length}::date`;
  }
  if (endDate) {
    params.push(endDate);
    dateClause += ` AND je.entry_date <= $${params.length}::date`;
  }

  const res = await db.query(
    `SELECT
       a.id,
       a.account_code,
       a.account_name,
       a.account_type,
       a.classification,
       a.balance AS current_balance,
       COALESCE(SUM(jl.debit), 0) AS period_debit,
       COALESCE(SUM(jl.credit), 0) AS period_credit
     FROM accounts a
     LEFT JOIN journal_lines jl ON jl.account_id = a.id AND jl.company_id = a.company_id
     LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'POSTED' ${dateClause}
     WHERE a.company_id = $1 AND a.deleted_at IS NULL AND a.status = 'ACTIVE'
     GROUP BY a.id, a.account_code, a.account_name, a.account_type, a.classification, a.balance
     ORDER BY a.account_code ASC;`,
    params
  );

  const rows = res.rows.map((r) => {
    const netBalance = roundMoney(r.current_balance);
    const isDebitNormal = DEBIT_NORMAL_TYPES.has(r.account_type);
    const debitBalance = isDebitNormal ? Math.max(0, netBalance) : Math.max(0, -netBalance);
    const creditBalance = !isDebitNormal ? Math.max(0, netBalance) : Math.max(0, -netBalance);
    return {
      ...r,
      current_balance: netBalance,
      period_debit: roundMoney(r.period_debit),
      period_credit: roundMoney(r.period_credit),
      debit_balance: roundMoney(debitBalance),
      credit_balance: roundMoney(creditBalance),
    };
  });

  const totalPeriodDebit = roundMoney(rows.reduce((s, r) => s + r.period_debit, 0));
  const totalPeriodCredit = roundMoney(rows.reduce((s, r) => s + r.period_credit, 0));
  const totalDebitBalance = roundMoney(rows.reduce((s, r) => s + r.debit_balance, 0));
  const totalCreditBalance = roundMoney(rows.reduce((s, r) => s + r.credit_balance, 0));

  return {
    rows,
    totalPeriodDebit,
    totalPeriodCredit,
    totalDebitBalance,
    totalCreditBalance,
    isBalanced: Math.abs(totalPeriodDebit - totalPeriodCredit) < 0.01,
  };
}
