// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { QuickReminderDrawer } from '../src/components/common/QuickReminderDrawer';
import { NotificationsRemindersView } from '../src/components/views/NotificationsRemindersView';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('QuickReminderDrawer & Notifications Inbox UI', () => {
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
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('1. QuickReminderDrawer submits General Reminder with Daily recurrence cleanly', async () => {
    const fetchSpy = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 201,
        json: () => Promise.resolve({ data: { id: 'rem-1' }, createdCount: 1 }),
      })
    );
    vi.stubGlobal('fetch', fetchSpy);

    const onCreated = vi.fn();
    const onOpenChange = vi.fn();

    await act(async () => {
      root.render(
        <QuickReminderDrawer
          open={true}
          onOpenChange={onOpenChange}
          token="tok-1"
          companyId="comp-1"
          initialContext={{ sourceType: 'GENERAL' }}
          onCreated={onCreated}
        />
      );
      await flushMicrotasks();
    });

    const titleInput = document.body.querySelector('input[placeholder*="GST"]') as HTMLInputElement;
    const select = document.body.querySelector('select') as HTMLSelectElement;
    const textarea = document.body.querySelector('textarea') as HTMLTextAreaElement;
    const form = document.body.querySelector('#quick-reminder-form') as HTMLFormElement;

    expect(titleInput).toBeTruthy();
    expect(select).toBeTruthy();
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      'NONE',
      'DAILY',
      'WEEKLY',
      'MONTHLY',
      'YEARLY',
    ]);

    await act(async () => {
      const setNativeValue = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, val: string) => {
        const proto = Object.getPrototypeOf(el);
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        desc?.set?.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      setNativeValue(titleInput, 'Daily Cash Count');
      setNativeValue(select, 'DAILY');
      setNativeValue(textarea, 'Verify drawer balance at EOD');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await flushMicrotasks();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/notifications/reminders');
    const body = JSON.parse(String(init.body));
    expect(body.sourceType).toBe('GENERAL');
    expect(body.title).toBe('Daily Cash Count');
    expect(body.recurrenceRule).toBe('DAILY');
    expect(body.messageTemplate).toBe('Verify drawer balance at EOD');
    expect(onCreated).toHaveBeenCalledWith(1);
  });

  it('2. NotificationsRemindersView displays Unread/Read filters, Snooze, Mark unread, and Dismiss controls', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/reminders')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: {
              unreadCount: 1,
              readCount: 1,
              usageSummary: [],
              notifications: [
                {
                  id: 'n-unread',
                  title: 'Call Supplier',
                  message: 'Monthly follow-up due',
                  category: 'REMINDER',
                  reminder_id: 'rem-99',
                  is_read: false,
                  created_at: new Date().toISOString(),
                },
                {
                  id: 'n-read',
                  title: 'System Notice',
                  message: 'Old read alert',
                  category: 'SYSTEM',
                  is_read: true,
                  created_at: new Date().toISOString(),
                },
              ],
            },
          }),
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    await act(async () => {
      root.render(
        <NotificationsRemindersView
          token="tok-1"
          companyId="comp-1"
          initialSubView="notifications"
        />
      );
      await flushMicrotasks();
    });

    expect(container.textContent).toContain('Unread (1)');
    expect(container.textContent).toContain('Read (1)');
    expect(container.textContent).toContain('Snooze 15m');
    expect(container.textContent).toContain('Mark unread');
    expect(container.textContent).toContain('Dismiss');
    expect(container.textContent).toContain('Auto-clears 7 days after notified');

    // Click Unread filter pill -> hides 'Old read alert'
    const unreadBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Unread (1)')
    );
    await act(async () => {
      unreadBtn?.click();
    });
    expect(container.textContent).toContain('Call Supplier');
    expect(container.textContent).not.toContain('Old read alert');
  });
});
