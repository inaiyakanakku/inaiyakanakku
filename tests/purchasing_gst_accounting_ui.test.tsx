// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PurchaseBillsPanel } from '../src/components/common/PurchaseBillsPanel';
import { AccountsLedgerPanel } from '../src/components/common/AccountsLedgerPanel';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function makeJsonResponse(data: any, ok = true) {
  return Promise.resolve({
    ok,
    status: ok ? 200 : 500,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
  });
}

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('Purchasing & Accounting UI Mount Stability & Interaction', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('1. PurchaseBillsPanel stays stable across parent re-renders and renders summary + rows', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/purchase-bills')) {
        return makeJsonResponse({
          data: [
            {
              id: 'bill-1',
              bill_number: 'PB-0001',
              vendor_name: 'Kaveri Packaging Supplies',
              vendor_gstin: '33AABCK9999M1Z2',
              vendor_invoice_number: 'KAV-100',
              bill_date: '2026-10-16',
              due_date: '2026-10-31',
              subtotal: 2000,
              tax_amount: 360,
              cgst_amount: 180,
              sgst_amount: 180,
              igst_amount: 0,
              total_amount: 2360,
              amount_paid: 0,
              balance_due: 2360,
              is_itc_eligible: true,
              reverse_charge: false,
              status: 'OPEN',
            },
          ],
          summary: {
            total_bills: 1,
            total_billed: 2360,
            total_payable: 2360,
            total_eligible_itc: 360,
            overdue_count: 0,
          },
        });
      }
      return makeJsonResponse({ data: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    let rerenderParent!: () => void;
    function Harness() {
      const [tick, setTick] = useState(0);
      rerenderParent = () => setTick((t) => t + 1);
      return (
        <div data-tick={tick}>
          <PurchaseBillsPanel
            token="tok"
            companyId="comp-1"
            onChanged={() => {}}
          />
        </div>
      );
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    const initialCalls = fetchSpy.mock.calls.length;
    expect(container.textContent).toContain('PB-0001');
    expect(container.textContent).toContain('Kaveri Packaging Supplies');
    expect(container.textContent).toContain('Eligible');

    await act(async () => {
      rerenderParent();
      await flushMicrotasks();
      rerenderParent();
      await flushMicrotasks();
    });

    expect(fetchSpy.mock.calls.length).toBe(initialCalls);
  });

  it('2. AccountsLedgerPanel renders balanced Trial Balance and stable fetches across re-renders', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/ledger/trial-balance')) {
        return makeJsonResponse({
          data: {
            rows: [
              {
                id: 'acc-1',
                account_code: '1010',
                account_name: 'Cash & Bank',
                account_type: 'ASSET',
                current_balance: 5000,
                period_debit: 5000,
                period_credit: 0,
                debit_balance: 5000,
                credit_balance: 0,
              },
              {
                id: 'acc-2',
                account_code: '2010',
                account_name: 'Accounts Payable',
                account_type: 'LIABILITY',
                current_balance: 5000,
                period_debit: 0,
                period_credit: 5000,
                debit_balance: 0,
                credit_balance: 5000,
              },
            ],
            totalPeriodDebit: 5000,
            totalPeriodCredit: 5000,
            totalDebitBalance: 5000,
            totalCreditBalance: 5000,
            isBalanced: true,
          },
        });
      }
      return makeJsonResponse({ data: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    let rerenderParent!: () => void;
    function Harness() {
      const [tick, setTick] = useState(0);
      rerenderParent = () => setTick((t) => t + 1);
      return (
        <div data-tick={tick}>
          <AccountsLedgerPanel
            token="tok"
            companyId="comp-1"
            mode="trial_balance"
            onAccountBalanceUpdated={() => {}}
          />
        </div>
      );
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    const initialCalls = fetchSpy.mock.calls.length;
    expect(container.textContent).toContain('Period Balanced');
    expect(container.textContent).toContain('Cash & Bank');
    expect(container.textContent).toContain('Accounts Payable');

    await act(async () => {
      rerenderParent();
      await flushMicrotasks();
    });

    expect(fetchSpy.mock.calls.length).toBe(initialCalls);
  });
});
