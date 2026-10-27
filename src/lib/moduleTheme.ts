import React from 'react';
import {
  Receipt,
  Users,
  Package,
  FileSpreadsheet,
  CreditCard,
  Building2,
  ShoppingBag,
  Boxes,
  Workflow,
  Send,
  Cpu,
  Printer,
  BarChart3,
  LayoutDashboard,
  Settings,
  Truck,
  type LucideIcon,
} from 'lucide-react';

export interface ModuleThemeDefinition {
  id: string;
  key: string; // uppercase alias for entityType (e.g. 'PAYMENTS')
  label: string;
  singularLabel: string;
  icon: LucideIcon;
  iconColor: string; // e.g. 'text-violet-600 dark:text-violet-400'
  iconBg: string; // e.g. 'bg-violet-500/10'
  badgeBg: string; // e.g. 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 border-violet-200/60 dark:border-violet-800/40'
  borderAccent: string; // e.g. 'hover:border-violet-500/50'
  accentTone: 'blue' | 'emerald' | 'amber' | 'indigo' | 'violet' | 'rose' | 'pink' | 'teal' | 'cyan' | 'slate';
}

export const MODULE_THEMES: Record<string, ModuleThemeDefinition> = {
  overview: {
    id: 'overview',
    key: 'OVERVIEW',
    label: 'Dashboard',
    singularLabel: 'Dashboard',
    icon: LayoutDashboard,
    iconColor: 'text-blue-600 dark:text-blue-400',
    iconBg: 'bg-blue-500/10',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/40',
    borderAccent: 'hover:border-blue-500/50',
    accentTone: 'blue',
  },
  reports: {
    id: 'reports',
    key: 'REPORTS',
    label: 'Reports & Audits',
    singularLabel: 'Report',
    icon: BarChart3,
    iconColor: 'text-blue-600 dark:text-blue-400',
    iconBg: 'bg-blue-500/10',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/40',
    borderAccent: 'hover:border-blue-500/50',
    accentTone: 'blue',
  },
  customers: {
    id: 'customers',
    key: 'CUSTOMERS',
    label: 'Customers & Clients',
    singularLabel: 'Customer',
    icon: Users,
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    iconBg: 'bg-emerald-500/10',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40',
    borderAccent: 'hover:border-emerald-500/50',
    accentTone: 'emerald',
  },
  products: {
    id: 'products',
    key: 'PRODUCTS',
    label: 'Products & Pricing Catalog',
    singularLabel: 'Product',
    icon: Package,
    iconColor: 'text-amber-600 dark:text-amber-400',
    iconBg: 'bg-amber-500/10',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/40',
    borderAccent: 'hover:border-amber-500/50',
    accentTone: 'amber',
  },
  invoices: {
    id: 'invoices',
    key: 'INVOICES',
    label: 'Sales Invoices',
    singularLabel: 'Invoice',
    icon: Receipt,
    iconColor: 'text-blue-600 dark:text-blue-400',
    iconBg: 'bg-blue-500/10',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/40',
    borderAccent: 'hover:border-blue-500/50',
    accentTone: 'blue',
  },
  quotations: {
    id: 'quotations',
    key: 'QUOTATIONS',
    label: 'Quotations & Estimates',
    singularLabel: 'Quotation',
    icon: FileSpreadsheet,
    iconColor: 'text-indigo-600 dark:text-indigo-400',
    iconBg: 'bg-indigo-500/10',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/40',
    borderAccent: 'hover:border-indigo-500/50',
    accentTone: 'indigo',
  },
  payments: {
    id: 'payments',
    key: 'PAYMENTS',
    label: 'Payments & Collections',
    singularLabel: 'Payment',
    icon: CreditCard,
    iconColor: 'text-violet-600 dark:text-violet-400',
    iconBg: 'bg-violet-500/10',
    badgeBg: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 border-violet-200/60 dark:border-violet-800/40',
    borderAccent: 'hover:border-violet-500/50',
    accentTone: 'violet',
  },
  expenses: {
    id: 'expenses',
    key: 'EXPENSES',
    label: 'Business Expenses',
    singularLabel: 'Expense',
    icon: Receipt,
    iconColor: 'text-rose-600 dark:text-rose-400',
    iconBg: 'bg-rose-500/10',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200/60 dark:border-rose-800/40',
    borderAccent: 'hover:border-rose-500/50',
    accentTone: 'rose',
  },
  inventory: {
    id: 'inventory',
    key: 'INVENTORY',
    label: 'Inventory & Stock Ledger',
    singularLabel: 'Stock Item',
    icon: Boxes,
    iconColor: 'text-teal-600 dark:text-teal-400',
    iconBg: 'bg-teal-500/10',
    badgeBg: 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border-teal-200/60 dark:border-teal-800/40',
    borderAccent: 'hover:border-teal-500/50',
    accentTone: 'teal',
  },
  accounts: {
    id: 'accounts',
    key: 'ACCOUNTS',
    label: 'Chart of Accounts',
    singularLabel: 'Account',
    icon: Building2,
    iconColor: 'text-indigo-600 dark:text-indigo-400',
    iconBg: 'bg-indigo-500/10',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/40',
    borderAccent: 'hover:border-indigo-500/50',
    accentTone: 'indigo',
  },
  orders: {
    id: 'orders',
    key: 'ORDERS',
    label: 'Sales Orders',
    singularLabel: 'Order',
    icon: ShoppingBag,
    iconColor: 'text-pink-600 dark:text-pink-400',
    iconBg: 'bg-pink-500/10',
    badgeBg: 'bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-400 border-pink-200/60 dark:border-pink-800/40',
    borderAccent: 'hover:border-pink-500/50',
    accentTone: 'pink',
  },
  workflows: {
    id: 'workflows',
    key: 'WORKFLOWS',
    label: 'Workflow Automations',
    singularLabel: 'Workflow',
    icon: Workflow,
    iconColor: 'text-amber-600 dark:text-amber-400',
    iconBg: 'bg-amber-500/10',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/40',
    borderAccent: 'hover:border-amber-500/50',
    accentTone: 'amber',
  },
  communications: {
    id: 'communications',
    key: 'COMMUNICATIONS',
    label: 'Communications & Messaging',
    singularLabel: 'Message',
    icon: Send,
    iconColor: 'text-sky-600 dark:text-sky-400',
    iconBg: 'bg-sky-500/10',
    badgeBg: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400 border-sky-200/60 dark:border-sky-800/40',
    borderAccent: 'hover:border-sky-500/50',
    accentTone: 'cyan',
  },
  'module-builder': {
    id: 'module-builder',
    key: 'CUSTOM_MODULES',
    label: 'Custom Module Builder',
    singularLabel: 'Module',
    icon: Cpu,
    iconColor: 'text-cyan-600 dark:text-cyan-400',
    iconBg: 'bg-cyan-500/10',
    badgeBg: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 border-cyan-200/60 dark:border-cyan-800/40',
    borderAccent: 'hover:border-cyan-500/50',
    accentTone: 'cyan',
  },
  'template-builder': {
    id: 'template-builder',
    key: 'TEMPLATES',
    label: 'Template Builder & PDF',
    singularLabel: 'Template',
    icon: Printer,
    iconColor: 'text-slate-600 dark:text-slate-400',
    iconBg: 'bg-slate-500/10',
    badgeBg: 'bg-slate-50 dark:bg-slate-950/40 text-slate-700 dark:text-slate-400 border-slate-200/60 dark:border-slate-800/40',
    borderAccent: 'hover:border-slate-500/50',
    accentTone: 'slate',
  },
  vendors: {
    id: 'vendors',
    key: 'VENDORS',
    label: 'Vendors & Suppliers',
    singularLabel: 'Vendor',
    icon: Truck,
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    iconBg: 'bg-emerald-500/10',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40',
    borderAccent: 'hover:border-emerald-500/50',
    accentTone: 'emerald',
  },
  settings: {
    id: 'settings',
    key: 'SETTINGS',
    label: 'Settings',
    singularLabel: 'Setting',
    icon: Settings,
    iconColor: 'text-slate-600 dark:text-slate-400',
    iconBg: 'bg-slate-500/10',
    badgeBg: 'bg-slate-50 dark:bg-slate-950/40 text-slate-700 dark:text-slate-400 border-slate-200/60 dark:border-slate-800/40',
    borderAccent: 'hover:border-slate-500/50',
    accentTone: 'slate',
  },
};

/**
 * Retrieves the theme definition for a given module ID (case-insensitive) or entityType key.
 */
export function getModuleTheme(moduleKeyOrId: string): ModuleThemeDefinition {
  if (!moduleKeyOrId) return MODULE_THEMES.overview;

  const normalized = moduleKeyOrId.toLowerCase().trim();
  if (MODULE_THEMES[normalized]) {
    return MODULE_THEMES[normalized];
  }

  // Check by uppercase key alias (e.g. 'PAYMENTS' -> 'payments')
  const found = Object.values(MODULE_THEMES).find(
    (t) => t.key.toLowerCase() === normalized || t.id.toLowerCase() === normalized
  );

  return found || MODULE_THEMES.overview;
}
