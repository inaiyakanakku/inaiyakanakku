// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NotificationsRemindersView } from '../src/components/views/NotificationsRemindersView';
import { SubscriptionView } from '../src/components/views/SubscriptionView';
import { RecordRemindersPanel } from '../src/components/common/RecordRemindersPanel';
import { EmailSettingsSection } from '../src/components/views/settings/EmailSettingsSection';
import { RecycleBinPanel } from '../src/components/views/settings/RecycleBinPanel';
import { GlobalToastHost } from '../src/components/common/ToastHost';
import { PublicInvoicePortalView } from '../src/components/views/PublicInvoicePortalView';
import { AuditTimelinePanel } from '../src/components/views/settings/AuditTimelinePanel';
import { CouponManagerView } from '../src/components/views/CouponManagerView';
import { CustomersView } from '../src/components/views/CustomersView';
import { CustomRecordsView } from '../src/components/views/CustomRecordsView';
import { CreateInvoiceView } from '../src/components/views/CreateInvoiceView';
import { commitHashNavigation } from '../src/App';
import { notifyError, notifySuccess } from '../src/lib/notify';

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

describe('UI Mount & Callback Stability (Zero Infinite Reload Loops)', () => {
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

  it('1. NotificationsRemindersView does not loop when parent passes new inline callbacks on re-render', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/reminders')) return makeJsonResponse({ data: [] });
      return makeJsonResponse({
        data: { notifications: [], unreadCount: 0, dueRemindersCount: 0, usageSummary: [] },
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    let forceParentRender!: () => void;
    function Harness() {
      const [, setTick] = useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      return (
        <NotificationsRemindersView
          token="tok-1"
          companyId="comp-1"
          onNotificationsSynced={() => setTick((t) => t + 1)}
          showToast={() => {}}
        />
      );
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    const initialCalls = fetchSpy.mock.calls.length;
    expect(initialCalls).toBe(2);

    // Trigger 3 parent re-renders supplying fresh inline function identities each time
    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        forceParentRender();
        await flushMicrotasks();
      });
    }

    expect(fetchSpy.mock.calls.length).toBe(initialCalls);
  });

  it('2. SubscriptionView does not loop when parent passes new inline callbacks on re-render', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/billing/plans')) {
        return makeJsonResponse({
          data: [
            {
              id: 'starter',
              name: 'Free',
              tagline: 'Free tier',
              monthlyPriceInr: 0,
              annualPriceInr: 0,
              limits: { invoicesPerMonth: 50, companies: 1, teamUsers: 2, customModules: 5, emailsPerDay: 50 },
              features: ['50 invoices'],
            },
          ],
        });
      }
      return makeJsonResponse({
        data: {
          subscription: {
            companyId: 'comp-1',
            planId: 'starter',
            planName: 'Free',
            status: 'ACTIVE',
            billingCycle: 'ANNUAL',
            trialStartedAt: null,
            trialEndsAt: null,
            hasUsedTrial: false,
            currentPeriodStart: null,
            currentPeriodEnd: null,
            cancelAtPeriodEnd: false,
          },
          plan: {
            id: 'starter',
            name: 'Free',
            tagline: 'Free tier',
            monthlyPriceInr: 0,
            annualPriceInr: 0,
            limits: { invoicesPerMonth: 50, companies: 1, teamUsers: 2, customModules: 5, emailsPerDay: 50 },
            features: ['50 invoices'],
          },
          usage: { invoicesThisMonth: 0, emailsToday: 0, teamUsers: 1, customModules: 0, companies: 1 },
          billingHistory: [],
        },
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    let forceParentRender!: () => void;
    function Harness() {
      const [, setTick] = useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      return (
        <SubscriptionView
          token="tok-1"
          companyId="comp-1"
          onSubscriptionChanged={() => setTick((t) => t + 1)}
          showToast={() => {}}
        />
      );
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    const initialCalls = fetchSpy.mock.calls.length;
    expect(initialCalls).toBe(2);

    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        forceParentRender();
        await flushMicrotasks();
      });
    }

    expect(fetchSpy.mock.calls.length).toBe(initialCalls);
  });

  it('3. RecordRemindersPanel fetches record-fields only once even when server resolves recordLabel', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/record-fields')) {
        return makeJsonResponse({
          data: {
            sourceType: 'INVOICE',
            recordLabel: 'INV-001 · Alpha Traders',
            fields: [{ key: 'invoice_number', label: 'Invoice Number', sampleValue: 'INV-001' }],
            values: { invoice_number: 'INV-001' },
          },
        });
      }
      return makeJsonResponse({ data: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    await act(async () => {
      root.render(
        <RecordRemindersPanel
          token="tok-1"
          companyId="comp-1"
          sourceType="INVOICE"
          sourceId="inv-1"
        />
      );
      await flushMicrotasks();
    });

    const fieldCalls = fetchSpy.mock.calls.filter(([u]) => String(u).includes('/record-fields'));
    const remCalls = fetchSpy.mock.calls.filter(([u]) => String(u).includes('/reminders'));
    expect(fieldCalls.length).toBe(1);
    expect(remCalls.length).toBe(1);
  });

  it('4. EmailSettingsSection and RecycleBinPanel stay stable when parent re-renders with new inline showToast', async () => {
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('recycle-bin')) {
        return makeJsonResponse({
          data: { items: [], totalCount: 0, totalMatching: 0, countsByModule: {}, availableModules: [] },
        });
      }
      return makeJsonResponse({
        data: {
          mode: 'PLATFORM_DEFAULT',
          provider: 'GMAIL_SMTP',
          platformConfigured: true,
          fromName: 'ACME',
          fromEmail: 'noreply@example.com',
          replyTo: 'owner@example.com',
          dailyEmailUsage: { used: 1, limit: 50, baseLimit: 50, extraLimit: 0, remaining: 49, planId: 'starter', planName: 'Free' },
          limitRequests: [],
        },
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    let forceParentRender!: () => void;
    function Harness() {
      const [, setTick] = useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      return (
        <>
          <EmailSettingsSection
            token="tok-1"
            activeCompany={{ id: 'comp-1', display_name: 'ACME', contact_email: 'owner@example.com' }}
            showToast={() => {}}
          />
          <RecycleBinPanel
            token="tok-1"
            activeCompany={{ id: 'comp-1' }}
            showToast={() => {}}
          />
        </>
      );
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    const initialCalls = fetchSpy.mock.calls.length;
    expect(initialCalls).toBe(2);

    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        forceParentRender();
        await flushMicrotasks();
      });
    }

    expect(fetchSpy.mock.calls.length).toBe(initialCalls);
  });

  it('5. GlobalToastHost auto-dismisses success (3.5s) and error (4.5s) toasts automatically under React 19 batching', async () => {
    vi.useFakeTimers();
    try {
      await act(async () => {
        root.render(<GlobalToastHost />);
      });

      await act(async () => {
        notifySuccess('Invoice document ready for download/print!');
      });
      expect(container.textContent).toContain('Invoice document ready for download/print!');

      // Still visible at 3000ms, automatically closed after 3500ms
      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
      expect(container.textContent).toContain('Invoice document ready for download/print!');

      await act(async () => {
        vi.advanceTimersByTime(600);
      });
      expect(container.textContent).not.toContain('Invoice document ready for download/print!');

      // Error toast stays up to 4.5s then auto-closes
      await act(async () => {
        notifyError('Payment confirmation required');
      });
      expect(container.textContent).toContain('Payment confirmation required');

      await act(async () => {
        vi.advanceTimersByTime(4600);
      });
      expect(container.textContent).not.toContain('Payment confirmation required');
    } finally {
      vi.useRealTimers();
    }
  });

  it('6. PublicInvoicePortalView fetches invoice portal payload once across parent re-renders', async () => {
    const fetchSpy = vi.fn(() =>
      makeJsonResponse({
        invoice: {
          id: 'inv-9',
          invoiceNumber: 'INV-2026-009',
          status: 'ISSUED',
          issueDate: '2026-04-01',
          dueDate: '2026-04-15',
          placeOfSupply: '33-Tamil Nadu',
          subtotal: 1000,
          taxTotal: 50,
          grandTotal: 1050,
          amountPaid: 0,
          balanceDue: 1050,
          notes: '',
          currency: 'INR',
        },
        company: {
          displayName: 'AK Millets',
          legalName: 'AK Millets Pvt Ltd',
          gstin: null,
          address: 'Chennai',
          contactEmail: null,
          contactPhone: null,
          logoUrl: null,
        },
        customer: {
          name: 'Retail Buyer',
          email: 'buyer@example.com',
          phone: '+919876543210',
          gstin: null,
          billingAddress: 'Coimbatore',
        },
        items: [
          {
            productName: 'Ragi Flour',
            quantity: 2,
            uom: 'KG',
            unitPrice: 500,
            taxRate: 5,
            taxAmount: 50,
            lineTotal: 1050,
          },
        ],
        payment: {
          amountDue: 1050,
          upiId: 'akmillets@upi',
          upiUri: 'upi://pay?pa=akmillets@upi&am=1050',
          qrDataUrl: null,
          bankName: null,
          accountHolder: null,
          accountNumberMasked: null,
          ifsc: null,
          branch: null,
        },
        portal: {
          token: 'tok-abc-123',
          allowPaymentClaim: true,
          expiresAt: null,
          viewCount: 1,
          paymentClaimedAt: null,
          claimedUtr: null,
          claimedAmount: null,
          claimedMethod: null,
          claimedNote: null,
        },
      })
    );
    vi.stubGlobal('fetch', fetchSpy);

    let forceParentRender!: () => void;
    function Harness() {
      const [, setTick] = useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      return <PublicInvoicePortalView token="tok-abc-123" />;
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    expect(fetchSpy.mock.calls.length).toBe(1);
    expect(container.textContent).toContain('INV-2026-009');
    expect(container.textContent).toContain('akmillets@upi');

    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        forceParentRender();
        await flushMicrotasks();
      });
    }

    expect(fetchSpy.mock.calls.length).toBe(1);
  });

  it('7. AuditTimelinePanel renders chronological timeline once without fetch loops across parent re-renders', async () => {
    const fetchSpy = vi.fn(() =>
      makeJsonResponse({
        data: [
          {
            id: 'evt-1',
            actor_user_id: 'usr-1',
            actor_name: 'Sundar R',
            actor_email: 'sundar@example.com',
            action: 'CUSTOMER_UPDATE',
            target_type: 'customer',
            target_id: 'cust-1',
            details: { displayName: 'Alpha Traders' },
            occurred_at: new Date().toISOString(),
          },
          {
            id: 'evt-2',
            actor_user_id: null,
            actor_name: null,
            action: 'SCHEDULER_RUN',
            target_type: 'scheduler',
            target_id: 'daily-tick',
            details: { title: 'Overdue Check' },
            occurred_at: new Date().toISOString(),
          },
        ],
        pagination: { total: 2, limit: 50, offset: 0, hasMore: false },
        facets: {
          actors: [{ id: 'usr-1', name: 'Sundar R', email: 'sundar@example.com' }],
          hasSystemEvents: true,
          targetTypes: ['customer', 'scheduler'],
        },
      })
    );
    vi.stubGlobal('fetch', fetchSpy);

    let forceParentRender!: () => void;
    function Harness() {
      const [, setTick] = useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      return (
        <AuditTimelinePanel
          token="tok-1"
          activeCompany={{ id: 'comp-1' }}
          showToast={() => {}}
        />
      );
    }

    await act(async () => {
      root.render(<Harness />);
      await flushMicrotasks();
    });

    expect(fetchSpy.mock.calls.length).toBe(1);
    expect(container.textContent).toContain('Today ·');
    expect(container.textContent).toContain('Sundar R');
    expect(container.textContent).toContain('Alpha Traders');
    expect(container.textContent).toContain('System');

    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        forceParentRender();
        await flushMicrotasks();
      });
    }

    expect(fetchSpy.mock.calls.length).toBe(1);
  });

  it('7b. CouponManagerView restricts access for non-admin users and stays mount-stable for inaiyakanakku@gmail.com', async () => {
    const fetchSpy = vi.fn(() =>
      makeJsonResponse({
        data: {
          coupons: [],
          stats: { total: 0, active: 0, expired: 0, revoked: 0 },
        },
      })
    );
    vi.stubGlobal('fetch', fetchSpy);

    // Non-admin email should not fetch coupons and must display restriction notice
    await act(async () => {
      root.render(
        <CouponManagerView
          token="tok-1"
          companyId="comp-1"
          userEmail="customer@example.com"
          showToast={() => {}}
        />
      );
      await flushMicrotasks();
    });
    expect(fetchSpy.mock.calls.length).toBe(0);
    expect(container.textContent).toContain('Admin Operations Access Restricted');

    // Authorized admin email should load once cleanly across parent callback re-renders
    let forceParentRender!: () => void;
    function AdminHarness() {
      const [, setTick] = useState(0);
      forceParentRender = () => setTick((t) => t + 1);
      return (
        <CouponManagerView
          token="tok-1"
          companyId="comp-1"
          userEmail="inaiyakanakku@gmail.com"
          isCouponAdmin
          onBackToOverview={() => {}}
          showToast={() => {}}
        />
      );
    }

    await act(async () => {
      root.render(<AdminHarness />);
      await flushMicrotasks();
    });
    expect(fetchSpy.mock.calls.length).toBe(1);
    expect(container.textContent).toContain('Admin Operations');
    expect(container.textContent).toContain('Coupon Manager');

    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        forceParentRender();
        await flushMicrotasks();
      });
    }
    expect(fetchSpy.mock.calls.length).toBe(1);
  });

  it('8. Clicking module name via commitHashNavigation exits record detail view back to list view', async () => {
    const sampleCustomer = {
      id: 'cust-123',
      org_record_id: '100000000123',
      customer_code: 'CUST-123',
      display_name: 'Detail Customer Co',
      phone: '9876543210',
      customer_type: 'WHOLESALE',
      status: 'ACTIVE',
      created_at: '2026-01-01T00:00:00Z',
    };

    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/record-fields')) {
        return makeJsonResponse({
          data: {
            sourceType: 'CUSTOMER',
            recordLabel: 'Detail Customer Co',
            fields: [{ key: 'display_name', label: 'Customer Name', sampleValue: 'Detail Customer Co' }],
            values: { display_name: 'Detail Customer Co' },
          },
        });
      }
      if (url.includes('/communications/records/')) {
        return makeJsonResponse({ data: { items: [], total: 0 } });
      }
      if (url.includes('/api/v1/customers/cust-123')) {
        return makeJsonResponse({ data: sampleCustomer });
      }
      if (url.includes('/api/v1/customers')) {
        return makeJsonResponse({ data: [sampleCustomer] });
      }
      if (url.includes('/api/v1/saved-views') || url.includes('/api/v1/layouts')) {
        return makeJsonResponse({ data: [] });
      }
      if (url.includes('/api/v1/custom-modules/fleet_vehicles/metadata')) {
        return makeJsonResponse({
          data: {
            fields: [
              { id: 'f1', api_name: 'vehicle_name', label: 'Vehicle Name', field_type: 'TEXT', is_required: true, is_unique: false, display_order: 1 },
            ],
          },
        });
      }
      if (url.includes('/comments')) {
        return makeJsonResponse({ data: [] });
      }
      if (url.includes('/api/v1/modules/fleet_vehicles/records/rec-123')) {
        return makeJsonResponse({
          data: { id: 'rec-123', record_number: 'FLT-123', data: { vehicle_name: 'Van Alpha' }, created_at: '2026-01-01T00:00:00Z' },
        });
      }
      if (url.includes('/api/v1/modules/fleet_vehicles/records')) {
        return makeJsonResponse({
          data: [{ id: 'rec-123', record_number: 'FLT-123', data: { vehicle_name: 'Van Alpha' }, created_at: '2026-01-01T00:00:00Z' }],
        });
      }
      if (url.includes('/api/v1/custom-modules')) {
        return makeJsonResponse({
          data: [{ id: 'm1', api_name: 'fleet_vehicles', label_singular: 'Vehicle', label_plural: 'Vehicles', version: 1, has_auto_number: true }],
        });
      }
      return makeJsonResponse({ data: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    // 8a. CustomersView deep-linked on #/customers/cust-123 exits detail drawer when navigating to #/customers
    window.history.replaceState({}, '', '#/customers/cust-123');
    await act(async () => {
      root.render(
        <CustomersView
          token="tok-1"
          companyId="comp-1"
          permissions={['customers:read', 'customers:write']}
          initialCustomerId="cust-123"
        />
      );
      await flushMicrotasks();
    });
    expect(document.body.textContent).toContain('Detail Customer Co');
    expect(document.body.textContent).toContain('CUST-123');

    await act(async () => {
      commitHashNavigation('#/customers', { tab: 'customers', subTab: 'profile' });
      await flushMicrotasks();
    });
    // Customer detail drawer header ("Billing & Tax Information" / "Customer Code") should close, list remains visible
    expect(window.location.hash).toBe('#/customers');
    expect(document.body.textContent).not.toContain('Billing & Tax Information');

    // 8b. CustomRecordsView deep-linked on #/records/fleet_vehicles/rec-123 exits drawer when navigating to #/records/fleet_vehicles
    window.history.replaceState({}, '', '#/records/fleet_vehicles/rec-123');
    await act(async () => {
      root.render(
        <CustomRecordsView
          token="tok-1"
          companyId="comp-1"
          permissions={['records:read', 'records:write']}
          initialModuleApi="fleet_vehicles"
          initialRecordId="rec-123"
        />
      );
      await flushMicrotasks();
    });
    await act(async () => {
      await flushMicrotasks();
    });
    expect(document.body.textContent).toContain('Van Alpha');

    await act(async () => {
      commitHashNavigation('#/records/fleet_vehicles', { tab: 'custom-records', customModule: 'fleet_vehicles' });
      await flushMicrotasks();
    });
    expect(window.location.hash).toBe('#/records/fleet_vehicles');
    expect(document.body.textContent).not.toContain('Activity & Comments');
  });

  it('9. CreateInvoiceView requests limit=1000 products and runs live server search for items outside initial cache', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn((url: string) => {
      if (url.includes('/api/v1/products') && url.includes('search=')) {
        return makeJsonResponse({
          data: [
            {
              id: 'prod-urad',
              name: 'Urad dal murukku',
              product_name: 'Urad dal murukku',
              sku: 'URAD-01',
              hsn_sac: '1905',
              unit_label: 'KG',
              unit_rate: 480,
              tax_rate: 5,
              billing_frequency: 0,
            },
          ],
        });
      }
      if (url.includes('/api/v1/products')) {
        return makeJsonResponse({
          data: [
            {
              id: 'prod-ragi',
              name: 'Ragi Laddu',
              product_name: 'Ragi Laddu',
              sku: 'RAGI-01',
              unit_label: 'BOX',
              unit_rate: 165,
              tax_rate: 5,
              billing_frequency: 10,
            },
          ],
        });
      }
      if (url.includes('/api/v1/payment-methods')) {
        return makeJsonResponse({ data: [] });
      }
      if (url.includes('/api/v1/invoices/next-number')) {
        return makeJsonResponse({ data: { invoiceNumber: 'INV-100' } });
      }
      if (url.includes('/api/v1/layouts')) {
        return makeJsonResponse({ data: null });
      }
      return makeJsonResponse({ data: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    try {
      await act(async () => {
        root.render(
          <CreateInvoiceView
            token="tok-1"
            companyId="comp-1"
            companyName="AK Millet Snacks"
            isGstRegistered
            onBack={() => {}}
          />
        );
        await flushMicrotasks();
      });

      const initialProdCall = fetchSpy.mock.calls.find(
        ([u]) => String(u).includes('/api/v1/products') && !String(u).includes('search=')
      );
      expect(String(initialProdCall?.[0])).toContain('limit=1000');

      const searchInput = container.querySelector('input[placeholder="Search or scan barcode..."]') as HTMLInputElement;
      expect(searchInput).toBeTruthy();

      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(searchInput, 'Urad dal murukku');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        searchInput.dispatchEvent(new Event('change', { bubbles: true }));
        await flushMicrotasks();
      });

      await act(async () => {
        vi.advanceTimersByTime(250);
        await flushMicrotasks();
      });

      const searchProdCall = fetchSpy.mock.calls.find(
        ([u]) => String(u).includes('/api/v1/products') && String(u).includes('search=Urad')
      );
      expect(searchProdCall).toBeTruthy();
      expect(container.textContent).toContain('Urad dal murukku');
    } finally {
      vi.useRealTimers();
    }
  });
});
