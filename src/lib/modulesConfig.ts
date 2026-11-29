export type NavModuleGroup = 'WORKSPACE' | 'SYSTEM MODULES' | 'AUTOMATION & MESSAGING';

export interface NavModuleMeta {
  key: string;
  label: string;
  group: NavModuleGroup;
  description: string;
  apiName?: string;
}

export interface ModuleNavigationConfig {
  order: string[];
  hidden: string[];
}

export const NAV_MODULES_META: NavModuleMeta[] = [
  { key: 'overview', label: 'Dashboard', group: 'WORKSPACE', description: 'KPI overview and billing setup checklist' },
  { key: 'reports', label: 'Reports', group: 'WORKSPACE', description: 'Financial, GSTR-1/3B & operational reports' },
  { key: 'customers', label: 'Customers', group: 'SYSTEM MODULES', description: 'Buyers, contacts & GST profiles', apiName: 'customers' },
  { key: 'products', label: 'Products', group: 'SYSTEM MODULES', description: 'Item catalog, HSN codes & pricing', apiName: 'products' },
  { key: 'invoices', label: 'Invoices', group: 'SYSTEM MODULES', description: 'Sales invoices, PDF studio & POS billing', apiName: 'invoices' },
  { key: 'quotations', label: 'Quotations', group: 'SYSTEM MODULES', description: 'Estimates, quotes & 1-click conversion', apiName: 'quotations' },
  { key: 'payments', label: 'Payments', group: 'SYSTEM MODULES', description: 'Collections, receipts & refunds', apiName: 'payments' },
  { key: 'expenses', label: 'Expenses', group: 'SYSTEM MODULES', description: 'Bills, vendor payouts & overhead tracking', apiName: 'expenses' },
  { key: 'inventory', label: 'Inventory', group: 'SYSTEM MODULES', description: 'Stock levels & movement ledger', apiName: 'inventory' },
  { key: 'accounts', label: 'Accounts', group: 'SYSTEM MODULES', description: 'Chart of accounts & bank/cash balances', apiName: 'accounts' },
  { key: 'orders', label: 'Orders', group: 'SYSTEM MODULES', description: 'Sales orders & fulfillment tracking', apiName: 'orders' },
  { key: 'workflows', label: 'Workflows', group: 'AUTOMATION & MESSAGING', description: 'Automated billing rules & triggers' },
  { key: 'communications', label: 'Communications', group: 'AUTOMATION & MESSAGING', description: 'Email, WhatsApp & notification logs' },
];

export const DEFAULT_MODULE_NAV_CONFIG: ModuleNavigationConfig = {
  order: NAV_MODULES_META.map((m) => m.key),
  hidden: [],
};

export function normalizeModuleNavigationConfig(raw?: Partial<ModuleNavigationConfig> | null): ModuleNavigationConfig {
  const defaultOrder = DEFAULT_MODULE_NAV_CONFIG.order;
  const incomingOrder = Array.isArray(raw?.order)
    ? Array.from(new Set(raw.order.map((k) => String(k || '').trim()).filter(Boolean)))
    : [];
  const mergedOrder = [
    ...incomingOrder.filter((k) => defaultOrder.includes(k) || k.startsWith('custom:')),
    ...defaultOrder.filter((k) => !incomingOrder.includes(k)),
  ];
  const incomingHidden = Array.isArray(raw?.hidden)
    ? Array.from(new Set(raw.hidden.map((k) => String(k || '').trim()).filter(Boolean)))
    : [];

  return {
    order: mergedOrder,
    hidden: incomingHidden,
  };
}

export function getOrderedModulesForDisplay(config?: Partial<ModuleNavigationConfig> | null): Array<NavModuleMeta & { hidden: boolean }> {
  const normalized = normalizeModuleNavigationConfig(config);
  const metaMap = new Map(NAV_MODULES_META.map((m) => [m.key, m]));
  const hiddenSet = new Set(normalized.hidden);

  return normalized.order
    .map((key) => {
      const meta = metaMap.get(key);
      if (!meta) return null;
      return { ...meta, hidden: hiddenSet.has(key) };
    })
    .filter(Boolean) as Array<NavModuleMeta & { hidden: boolean }>;
}
