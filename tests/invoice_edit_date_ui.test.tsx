// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CreateInvoiceView } from '../src/components/views/CreateInvoiceView';
import { QuickEditField } from '../src/components/common/QuickEditField';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks() {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

describe('CreateInvoiceView & QuickEditField Invoice Date Edit Persistence', () => {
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

  it('sends updated issueDate on PUT when editing Invoice Date in CreateInvoiceView', async () => {
    let putBody: any = null;
    let putUrl = '';
    const onUpdated = vi.fn();

    const fetchSpy = vi.fn((url: string, init?: RequestInit) => {
      if (url.startsWith('/api/v1/invoices/inv-edit-1') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              data: {
                id: 'inv-edit-1',
                invoice_number: 'AKMS - 266',
                customer_id: 'cust-1',
                customer_name: 'Mr. Subramaniyan',
                place_of_supply: '33-Tamil Nadu',
                issue_date: '2026-12-15T00:00:00.000Z',
                due_date: '2026-12-18T00:00:00.000Z',
                items: [
                  {
                    id: 'item-1',
                    productName: 'Varagu Thenkuzhal',
                    quantity: 1,
                    unit: 'KG',
                    unitPrice: 600,
                    taxRate: 5,
                    isTaxInclusive: true,
                    discountPercent: 0,
                    total: 600,
                  },
                ],
              },
            }),
        });
      }
      if (url === '/api/v1/invoices/inv-edit-1' && init?.method === 'PUT') {
        putUrl = url;
        putBody = JSON.parse(String(init.body || '{}'));
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              data: {
                id: 'inv-edit-1',
                invoice_number: 'AKMS - 266',
                customer_name: 'Mr. Subramaniyan',
                issue_date: `${putBody.issueDate}T00:00:00.000Z`,
                due_date: `${putBody.dueDate}T00:00:00.000Z`,
              },
            }),
        });
      }
      if (url.includes('/api/v1/customers')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      if (url.includes('/api/v1/products')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      if (url.includes('/api/v1/accounts')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      if (url.includes('/api/v1/signatures')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      if (url.includes('/api/v1/users/sales-persons')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      if (url.includes('/api/v1/companies/') && url.includes('/settings/payment_methods')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: {} }) });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const initialInvoice = {
      id: 'inv-edit-1',
      invoice_number: 'AKMS - 266',
      customer_id: 'cust-1',
      customer_name: 'Mr. Subramaniyan',
      place_of_supply: '33-Tamil Nadu',
      issue_date: '2026-12-15T00:00:00.000Z',
      due_date: '2026-12-18T00:00:00.000Z',
      items: [
        {
          id: 'item-1',
          productName: 'Varagu Thenkuzhal',
          quantity: 1,
          unit: 'KG',
          unitPrice: 600,
          taxRate: 5,
          isTaxInclusive: true,
          discountPercent: 0,
          total: 600,
        },
      ],
    };

    await act(async () => {
      root.render(
        <CreateInvoiceView
          token="test-token"
          companyId="comp-1"
          companyName="AK MILLET SNACKS"
          isGstRegistered={true}
          initialInvoice={initialInvoice}
          onBack={() => {}}
          onUpdated={onUpdated}
        />
      );
      await flushMicrotasks();
    });

    // Click the Invoice Date DatePicker trigger button
    const dateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('15/12/2026')
    ) as HTMLButtonElement | undefined;
    expect(dateBtn).toBeDefined();

    await act(async () => {
      dateBtn!.click();
      await flushMicrotasks();
    });

    // Click day 10 in the opened calendar dialog
    const dialog = container.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).not.toBeNull();
    const day10Btn = Array.from(dialog!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '10'
    ) as HTMLButtonElement | undefined;
    expect(day10Btn).toBeDefined();

    await act(async () => {
      day10Btn!.click();
      await flushMicrotasks();
    });

    // Trigger button should now reflect 10/12/2026
    const updatedDateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('10/12/2026')
    );
    expect(updatedDateBtn).toBeDefined();

    // Click "Update Invoice →"
    const updateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Update Invoice')
    ) as HTMLButtonElement | undefined;
    expect(updateBtn).toBeDefined();

    await act(async () => {
      updateBtn!.click();
      await flushMicrotasks();
    });

    expect(putUrl).toBe('/api/v1/invoices/inv-edit-1');
    expect(putBody?.issueDate).toBe('2026-12-10');
    expect(putBody?.dueDate).toBe('2026-12-18');
    expect(onUpdated).toHaveBeenCalledTimes(1);
    expect(onUpdated.mock.calls[0][0].issue_date).toContain('2026-12-10');
  });

  it('QuickEditField saves edited Issue Date cleanly', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await act(async () => {
      root.render(
        <QuickEditField
          label="Issue Date"
          type="date"
          clearable={false}
          value="2026-12-15T00:00:00.000Z"
          displayValue="15/12/2026"
          onSave={onSave}
        />
      );
      await flushMicrotasks();
    });

    const trigger = container.querySelector('button[aria-label="Quick edit Issue Date"]') as HTMLButtonElement;
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger.click();
      await flushMicrotasks();
    });

    const pickerBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('15/12/2026')
    ) as HTMLButtonElement;
    expect(pickerBtn).toBeDefined();

    await act(async () => {
      pickerBtn.click();
      await flushMicrotasks();
    });

    const dialog = container.querySelector('[role="dialog"]') as HTMLElement;
    const day10Btn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '10'
    ) as HTMLButtonElement;
    await act(async () => {
      day10Btn.click();
      await flushMicrotasks();
    });

    const saveBtn = container.querySelector('button[aria-label="Save Issue Date"]') as HTMLButtonElement;
    expect(saveBtn).not.toBeNull();
    await act(async () => {
      saveBtn.click();
      await flushMicrotasks();
    });

    expect(onSave).toHaveBeenCalledWith('2026-12-10');
  });
});
