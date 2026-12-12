// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CreateInvoiceView } from '../src/components/views/CreateInvoiceView';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks() {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

function setNativeValue(el: HTMLInputElement, val: string) {
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  desc?.set?.call(el, val);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('CreateInvoiceView Customer Default Discount Prepopulation', () => {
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

  it('prepopulates Apply discount(%) to all items from selected customer and allows user override', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/api/v1/customers')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              data: [
                {
                  id: 'cust-vip',
                  display_name: 'VIP Partner',
                  phone: '9876543210',
                  default_discount_percent: 15,
                  customer_type: 'WHOLESALE',
                },
                {
                  id: 'cust-std',
                  display_name: 'Regular Buyer',
                  phone: '9876500000',
                  default_discount_percent: 0,
                  customer_type: 'RETAIL',
                },
              ],
            }),
        });
      }
      if (url.includes('/api/v1/products')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              data: [
                {
                  id: 'prod-1',
                  name: 'Millet Mix Box',
                  selling_price: 1000,
                  unit_rate: 1000,
                  tax_rate: 0,
                  is_tax_inclusive: false,
                  sale_status: 'ACTIVE',
                },
              ],
            }),
        });
      }
      if (url.includes('/api/v1/companies/current')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ data: { registration_type: 'UNREGISTERED' } }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [] }),
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    await act(async () => {
      root.render(
        <CreateInvoiceView
          token="tok-1"
          companyId="comp-1"
          companyName="Test Co"
          isGstRegistered={false}
          onBack={() => {}}
        />
      );
      await flushMicrotasks();
    });

    // Open customer dropdown and pick VIP Partner (15% default discount)
    const custSearchInput = container.querySelector(
      'input[placeholder*="Search customers"]'
    ) as HTMLInputElement;
    expect(custSearchInput).toBeTruthy();

    await act(async () => {
      custSearchInput.focus();
      setNativeValue(custSearchInput, 'VIP');
      await flushMicrotasks();
    });

    const vipOption = Array.from(container.querySelectorAll('div')).find(
      (el) => el.textContent?.includes('VIP Partner') && el.className.includes('cursor-pointer')
    );
    expect(vipOption).toBeTruthy();

    await act(async () => {
      vipOption?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await flushMicrotasks();
    });

    const bulkDiscountInput = container.querySelector(
      '#apply-bulk-discount-input'
    ) as HTMLInputElement;
    const overallDiscountInput = container.querySelector(
      'input[aria-label="Overall Discount"]'
    ) as HTMLInputElement;

    expect(bulkDiscountInput).toBeTruthy();
    expect(bulkDiscountInput.value).toBe('15');
    expect(overallDiscountInput?.value).toBe('0');

    // Add a product (1000 x 1) -> inherits prepopulated 15% bulk discount (850.00)
    const prodSearchInput = container.querySelector(
      'input[placeholder*="Search or scan barcode"]'
    ) as HTMLInputElement;
    expect(prodSearchInput).toBeTruthy();

    await act(async () => {
      prodSearchInput.focus();
      setNativeValue(prodSearchInput, 'Millet');
      await flushMicrotasks();
    });

    const prodOption = Array.from(container.querySelectorAll('div')).find(
      (el) => el.textContent?.includes('Millet Mix Box') && el.className.includes('cursor-pointer')
    );
    expect(prodOption).toBeTruthy();

    await act(async () => {
      prodOption?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await flushMicrotasks();
    });

    const addBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Add to Bill')
    );
    expect(addBtn).toBeTruthy();

    await act(async () => {
      addBtn?.click();
      await flushMicrotasks();
    });

    expect(container.textContent).toContain('850.00');

    // User can change the discount percentage freely (e.g. 5%) -> item updates to 950.00
    await act(async () => {
      setNativeValue(bulkDiscountInput, '5');
      await flushMicrotasks();
    });

    expect(bulkDiscountInput.value).toBe('5');
    expect(container.textContent).toContain('950.00');

    // Switching customer to a 0% customer clears prepopulated discount & resets item to 1000.00
    const changeCustBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Change')
    );
    await act(async () => {
      changeCustBtn?.click();
      await flushMicrotasks();
    });

    const custSearch2 = container.querySelector(
      'input[placeholder*="Search customers"]'
    ) as HTMLInputElement;
    await act(async () => {
      custSearch2.focus();
      setNativeValue(custSearch2, 'Regular');
      await flushMicrotasks();
    });

    const stdOption = Array.from(container.querySelectorAll('div')).find(
      (el) => el.textContent?.includes('Regular Buyer') && el.className.includes('cursor-pointer')
    );
    await act(async () => {
      stdOption?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await flushMicrotasks();
    });

    const bulkAfter = container.querySelector('#apply-bulk-discount-input') as HTMLInputElement;
    expect(bulkAfter.value).toBe('');
    expect(container.textContent).toContain('1000.00');
  });
});
