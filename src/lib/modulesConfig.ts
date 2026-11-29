export type NavModuleGroup = 'SYSTEM MODULES';

export interface NavModuleMeta {
  key: string;
  label: string;
  group: NavModuleGroup;
  description: string;
  apiName?: string;
  isSystem: true;
}

export interface CustomModuleSummary {
  id: string;
  api_name: string;
  label_plural: string;
  label_singular?: string;
  description?: string;
  icon?: string;
  status?: string;
}

export interface ModuleNavigationConfig {
  order: string[];
  hidden: string[];
}

export interface OrderedFormModuleItem {
  key: string;
  label: string;
  description: string;
  isSystem: boolean;
  hidden: boolean;
  apiName?: string;
  customModule?: CustomModuleSummary;
}

/** Fixed shell sections that are never part of the reorderable/removable form modules list. */
export const FIXED_NON_FORM_MODULE_KEYS = new Set([
  'overview',
  'reports',
  'workflows',
  'communications',
]);

export function customModuleNavKey(apiName: string): string {
  return `custom:${String(apiName || '').trim()}`;
}

export const NAV_MODULES_META: NavModuleMeta[] = [
  { key: 'customers', label: 'Customers', group: 'SYSTEM MODULES', description: 'Buyers, contacts & GST profiles', apiName: 'customers', isSystem: true },
  { key: 'products', label: 'Products', group: 'SYSTEM MODULES', description: 'Item catalog, HSN codes & pricing', apiName: 'products', isSystem: true },
  { key: 'invoices', label: 'Invoices', group: 'SYSTEM MODULES', description: 'Sales invoices, PDF studio & POS billing', apiName: 'invoices', isSystem: true },
  { key: 'quotations', label: 'Quotations', group: 'SYSTEM MODULES', description: 'Estimates, quotes & 1-click conversion', apiName: 'quotations', isSystem: true },
  { key: 'payments', label: 'Payments', group: 'SYSTEM MODULES', description: 'Collections, receipts & refunds', apiName: 'payments', isSystem: true },
  { key: 'expenses', label: 'Expenses', group: 'SYSTEM MODULES', description: 'Bills, vendor payouts & overhead tracking', apiName: 'expenses', isSystem: true },
  { key: 'inventory', label: 'Inventory', group: 'SYSTEM MODULES', description: 'Stock levels & movement ledger', apiName: 'inventory', isSystem: true },
  { key: 'accounts', label: 'Accounts', group: 'SYSTEM MODULES', description: 'Chart of accounts & bank/cash balances', apiName: 'accounts', isSystem: true },
  { key: 'orders', label: 'Orders', group: 'SYSTEM MODULES', description: 'Sales orders & fulfillment tracking', apiName: 'orders', isSystem: true },
];

export const DEFAULT_MODULE_NAV_CONFIG: ModuleNavigationConfig = {
  order: NAV_MODULES_META.map((m) => m.key),
  hidden: [],
};

export function normalizeModuleNavigationConfig(
  raw?: Partial<ModuleNavigationConfig> | null,
  customModules?: CustomModuleSummary[]
): ModuleNavigationConfig {
  const defaultOrder = DEFAULT_MODULE_NAV_CONFIG.order;
  const activeCustomKeys = Array.isArray(customModules)
    ? customModules
        .filter((m) => !m.status || String(m.status).toUpperCase() === 'ACTIVE')
        .map((m) => customModuleNavKey(m.api_name))
    : [];
  const activeCustomSet = new Set(activeCustomKeys);
  const hasCustomCatalog = Array.isArray(customModules);

  const incomingOrder = Array.isArray(raw?.order)
    ? Array.from(new Set(raw.order.map((k) => String(k || '').trim()).filter(Boolean)))
    : [];

  const filteredIncoming = incomingOrder.filter((k) => {
    if (FIXED_NON_FORM_MODULE_KEYS.has(k)) return false;
    if (defaultOrder.includes(k)) return true;
    if (k.startsWith('custom:')) {
      return hasCustomCatalog ? activeCustomSet.has(k) : true;
    }
    return false;
  });

  const mergedOrder = [
    ...filteredIncoming,
    ...defaultOrder.filter((k) => !filteredIncoming.includes(k)),
    ...activeCustomKeys.filter((k) => !filteredIncoming.includes(k)),
  ];

  // Only system form modules can be hidden and added back; custom modules use permanent delete.
  const incomingHidden = Array.isArray(raw?.hidden)
    ? Array.from(
        new Set(
          raw.hidden
            .map((k) => String(k || '').trim())
            .filter((k) => Boolean(k) && defaultOrder.includes(k))
        )
      )
    : [];

  return {
    order: mergedOrder,
    hidden: incomingHidden,
  };
}

export function getOrderedModulesForDisplay(
  config?: Partial<ModuleNavigationConfig> | null,
  customModules: CustomModuleSummary[] = []
): OrderedFormModuleItem[] {
  const normalized = normalizeModuleNavigationConfig(config, customModules);
  const systemMap = new Map(NAV_MODULES_META.map((m) => [m.key, m]));
  const customMap = new Map(
    customModules.map((m) => [customModuleNavKey(m.api_name), m])
  );
  const hiddenSet = new Set(normalized.hidden);

  return normalized.order
    .map((key): OrderedFormModuleItem | null => {
      const sysMeta = systemMap.get(key);
      if (sysMeta) {
        return {
          key: sysMeta.key,
          label: sysMeta.label,
          description: sysMeta.description,
          isSystem: true,
          hidden: hiddenSet.has(key),
          apiName: sysMeta.apiName,
        };
      }
      const customMod = customMap.get(key);
      if (customMod) {
        return {
          key,
          label: customMod.label_plural || customMod.label_singular || customMod.api_name,
          description: customMod.description || `Custom module (${customMod.api_name})`,
          isSystem: false,
          hidden: false,
          apiName: customMod.api_name,
          customModule: customMod,
        };
      }
      return null;
    })
    .filter(Boolean) as OrderedFormModuleItem[];
}
