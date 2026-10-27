import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  buildPermalink,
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
      expect(buildPermalink('template-builder')).toBe('#/templates');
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
      expect(parseRouteFromLocation()).toEqual({ tab: 'template-builder', subTab: 'profile' });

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

    it('falls back to localStorage when reload occurs without URL hash', () => {
      globalThis.window.location.hash = '';
      globalThis.localStorage.setItem('billing_active_tab', 'payments');
      expect(parseRouteFromLocation()).toEqual({ tab: 'payments', subTab: 'profile' });

      globalThis.localStorage.setItem('billing_active_tab', 'settings');
      globalThis.localStorage.setItem('billing_settings_subtab', 'appearance');
      expect(parseRouteFromLocation()).toEqual({ tab: 'settings', subTab: 'appearance' });
    });

    it('falls back to default overview when both URL and localStorage are empty', () => {
      globalThis.window.location.hash = '';
      globalThis.localStorage.clear();
      expect(parseRouteFromLocation()).toEqual({ tab: 'overview', subTab: 'profile' });
    });
  });
});
