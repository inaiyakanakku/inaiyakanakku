import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  buildPermalink,
  commitHashNavigation,
  parseRouteFromLocation,
  ROUTE_TO_TAB,
  TAB_TO_ROUTE,
} from '../src/App';

describe('Routing, Browser History & Permalinks', () => {
  let mockStorage = {};

  beforeEach(() => {
    mockStorage = {};
    const fakeLocalStorage = {
      getItem: (key) => (key in mockStorage ? mockStorage[key] : null),
      setItem: (key, val) => {
        mockStorage[key] = String(val);
      },
      removeItem: (key) => {
        delete mockStorage[key];
      },
      clear: () => {
        mockStorage = {};
      },
    };

    globalThis.window = {
      location: {
        hash: '',
        pathname: '/',
      },
      localStorage: fakeLocalStorage,
    };
    globalThis.localStorage = fakeLocalStorage;
  });

  afterEach(() => {
    delete globalThis.window;
    delete globalThis.localStorage;
  });

  describe('buildPermalink', () => {
    it('builds permalinks for all standard system tabs', () => {
      expect(buildPermalink('overview')).toBe('#/overview');
      expect(buildPermalink('customers')).toBe('#/customers');
      expect(buildPermalink('products')).toBe('#/products');
      expect(buildPermalink('invoices')).toBe('#/invoices');
      expect(buildPermalink('payments')).toBe('#/payments');
      expect(buildPermalink('expenses')).toBe('#/expenses');
      expect(buildPermalink('inventory')).toBe('#/inventory');
      expect(buildPermalink('accounts')).toBe('#/accounts');
      expect(buildPermalink('orders')).toBe('#/orders');
      expect(buildPermalink('workflows')).toBe('#/workflows');
      expect(buildPermalink('communications')).toBe('#/communications');
      expect(buildPermalink('template-builder')).toBe('#/settings/templates');
      expect(buildPermalink('module-builder')).toBe('#/custom-modules');
      expect(buildPermalink('custom-records')).toBe('#/custom-records');
      expect(buildPermalink('reports')).toBe('#/reports');
      expect(buildPermalink('users')).toBe('#/users');
      expect(buildPermalink('audit')).toBe('#/audit');
      expect(buildPermalink('health')).toBe('#/health');
    });

    it('builds permalinks for Settings subtabs', () => {
      expect(buildPermalink('settings', 'profile')).toBe('#/settings');
      expect(buildPermalink('settings', 'appearance')).toBe('#/settings/appearance');
      expect(buildPermalink('settings', 'gst')).toBe('#/settings/gst');
      expect(buildPermalink('settings', 'sequences')).toBe('#/settings/sequences');
    });
  });

  describe('parseRouteFromLocation', () => {
    it('parses hash permalinks correctly', () => {
      globalThis.window.location.hash = '#/customers';
      expect(parseRouteFromLocation()).toEqual({ tab: 'customers', subTab: 'profile' });

      globalThis.window.location.hash = '#/invoices';
      expect(parseRouteFromLocation()).toEqual({ tab: 'invoices', subTab: 'profile' });

      globalThis.window.location.hash = '#/workflows';
      expect(parseRouteFromLocation()).toEqual({ tab: 'workflows', subTab: 'profile' });

      globalThis.window.location.hash = '#/communications';
      expect(parseRouteFromLocation()).toEqual({ tab: 'communications', subTab: 'profile' });

      globalThis.window.location.hash = '#/templates';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'templates' });

      globalThis.window.location.hash = '#/settings/appearance';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'appearance' });

      globalThis.window.location.hash = '#/settings/gst';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'gst' });

      globalThis.window.location.hash = '#/settings/sequences';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'sequences' });
    });

    it('supports route aliases', () => {
      globalThis.window.location.hash = '#/dashboard';
      expect(parseRouteFromLocation()).toEqual({ tab: 'overview', subTab: 'profile' });

      globalThis.window.location.hash = '#/invoice';
      expect(parseRouteFromLocation()).toEqual({ tab: 'invoices', subTab: 'profile' });

      globalThis.window.location.hash = '#/payment';
      expect(parseRouteFromLocation()).toEqual({ tab: 'payments', subTab: 'profile' });

      globalThis.window.location.hash = '#/workflow';
      expect(parseRouteFromLocation()).toEqual({ tab: 'workflows', subTab: 'profile' });

      globalThis.window.location.hash = '#/messaging';
      expect(parseRouteFromLocation()).toEqual({ tab: 'communications', subTab: 'profile' });

      globalThis.window.location.hash = '#/custom-modules';
      expect(parseRouteFromLocation()).toEqual({ tab: 'module-builder', subTab: 'profile' });
    });

    it('defaults bare root URL to Dashboard overview when reload occurs without URL hash', () => {
      globalThis.window.location.hash = '';
      globalThis.localStorage.setItem('billing_active_tab', 'payments');
      expect(parseRouteFromLocation()).toEqual({ tab: 'overview', subTab: 'profile' });

      globalThis.window.location.hash = '#/settings/appearance';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'appearance' });
    });

    it('parses creation and detail permalinks for browser history & reload restoration', () => {
      globalThis.window.location.hash = '#/invoices/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'invoices', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/customers/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'customers', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/products/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'products', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/orders/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'orders', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/quotations/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'quotations', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/payments/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'payments', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/expenses/new';
      expect(parseRouteFromLocation()).toEqual({ tab: 'expenses', subTab: 'profile', isCreate: true });

      globalThis.window.location.hash = '#/invoices/inv-test-123';
      expect(parseRouteFromLocation()).toEqual({ tab: 'invoices', subTab: 'profile', detailId: 'inv-test-123' });

      globalThis.window.location.hash = '#/orders/ord-test-456';
      expect(parseRouteFromLocation()).toEqual({ tab: 'orders', subTab: 'profile', detailId: 'ord-test-456' });

      globalThis.window.location.hash = '#/settings/modules/registrations';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'modules', detailId: 'registrations' });

      globalThis.window.location.hash = '#/settings/templates/tmpl-standard-gst';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'templates', detailId: 'tmpl-standard-gst' });

      globalThis.window.location.hash = '#/module-builder/invoices';
      expect(parseRouteFromLocation()).toEqual({ tab: 'module-builder', subTab: 'profile', detailId: 'invoices' });

      globalThis.window.location.hash = '#/template-builder/tmpl-1';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'templates', detailId: 'tmpl-1' });

      globalThis.window.location.hash = '#/customers/edit/cust-123';
      expect(parseRouteFromLocation()).toEqual({ tab: 'customers', subTab: 'profile', detailId: 'cust-123', isEdit: true });

      globalThis.window.location.hash = '#/products/edit/prod-456';
      expect(parseRouteFromLocation()).toEqual({ tab: 'products', subTab: 'profile', detailId: 'prod-456', isEdit: true });

      globalThis.window.location.hash = '#/quotations/quo-789';
      expect(parseRouteFromLocation()).toEqual({ tab: 'quotations', subTab: 'profile', detailId: 'quo-789' });

      globalThis.window.location.hash = '#/payments/pay-012';
      expect(parseRouteFromLocation()).toEqual({ tab: 'payments', subTab: 'profile', detailId: 'pay-012' });

      globalThis.window.location.hash = '#/expenses/exp-345';
      expect(parseRouteFromLocation()).toEqual({ tab: 'expenses', subTab: 'profile', detailId: 'exp-345' });
    });

    it('parses all extended settings subtabs correctly upon reload', () => {
      globalThis.window.location.hash = '#/settings/signatures';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'signatures' });

      globalThis.window.location.hash = '#/settings/preferences';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'appearance' });

      globalThis.window.location.hash = '#/settings/company_details';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'company_details' });

      globalThis.window.location.hash = '#/settings/company-details';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'company_details' });

      globalThis.window.location.hash = '#/settings/user_profile';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'user_profile' });

      globalThis.window.location.hash = '#/settings/thermal_print';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'thermal_print' });

      globalThis.window.location.hash = '#/settings/barcode';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'barcode' });

      globalThis.window.location.hash = '#/settings/all_users';
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'all_users' });
    });

    it('falls back to default overview when both URL and localStorage are empty', () => {
      globalThis.window.location.hash = '';
      globalThis.localStorage.clear();
      expect(parseRouteFromLocation()).toEqual({ tab: 'overview', subTab: 'profile' });
    });

    it('parses Admin Operations coupon manager routes and preserves canonical permalink', () => {
      expect(buildPermalink('admin-coupons')).toBe('#/admin/coupons');

      globalThis.window.location.hash = '#/admin/coupons';
      expect(parseRouteFromLocation()).toEqual({ tab: 'admin-coupons', subTab: 'profile' });

      globalThis.window.location.hash = '#/admin-coupons';
      expect(parseRouteFromLocation()).toEqual({ tab: 'admin-coupons', subTab: 'profile' });

      globalThis.window.location.hash = '#/admin-operations';
      expect(parseRouteFromLocation()).toEqual({ tab: 'admin-coupons', subTab: 'profile' });

      globalThis.window.location.hash = '#/coupons';
      expect(parseRouteFromLocation()).toEqual({ tab: 'admin-coupons', subTab: 'profile' });
    });
  });

  describe('commitHashNavigation', () => {
    it('pushes list permalink and dispatches hashchange and popstate events when leaving a record detail URL', () => {
      const dispatched = [];
      const historyCalls = [];

      globalThis.window.location.hash = '#/invoices/inv-123';
      globalThis.window.history = {
        pushState: (state, title, url) => {
          historyCalls.push({ method: 'pushState', state, title, url });
          globalThis.window.location.hash = url;
        },
        replaceState: (state, title, url) => {
          historyCalls.push({ method: 'replaceState', state, title, url });
          globalThis.window.location.hash = url;
        },
      };
      globalThis.window.dispatchEvent = (evt) => {
        dispatched.push(evt.type);
        return true;
      };

      commitHashNavigation('#/invoices', { tab: 'invoices', subTab: 'profile' });

      expect(historyCalls).toEqual([
        {
          method: 'pushState',
          state: { tab: 'invoices', subTab: 'profile' },
          title: '',
          url: '#/invoices',
        },
      ]);
      expect(globalThis.window.location.hash).toBe('#/invoices');
      expect(dispatched).toEqual(['hashchange', 'popstate']);
    });

    it('still dispatches hashchange and popstate when already on the target module hash (e.g. closing in-page drawers)', () => {
      const dispatched = [];
      const historyCalls = [];

      globalThis.window.location.hash = '#/inventory';
      globalThis.window.history = {
        pushState: (state, title, url) => historyCalls.push({ method: 'pushState', url }),
        replaceState: (state, title, url) => historyCalls.push({ method: 'replaceState', url }),
      };
      globalThis.window.dispatchEvent = (evt) => {
        dispatched.push(evt.type);
        return true;
      };

      commitHashNavigation('#/inventory', { tab: 'inventory', subTab: 'profile' });

      expect(historyCalls).toEqual([]);
      expect(dispatched).toEqual(['hashchange', 'popstate']);
    });
  });
});
