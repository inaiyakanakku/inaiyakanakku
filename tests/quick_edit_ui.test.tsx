// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { QuickEditField } from '../src/components/common/QuickEditField';
import { RecordFieldRow, TruncatedFieldLabel } from '../src/components/common/RecordFieldRow';
import { quickEditRecord } from '../src/lib/quickEditApi';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('QuickEditField & quickEditRecord UI behavior', () => {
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

  it('opens inline editor on click, saves new value on Save click, and exits edit mode', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <QuickEditField label="Vendor Name" value="FastShip" onSave={onSave} />
      );
    });

    const trigger = container.querySelector('button[aria-label="Quick edit Vendor Name"]') as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    expect(trigger.className).toContain('quick-edit-trigger');
    const pencil = trigger.querySelector('.quick-edit-pencil');
    expect(pencil).not.toBeNull();
    expect(pencil?.getAttribute('class')).toContain('group-hover/quick-row:opacity-100');
    expect(trigger.textContent).toContain('FastShip');

    await act(async () => {
      trigger.click();
    });

    const input = container.querySelector('input[aria-label="Vendor Name"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('FastShip');

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'BlueDart Express');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const saveBtn = container.querySelector('button[aria-label="Save Vendor Name"]') as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
      await flushMicrotasks();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('BlueDart Express');
    expect(container.querySelector('input[aria-label="Vendor Name"]')).toBeNull();
  });

  it('skips saving if value is unchanged and discards draft on Cancel', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <QuickEditField label="Notes" value="Initial" onSave={onSave} />
      );
    });

    // Open and immediately click Save with unchanged value
    await act(async () => {
      (container.querySelector('button[aria-label="Quick edit Notes"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Notes"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });
    expect(onSave).not.toHaveBeenCalled();

    // Open, edit, and click Cancel
    await act(async () => {
      (container.querySelector('button[aria-label="Quick edit Notes"]') as HTMLButtonElement).click();
    });
    const input = container.querySelector('input[aria-label="Notes"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'Unsaved edit');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Cancel Notes"]') as HTMLButtonElement).click();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Initial');
  });

  it('handles select options, validation errors, and async server failures', async () => {
    const validate = vi.fn((val: string) => (val === 'INVALID' ? 'Invalid status chosen' : null));
    const onSave = vi.fn().mockRejectedValueOnce(new Error('Network timeout'));

    await act(async () => {
      root.render(
        <QuickEditField
          label="Status"
          type="select"
          value="DRAFT"
          options={[
            { value: 'DRAFT', label: 'Draft' },
            { value: 'INVALID', label: 'Invalid' },
            { value: 'SENT', label: 'Sent' },
          ]}
          validate={validate}
          onSave={onSave}
        />
      );
    });

    await act(async () => {
      (container.querySelector('button[aria-label="Quick edit Status"]') as HTMLButtonElement).click();
    });

    const select = container.querySelector('select[aria-label="Status"]') as HTMLSelectElement;
    expect(select).not.toBeNull();

    // Trigger client validation error
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
      setter.call(select, 'INVALID');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Status"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Invalid status chosen');

    // Change to valid option and hit server error
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
      setter.call(select, 'SENT');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Status"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });

    expect(onSave).toHaveBeenCalledWith('SENT');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Network timeout');
    expect(container.querySelector('select[aria-label="Status"]')).not.toBeNull();
  });

  it('quickEditRecord dispatches authenticated PATCH and surfaces backend errors', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: { id: 'ord-1', notes: 'Updated note' } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const updated = await quickEditRecord('/api/v1/orders/ord-1', 'tok-123', 'comp-9', {
      notes: 'Updated note',
    });

    expect(updated).toEqual({ id: 'ord-1', notes: 'Updated note' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/orders/ord-1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-123',
        'X-Company-Id': 'comp-9',
      },
      body: JSON.stringify({ notes: 'Updated note' }),
    });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: 'Invalid order status.' } }),
    });
    await expect(
      quickEditRecord('/api/v1/orders/ord-1', 'tok-123', 'comp-9', { status: 'BOGUS' })
    ).rejects.toThrow('Invalid order status.');
  });

  it('hides edit pencil icon until hover/focus and enforces built-in email format validation', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <QuickEditField label="Email Address" type="email" value="" onSave={onSave} />
      );
    });

    const trigger = container.querySelector('button[aria-label="Quick edit Email Address"]') as HTMLButtonElement;
    const pencilIcon = trigger.querySelector('svg');
    expect(pencilIcon).not.toBeNull();
    const iconClasses = pencilIcon?.getAttribute('class') || '';
    expect(iconClasses).toContain('opacity-0');
    expect(iconClasses).toContain('group-hover/quick:opacity-100');

    // Enter edit mode and enter invalid email
    await act(async () => {
      trigger.click();
    });
    const input = container.querySelector('input[aria-label="Email Address"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'not-an-email');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Email Address"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Please enter a valid email address.');

    // Enter valid email with surrounding spaces -> trims and saves
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, '  ops@acme.test  ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Email Address"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('ops@acme.test');
  });

  it('enforces built-in phone, url, and numeric min/max validation in QuickEditField and shared validators', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    // 1. Phone (tel) validation
    await act(async () => {
      root.render(<QuickEditField key="phone" label="Phone" type="tel" value="" onSave={onSave} />);
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Quick edit Phone"]') as HTMLButtonElement).click();
    });
    const phoneInput = container.querySelector('input[aria-label="Phone"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(phoneInput, '123');
      phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Phone"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('7 to 15 digits');

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(phoneInput, ' +91 98765 43210 ');
      phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Phone"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });
    expect(onSave).toHaveBeenCalledWith('+91 98765 43210');

    // 2. Number min/max built-in bounds without custom validate prop
    await act(async () => {
      root.render(<QuickEditField key="discount" label="Discount" type="number" min={0} max={100} value={5} onSave={onSave} />);
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Quick edit Discount"]') as HTMLButtonElement).click();
    });
    const numInput = container.querySelector('input[aria-label="Discount"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(numInput, '150');
      numInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Discount"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('cannot exceed 100');

    // 3. URL validation
    await act(async () => {
      root.render(<QuickEditField key="website" label="Website" type="url" value="" onSave={onSave} />);
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Quick edit Website"]') as HTMLButtonElement).click();
    });
    const urlInput = container.querySelector('input[aria-label="Website"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(urlInput, 'not-a-valid-url');
      urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Save Website"]') as HTMLButtonElement).click();
      await flushMicrotasks();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('valid URL');
  });

  it('allocates compact truncated label width with custom tooltip on overflow and full-width edit control in RecordFieldRow', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const longLabel = 'Primary Customer Billing Email Address For Notifications';

    await act(async () => {
      root.render(
        <RecordFieldRow label={longLabel}>
          <QuickEditField label={longLabel} type="email" value="test@example.com" onSave={onSave} />
        </RecordFieldRow>
      );
    });

    const labelSpan = container.querySelector('span.truncate') as HTMLSpanElement;
    expect(labelSpan).not.toBeNull();
    expect(labelSpan.textContent).toBe(longLabel);
    expect(labelSpan.parentElement?.className).toContain('w-28');
    expect(labelSpan.parentElement?.className).toContain('shrink-0');
    expect(labelSpan.parentElement?.nextElementSibling?.className).toContain('flex-1');

    // Simulate DOM overflow where label exceeds allotted space -> custom Tooltip activates
    Object.defineProperty(labelSpan, 'scrollWidth', { value: 320, configurable: true });
    Object.defineProperty(labelSpan, 'clientWidth', { value: 120, configurable: true });
    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(labelSpan.className).toContain('cursor-help');
    expect(labelSpan.getAttribute('tabindex')).toBe('0');
    expect(labelSpan.getAttribute('data-state')).toBe('closed');

    // Enter edit mode -> QuickEditField expands across generous flex-1 space
    await act(async () => {
      (container.querySelector(`button[aria-label="Quick edit ${longLabel}"]`) as HTMLButtonElement).click();
    });
    const emailInput = container.querySelector(`input[aria-label="${longLabel}"]`) as HTMLInputElement;
    expect(emailInput.className).toContain('w-full');
    expect(emailInput.className).toContain('flex-1');
  });
});
