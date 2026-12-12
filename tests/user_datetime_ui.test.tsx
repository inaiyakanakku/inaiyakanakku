// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatePicker } from '../src/components/ui/date-picker';
import { AuditTimelinePanel } from '../src/components/views/settings/AuditTimelinePanel';
import {
  resetUserDateTimePreferences,
  setUserDateTimePreferences,
} from '../src/lib/dateTimeFormat';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('DatePicker & AuditTimelinePanel Global Date/Time Formatting', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    resetUserDateTimePreferences();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    resetUserDateTimePreferences();
    vi.restoreAllMocks();
  });

  it('1. DatePicker displays selected date in user dateFormat and updates live when preferences change', async () => {
    await act(async () => {
      root.render(<DatePicker value="2026-12-09" onChange={() => {}} />);
    });

    const getDisplayText = () => (container.textContent || '').trim();
    expect(getDisplayText()).toContain('09/12/2026');

    await act(async () => {
      setUserDateTimePreferences({ dateFormat: 'MM/DD/YYYY' });
    });
    expect(getDisplayText()).toContain('12/09/2026');

    await act(async () => {
      setUserDateTimePreferences({ dateFormat: 'YYYY-MM-DD' });
    });
    expect(getDisplayText()).toContain('2026-12-09');

    await act(async () => {
      setUserDateTimePreferences({ dateFormat: 'DD MMM YYYY' });
    });
    expect(getDisplayText()).toContain('09 Dec 2026');
  });

  it('2. AuditTimelinePanel renders timeline times in 12h vs 24h and group dates in user dateFormat without re-fetching', async () => {
    const sampleDate = new Date(2026, 5, 18, 15, 45, 0); // 18 Jun 2026 15:45:00 local
    const fetchSpy = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: [
              {
                id: 'evt-1',
                actor_user_id: 'usr-1',
                actor_name: 'Sundar R',
                action: 'INVOICE_CREATE',
                target_type: 'invoice',
                target_id: 'inv-1',
                details: { invoiceNumber: 'INV-1001' },
                occurred_at: sampleDate.toISOString(),
              },
            ],
            pagination: { total: 1, limit: 50, offset: 0, hasMore: false },
            facets: {
              actors: [{ id: 'usr-1', name: 'Sundar R', email: 'sundar@example.com' }],
              hasSystemEvents: false,
              targetTypes: ['invoice'],
            },
          }),
      })
    );
    vi.stubGlobal('fetch', fetchSpy);

    setUserDateTimePreferences({ dateFormat: 'DD/MM/YYYY', timeFormat: '12h' });

    await act(async () => {
      root.render(
        <AuditTimelinePanel
          token="tok-1"
          activeCompany={{ id: 'comp-1' }}
          showToast={() => {}}
        />
      );
      await flushMicrotasks();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('03:45 PM');
    expect(container.textContent).toContain('18/06/2026');

    await act(async () => {
      setUserDateTimePreferences({ dateFormat: 'YYYY-MM-DD', timeFormat: '24h' });
      await flushMicrotasks();
    });

    expect(container.textContent).toContain('15:45');
    expect(container.textContent).toContain('2026-06-18');
    // Live preference updates must not trigger duplicate API fetches
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
