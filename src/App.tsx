import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Building2,
  ShieldCheck,
  Activity,
  Layers,
  FileText,
  LogOut,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  Database,
  Lock,
  RefreshCw,
  Clock,
  Server,
  ExternalLink,
  Users,
  Settings,
  Receipt,
  UserPlus,
  Hash,
  MapPin,
  FileCheck2,
  Plus,
  Trash2,
  Edit2,
  Check,
  AlertTriangle,
  ShoppingBag,
  Truck,
  CheckSquare,
  Contact,
  Cpu,
  Boxes,
  Printer,
  Sparkles,
  RotateCcw,
  Type,
  Sliders,
  Search,
  Bell,
  BellPlus,
  BookOpen,
  MailOpen,
  PanelLeft,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  LayoutDashboard,
  BarChart3,
  TrendingUp,
  UserCheck,
  Building,
  Target,
  Calendar,
  CreditCard,
  Package,
  GitBranch,
  X,
  Workflow,
  FileMinus,
  Briefcase,
  DollarSign,
  ArrowRight,
  FileSpreadsheet,
  Send,
  Image as ImageIcon,
  Columns,
  Eye,
  Phone,
  Mail,
  Zap,
  Star,
  Menu,
  Copy,
  Crown,
  Ticket,
} from 'lucide-react';

import { cn, getCurrencySymbol } from '@/lib/utils';
import { syncDocumentThemeBranding, useThemeBrandAssets } from '@/lib/brandTheme';
import {
  Sidebar,
  SidebarDrawer,
  SidebarGroup,
  SidebarItem,
  type SidebarActiveStyle,
  type SidebarHoverStyle,
  type SidebarIconStyle,
  type SidebarHeaderStyle,
  SIDEBAR_ACTIVE_STYLE_OPTIONS,
  SIDEBAR_HOVER_STYLE_OPTIONS,
} from '@/components/ui/sidebar';

export type ContentWidthMode = 'compact' | 'contained' | 'wide' | 'extra-wide' | 'ultrawide' | 'full' | 'custom';
import { ChunkLoadFallback } from '@/components/common/ChunkLoadFallback';
import { LazyEmailComposerHost } from '@/components/common/LazyEmailComposerHost';
import {
  getPortalInvoiceTokenFromLocation,
  getPublicLegalPageFromLocation,
  type PublicLegalPage,
} from '@/lib/publicRoutes';
import type { SubscriptionSnapshot, SubscriptionSubSection } from '@/components/views/SubscriptionView';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Avatar } from '@/components/ui/avatar';
import { AuthCard, LoginForm } from '@/components/ui/auth';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RoleChip, type Role } from '@/components/ui/role-chip';
import { Badge } from '@/components/ui/badge';
import { InlineError } from '@/components/ui/inline-error';
import { validateGSTIN, DEFAULT_GST_COMPLIANCE_CONFIG, type GstComplianceConfig } from '@/lib/gst';
import {
  DEFAULT_MODULE_NAV_CONFIG,
  normalizeModuleNavigationConfig,
  getOrderedModulesForDisplay,
  type CustomModuleSummary,
  type ModuleNavigationConfig,
} from '@/lib/modulesConfig';
const SidebarCustomizerModal = React.lazy(() =>
  import('@/components/common/SidebarCustomizerModal').then((m) => ({ default: m.SidebarCustomizerModal }))
);
const CustomersView = React.lazy(() =>
  import('@/components/views/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const VendorsView = React.lazy(() =>
  import('@/components/views/VendorsView').then((m) => ({ default: m.VendorsView }))
);
const ProductsView = React.lazy(() =>
  import('@/components/views/ProductsView').then((m) => ({ default: m.ProductsView }))
);
const TasksView = React.lazy(() =>
  import('@/components/views/TasksView').then((m) => ({ default: m.TasksView }))
);
const ModuleBuilderView = React.lazy(() =>
  import('@/components/views/ModuleBuilderView').then((m) => ({ default: m.ModuleBuilderView }))
);
const CustomRecordsView = React.lazy(() =>
  import('@/components/views/CustomRecordsView').then((m) => ({ default: m.CustomRecordsView }))
);
const TemplateBuilderView = React.lazy(() =>
  import('@/components/views/TemplateBuilderView').then((m) => ({ default: m.TemplateBuilderView }))
);
const OverviewDashboardView = React.lazy(() =>
  import('@/components/views/OverviewDashboardView').then((m) => ({ default: m.OverviewDashboardView }))
);
const InvoicesView = React.lazy(() =>
  import('@/components/views/InvoicesView').then((m) => ({ default: m.InvoicesView }))
);
const PaymentsView = React.lazy(() =>
  import('@/components/views/PaymentsView').then((m) => ({ default: m.PaymentsView }))
);
const AccountsView = React.lazy(() =>
  import('@/components/views/AccountsView').then((m) => ({ default: m.AccountsView }))
);
const OrdersView = React.lazy(() =>
  import('@/components/views/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const QuotationsView = React.lazy(() =>
  import('@/components/views/QuotationsView').then((m) => ({ default: m.QuotationsView }))
);
const ExpensesView = React.lazy(() =>
  import('@/components/views/ExpensesView').then((m) => ({ default: m.ExpensesView }))
);
const InventoryView = React.lazy(() =>
  import('@/components/views/InventoryView').then((m) => ({ default: m.InventoryView }))
);
const WorkflowsView = React.lazy(() =>
  import('@/components/views/WorkflowsView').then((m) => ({ default: m.WorkflowsView }))
);
const CommunicationsView = React.lazy(() =>
  import('@/components/views/CommunicationsView').then((m) => ({ default: m.CommunicationsView }))
);
const ReportsView = React.lazy(() =>
  import('@/components/views/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const LandingAndAuthView = React.lazy(() =>
  import('@/components/views/LandingAndAuthView').then((m) => ({ default: m.LandingAndAuthView }))
);
const PublicLegalView = React.lazy(() =>
  import('@/components/views/PublicLegalView').then((m) => ({ default: m.PublicLegalView }))
);
const PublicInvoicePortalView = React.lazy(() =>
  import('@/components/views/PublicInvoicePortalView').then((m) => ({ default: m.PublicInvoicePortalView }))
);
const SettingsView = React.lazy(() =>
  import('@/components/views/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const SubscriptionView = React.lazy(() =>
  import('@/components/views/SubscriptionView').then((m) => ({ default: m.SubscriptionView }))
);
const CouponManagerView = React.lazy(() =>
  import('@/components/views/CouponManagerView').then((m) => ({ default: m.CouponManagerView }))
);
const NotificationsRemindersView = React.lazy(() =>
  import('@/components/views/NotificationsRemindersView').then((m) => ({ default: m.NotificationsRemindersView }))
);
import { applyButtonThemes, applyFreezeScreenTheme, SAVE_BUTTON_PRESETS, CANCEL_BUTTON_PRESETS } from '@/lib/theme';
import { notifySuccess, notifyError, sanitizeErrorMessage } from '@/lib/notify';
import { GlobalToastHost } from '@/components/common/ToastHost';
const QuickReminderDrawer = React.lazy(() =>
  import('@/components/common/QuickReminderDrawer').then((m) => ({ default: m.QuickReminderDrawer }))
);
import { openEmailCompose } from '@/lib/emailCompose';
const UserManualModal = React.lazy(() =>
  import('@/components/common/UserManualModal').then((m) => ({ default: m.UserManualModal }))
);
import {
  NOTIFICATIONS_UPDATED_EVENT,
  OPEN_QUICK_REMINDER_EVENT,
  type OpenQuickReminderOptions,
} from '@/lib/quickReminder';
import { appConfirm } from '@/lib/appDialog';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { writeCachedInvoiceSequence } from '@/lib/invoiceSequenceCache';
import {
  formatAppDate,
  formatAppTime,
  resetUserDateTimePreferences,
  setUserDateTimePreferences,
  useUserDateTimePreferences,
  type UserDateFormat,
  type UserTimeFormat,
} from '@/lib/dateTimeFormat';

interface User {
  id: string;
  email: string;
  displayName: string;
  status: string;
  imageUrl?: string | null;
  image_url?: string | null;
  dateFormat?: UserDateFormat;
  timeFormat?: UserTimeFormat;
}

interface Company {
  id: string;
  legalName: string;
  displayName: string;
  countryCode: string;
  timezone: string;
  baseCurrency: string;
  role?: string;
}

interface CompanyProfile {
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state_region?: string;
  postal_code?: string;
  contact_phone?: string;
  contact_email?: string;
  website?: string;
  logo_file_id?: string | null;
  financial_year_start_month?: number;
}

interface GSTProfile {
  legal_name: string;
  trade_name?: string;
  gstin: string;
  registration_type: string;
  state_code: string;
  state_name: string;
  verification_status: string;
  is_composition: boolean;
}

interface DocumentSequence {
  id: string;
  document_type: string;
  prefix: string;
  next_number: number;
  padding_width: number;
  active: boolean;
}

interface CompanyMember {
  id: string;
  email: string;
  displayName: string;
  userStatus: string;
  membershipStatus: string;
  joinedAt: string;
  role: {
    id: string;
    name: string;
    isSystem: boolean;
  };
}

interface SetupStatus {
  progressPercent: number;
  completedCount: number;
  totalCount: number;
  isFullySetup: boolean;
  checklist: Array<{
    key: string;
    label: string;
    description: string;
    completed: boolean;
    tab: string;
  }>;
}

interface AuditEvent {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: any;
  ip_address: string;
  occurred_at: string;
  actor_name?: string;
  actor_email?: string;
}

interface ModuleItem {
  id: string;
  module_key: string;
  display_name: string;
  description: string;
  icon: string;
  is_system: boolean;
  status: string;
}

export type AppTab =
  | 'overview'
  | 'settings'
  | 'users'
  | 'rbac'
  | 'modules'
  | 'audit'
  | 'health'
  | 'customers'
  | 'vendors'
  | 'products'
  | 'tasks'
  | 'module-builder'
  | 'custom-records'
  | 'template-builder'
  | 'reports'
  | 'invoices'
  | 'quotations'
  | 'payments'
  | 'expenses'
  | 'inventory'
  | 'accounts'
  | 'orders'
  | 'workflows'
  | 'communications'
  | 'notifications'
  | 'subscription'
  | 'admin-coupons';

export type SettingsSubTab =
  | 'company_details'
  | 'user_profile'
  | 'all_users'
  | 'thermal_print'
  | 'barcode'
  | 'signatures'
  | 'notes_terms'
  | 'auto_reminders'
  | 'banks'
  | 'wallet'
  | 'billing'
  | 'ai'
  | 'payment_gateway'
  | 'tally'
  | 'api_webhooks'
  | 'integrations'
  | 'advanced'
  | 'social_links'
  | 'referral'
  | 'profile'
  | 'logo'
  | 'gst'
  | 'sequences'
  | 'appearance'
  | 'layouts'
  | 'modules'
  | 'module-builder'
  | 'template-builder'
  | 'templates'
  | 'copy_customizations'
  | 'email_smtp'
  | 'users'
  | 'rbac'
  | 'data_import'
  | 'data_export'
  | 'recycle_bin'
  | 'audit'
  | 'health';

export const ROUTE_TO_TAB: Record<string, { tab: AppTab; subTab?: SettingsSubTab }> = {
  copy_customizations: { tab: 'settings', subTab: 'copy_customizations' },
  'copy-customizations': { tab: 'settings', subTab: 'copy_customizations' },
  email_smtp: { tab: 'settings', subTab: 'email_smtp' },
  'email-smtp': { tab: 'settings', subTab: 'email_smtp' },
  overview: { tab: 'overview' },
  dashboard: { tab: 'overview' },
  reports: { tab: 'reports' },
  customers: { tab: 'customers' },
  vendors: { tab: 'vendors' },
  products: { tab: 'products' },
  invoices: { tab: 'invoices' },
  invoice: { tab: 'invoices' },
  quotations: { tab: 'quotations' },
  quotation: { tab: 'quotations' },
  quotes: { tab: 'quotations' },
  payments: { tab: 'payments' },
  payment: { tab: 'payments' },
  expenses: { tab: 'expenses' },
  expense: { tab: 'expenses' },
  inventory: { tab: 'inventory' },
  stock: { tab: 'inventory' },
  accounts: { tab: 'accounts' },
  account: { tab: 'accounts' },
  orders: { tab: 'orders' },
  order: { tab: 'orders' },
  workflows: { tab: 'workflows' },
  workflow: { tab: 'workflows' },
  communications: { tab: 'communications' },
  communication: { tab: 'communications' },
  messages: { tab: 'communications' },
  messaging: { tab: 'communications' },
  notifications: { tab: 'notifications' },
  notification: { tab: 'notifications' },
  reminders: { tab: 'notifications' },
  reminder: { tab: 'notifications' },
  'custom-modules': { tab: 'module-builder' },
  'module-builder': { tab: 'module-builder' },
  'custom-records': { tab: 'custom-records' },
  'template-builder': { tab: 'settings', subTab: 'templates' },
  templates: { tab: 'settings', subTab: 'templates' },
  settings: { tab: 'settings', subTab: 'profile' },
  'settings/company-details': { tab: 'settings', subTab: 'company_details' },
  'settings/company_details': { tab: 'settings', subTab: 'company_details' },
  'company-details': { tab: 'settings', subTab: 'company_details' },
  'company_details': { tab: 'settings', subTab: 'company_details' },
  'settings/user-profile': { tab: 'settings', subTab: 'user_profile' },
  'settings/user_profile': { tab: 'settings', subTab: 'user_profile' },
  'user-profile': { tab: 'settings', subTab: 'user_profile' },
  'user_profile': { tab: 'settings', subTab: 'user_profile' },
  'settings/profile': { tab: 'settings', subTab: 'profile' },
  'settings/logo': { tab: 'settings', subTab: 'logo' },
  logo: { tab: 'settings', subTab: 'logo' },
  'company-logo': { tab: 'settings', subTab: 'logo' },
  'settings/gst': { tab: 'settings', subTab: 'gst' },
  'settings/sequences': { tab: 'settings', subTab: 'sequences' },
  'settings/preferences': { tab: 'settings', subTab: 'appearance' },
  preferences: { tab: 'settings', subTab: 'appearance' },
  'settings/signatures': { tab: 'settings', subTab: 'signatures' },
  signatures: { tab: 'settings', subTab: 'signatures' },
  'settings/appearance': { tab: 'settings', subTab: 'appearance' },
  'settings/themes': { tab: 'settings', subTab: 'appearance' },
  appearance: { tab: 'settings', subTab: 'appearance' },
  'settings/layouts': { tab: 'settings', subTab: 'layouts' },
  layouts: { tab: 'settings', subTab: 'layouts' },
  'page-layouts': { tab: 'settings', subTab: 'layouts' },
  'form-customization': { tab: 'settings', subTab: 'layouts' },
  'settings/modules': { tab: 'settings', subTab: 'modules' },
  'settings/module-builder': { tab: 'settings', subTab: 'module-builder' },
  'settings/template-builder': { tab: 'settings', subTab: 'templates' },
  'settings/templates': { tab: 'settings', subTab: 'templates' },
  'settings/users': { tab: 'settings', subTab: 'users' },
  'settings/all-users': { tab: 'settings', subTab: 'all_users' },
  'settings/all_users': { tab: 'settings', subTab: 'all_users' },
  'settings/rbac': { tab: 'settings', subTab: 'rbac' },
  'settings/data_import': { tab: 'settings', subTab: 'data_import' },
  'settings/data-import': { tab: 'settings', subTab: 'data_import' },
  'settings/data_export': { tab: 'settings', subTab: 'data_export' },
  'settings/data-export': { tab: 'settings', subTab: 'data_export' },
  'settings/recycle_bin': { tab: 'settings', subTab: 'recycle_bin' },
  'settings/recycle-bin': { tab: 'settings', subTab: 'recycle_bin' },
  'recycle-bin': { tab: 'settings', subTab: 'recycle_bin' },
  'recycle_bin': { tab: 'settings', subTab: 'recycle_bin' },
  'settings/data-administration': { tab: 'settings', subTab: 'data_import' },
  'settings/data_administration': { tab: 'settings', subTab: 'data_import' },
  'data-administration': { tab: 'settings', subTab: 'data_import' },
  'settings/audit': { tab: 'settings', subTab: 'audit' },
  'settings/health': { tab: 'settings', subTab: 'health' },
  'settings/thermal-print': { tab: 'settings', subTab: 'thermal_print' },
  'settings/thermal_print': { tab: 'settings', subTab: 'thermal_print' },
  'settings/barcode': { tab: 'settings', subTab: 'barcode' },
  'settings/notes-terms': { tab: 'settings', subTab: 'notes_terms' },
  'settings/notes_terms': { tab: 'settings', subTab: 'notes_terms' },
  'settings/auto-reminders': { tab: 'settings', subTab: 'auto_reminders' },
  'settings/auto_reminders': { tab: 'settings', subTab: 'auto_reminders' },
  'settings/banks': { tab: 'settings', subTab: 'banks' },
  'settings/wallet': { tab: 'settings', subTab: 'wallet' },
  'settings/billing': { tab: 'subscription' },
  billing: { tab: 'subscription' },
  subscription: { tab: 'subscription' },
  subscriptions: { tab: 'subscription' },
  coupons: { tab: 'admin-coupons' },
  'admin/coupons': { tab: 'admin-coupons' },
  'admin-coupons': { tab: 'admin-coupons' },
  'admin-operations': { tab: 'admin-coupons' },
  'settings/ai': { tab: 'settings', subTab: 'ai' },
  'settings/payment-gateway': { tab: 'settings', subTab: 'payment_gateway' },
  'settings/payment_gateway': { tab: 'settings', subTab: 'payment_gateway' },
  'settings/tally': { tab: 'settings', subTab: 'tally' },
  'settings/api-webhooks': { tab: 'settings', subTab: 'api_webhooks' },
  'settings/api_webhooks': { tab: 'settings', subTab: 'api_webhooks' },
  'settings/integrations': { tab: 'settings', subTab: 'integrations' },
  'settings/advanced': { tab: 'settings', subTab: 'advanced' },
  'settings/social-links': { tab: 'settings', subTab: 'social_links' },
  'settings/social_links': { tab: 'settings', subTab: 'social_links' },
  'settings/referral': { tab: 'settings', subTab: 'referral' },
  users: { tab: 'settings', subTab: 'users' },
  'users-roles': { tab: 'settings', subTab: 'users' },
  rbac: { tab: 'settings', subTab: 'rbac' },
  modules: { tab: 'settings', subTab: 'modules' },
  audit: { tab: 'settings', subTab: 'audit' },
  health: { tab: 'settings', subTab: 'health' },
  tasks: { tab: 'tasks' },
  'invoices/new': { tab: 'invoices' },
  'invoices/create': { tab: 'invoices' },
  'customers/new': { tab: 'customers' },
  'customers/create': { tab: 'customers' },
  'products/new': { tab: 'products' },
  'products/create': { tab: 'products' },
  'orders/new': { tab: 'orders' },
  'orders/create': { tab: 'orders' },
  'quotations/new': { tab: 'quotations' },
  'quotations/create': { tab: 'quotations' },
  'payments/new': { tab: 'payments' },
  'payments/create': { tab: 'payments' },
  'expenses/new': { tab: 'expenses' },
  'expenses/create': { tab: 'expenses' },
};

export const TAB_TO_ROUTE: Record<AppTab, string> = {
  overview: '#/overview',
  reports: '#/reports',
  customers: '#/customers',
  vendors: '#/vendors',
  products: '#/products',
  invoices: '#/invoices',
  quotations: '#/quotations',
  payments: '#/payments',
  expenses: '#/expenses',
  inventory: '#/inventory',
  accounts: '#/accounts',
  orders: '#/orders',
  workflows: '#/workflows',
  communications: '#/communications',
  notifications: '#/notifications',
  subscription: '#/subscription',
  'admin-coupons': '#/admin/coupons',
  'module-builder': '#/custom-modules',
  'custom-records': '#/custom-records',
  'template-builder': '#/settings/templates',
  settings: '#/settings',
  users: '#/users',
  rbac: '#/rbac',
  modules: '#/modules',
  audit: '#/audit',
  health: '#/health',
  tasks: '#/tasks',
};

export function buildPermalink(
  tab: AppTab,
  subTab?: SettingsSubTab,
  action?: 'create' | 'edit' | 'delete',
  detailId?: string,
  customModule?: string
): string {
  if (tab === 'template-builder' || (tab === 'settings' && subTab === 'templates')) {
    if (action === 'create') return '#/template/create';
    if (action === 'edit' && detailId) return `#/template/${detailId}/edit`;
    if (action === 'delete' && detailId) return `#/template/${detailId}/delete`;
    if (detailId) return `#/template/${detailId}`;
    return '#/settings/templates';
  }

  if (tab === 'custom-records') {
    const mod = customModule;
    if (action === 'create') return mod ? `#/records/${mod}/create` : '#/custom-records/create';
    if (action === 'edit' && detailId) return mod ? `#/records/${mod}/${detailId}/edit` : `#/custom-records/${detailId}/edit`;
    if (action === 'delete' && detailId) return mod ? `#/records/${mod}/${detailId}/delete` : `#/custom-records/${detailId}/delete`;
    if (detailId) return mod ? `#/records/${mod}/${detailId}` : `#/custom-records/${detailId}`;
    if (mod) return `#/records/${mod}`;
    return '#/custom-records';
  }

  if (tab === 'module-builder') {
    if (action === 'create') return '#/custom-modules/create';
    if (action === 'edit' && detailId) return `#/custom-modules/${detailId}/edit`;
    if (action === 'delete' && detailId) return `#/custom-modules/${detailId}/delete`;
    if (detailId) return `#/custom-modules/${detailId}`;
    return '#/custom-modules';
  }

  if (tab === 'settings') {
    const s = subTab && subTab !== 'profile' ? subTab : '';
    if (!s) return '#/settings';
    if (action === 'create') return `#/settings/${s}/create`;
    if (action === 'edit' && detailId) return `#/settings/${s}/${detailId}/edit`;
    if (action === 'delete' && detailId) return `#/settings/${s}/${detailId}/delete`;
    if (detailId) return `#/settings/${s}/${detailId}`;
    return `#/settings/${s}`;
  }

  // Standard modules
  if (action === 'create') return `#/${tab}/create`;
  if (action === 'edit' && detailId) return `#/${tab}/${detailId}/edit`;
  if (action === 'delete' && detailId) return `#/${tab}/${detailId}/delete`;
  if (detailId) return `#/${tab}/${detailId}`;
  return TAB_TO_ROUTE[tab] || `#!/${tab}`;
}

export interface ParsedRoute {
  tab: AppTab;
  subTab: SettingsSubTab;
  isCreate?: boolean;
  isEdit?: boolean;
  isDelete?: boolean;
  detailId?: string;
  customModule?: string;
  fieldId?: string;
}

export function parseRouteFromPath(pathOrHash: string): ParsedRoute | null {
  let raw = pathOrHash.replace(/^[#/!]+/, '').trim();
  raw = raw.split('?')[0].split('&')[0];
  const parts = raw.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  const first = parts[0].toLowerCase();

  // 1. Templates: /template/create, /template/:id/edit, /template/:id/delete, /templates/...
  if (first === 'template' || first === 'templates' || first === 'template-builder') {
    if (parts.length === 1 || parts[1] === 'gallery' || parts[1] === 'designer') {
      return { tab: 'settings', subTab: 'templates' };
    }
    if (parts[1] === 'create' || parts[1] === 'new') {
      return { tab: 'settings', subTab: 'templates', isCreate: true };
    }
    const id = parts[1];
    const action = parts[2]?.toLowerCase();
    if (action === 'edit') {
      return { tab: 'settings', subTab: 'templates', detailId: id, isEdit: true };
    }
    if (action === 'delete') {
      return { tab: 'settings', subTab: 'templates', detailId: id, isDelete: true };
    }
    return { tab: 'settings', subTab: 'templates', detailId: id };
  }

  // 2. Custom records: /records/:module/create, /records/:module/:id/edit, /records/:module/:id/delete
  if (first === 'records' || first === 'record' || first === 'custom-records' || first === 'custom-record') {
    const mod = parts[1];
    if (!mod) return { tab: 'custom-records', subTab: 'profile' };
    if (parts[2] === 'create' || parts[2] === 'new') {
      return { tab: 'custom-records', subTab: 'profile', customModule: mod, isCreate: true };
    }
    const id = parts[2];
    const action = parts[3]?.toLowerCase();
    if (action === 'edit') {
      return { tab: 'custom-records', subTab: 'profile', customModule: mod, detailId: id, isEdit: true };
    }
    if (action === 'delete') {
      return { tab: 'custom-records', subTab: 'profile', customModule: mod, detailId: id, isDelete: true };
    }
    if (id) {
      return { tab: 'custom-records', subTab: 'profile', customModule: mod, detailId: id };
    }
    return { tab: 'custom-records', subTab: 'profile', customModule: mod };
  }

  // 3. Module builder / custom-modules: /custom-modules/create, /custom-modules/:id/edit, /custom-modules/:id/fields/create, /custom-modules/:id/fields/:fieldId/edit
  if (first === 'custom-modules' || first === 'custom-module' || first === 'module-builder' || first === 'modules') {
    if (parts.length === 1) return { tab: 'module-builder', subTab: 'profile' };
    if (parts[1] === 'create' || parts[1] === 'new') {
      return { tab: 'module-builder', subTab: 'profile', isCreate: true };
    }
    const modId = parts[1];
    if (parts[2] === 'edit') {
      return { tab: 'module-builder', subTab: 'profile', detailId: modId, isEdit: true };
    }
    if (parts[2] === 'delete') {
      return { tab: 'module-builder', subTab: 'profile', detailId: modId, isDelete: true };
    }
    if (parts[2] === 'fields') {
      if (parts[3] === 'create' || parts[3] === 'new') {
        return { tab: 'module-builder', subTab: 'profile', detailId: modId, isCreate: true, fieldId: 'new' };
      }
      const fieldId = parts[3];
      const fAction = parts[4]?.toLowerCase();
      return {
        tab: 'module-builder',
        subTab: 'profile',
        detailId: modId,
        fieldId,
        isEdit: fAction === 'edit',
        isDelete: fAction === 'delete',
      };
    }
    return { tab: 'module-builder', subTab: 'profile', detailId: modId };
  }

  // 4. Settings: /settings/:subtab/create, /settings/:subtab/:id/edit, /settings/:subtab/:id/delete
  if (first === 'settings') {
    const rawSub = parts[1] || 'profile';
    const normalizedSub = rawSub.replace(/-/g, '_').toLowerCase();
    const mappedSub = normalizedSub === 'preferences'
      ? 'appearance'
      : normalizedSub === 'data_administration'
      ? 'data_import'
      : normalizedSub;
    const cleanSub = mappedSub as SettingsSubTab;
    if ((cleanSub as any) === 'billing' || (cleanSub as any) === 'subscription') {
      return { tab: 'subscription', subTab: 'profile' };
    }
    if (cleanSub === 'templates' || (cleanSub as any) === 'template_builder') {
      if (parts[2] === 'create' || parts[2] === 'new') {
        return { tab: 'settings', subTab: 'templates', isCreate: true };
      }
      if (parts[2] === 'gallery' || parts[2] === 'designer') {
        return { tab: 'settings', subTab: 'templates' };
      }
      const id = parts[2];
      const action = parts[3]?.toLowerCase();
      if (action === 'edit') return { tab: 'settings', subTab: 'templates', detailId: id, isEdit: true };
      if (action === 'delete') return { tab: 'settings', subTab: 'templates', detailId: id, isDelete: true };
      if (id) return { tab: 'settings', subTab: 'templates', detailId: id };
      return { tab: 'settings', subTab: 'templates' };
    }
    if (parts[2] === 'create' || parts[2] === 'new') {
      return { tab: 'settings', subTab: cleanSub, isCreate: true };
    }
    const id = parts[2];
    const action = parts[3]?.toLowerCase();
    if (action === 'edit') return { tab: 'settings', subTab: cleanSub, detailId: id, isEdit: true };
    if (action === 'delete') return { tab: 'settings', subTab: cleanSub, detailId: id, isDelete: true };
    if (id) return { tab: 'settings', subTab: cleanSub, detailId: id };
    return { tab: 'settings', subTab: cleanSub };
  }

  // 4b. Customization Transfer: /accept-transfer/:token or /accept-customization-transfer/:token
  if (first === 'accept-transfer' || first === 'accept-customization-transfer') {
    return { tab: 'settings', subTab: 'copy_customizations', detailId: parts[1] };
  }

  if (first === 'admin' || first === 'admin-coupons' || first === 'admin-operations') {
    const sub = parts[1]?.toLowerCase();
    if (!sub || sub === 'coupons' || sub === 'coupon-manager') {
      return { tab: 'admin-coupons', subTab: 'profile' };
    }
  }

  // 5. Standard modules: /invoices/create, /invoices/:id/edit, /invoices/:id/delete, /customers/...
  const standardModules: Record<string, AppTab> = {
    invoices: 'invoices', invoice: 'invoices',
    customers: 'customers', customer: 'customers',
    products: 'products', product: 'products',
    orders: 'orders', order: 'orders',
    quotations: 'quotations', quotation: 'quotations', quotes: 'quotations',
    payments: 'payments', payment: 'payments',
    expenses: 'expenses', expense: 'expenses',
    inventory: 'inventory', stock: 'inventory',
    accounts: 'accounts', account: 'accounts',
    vendors: 'vendors', vendor: 'vendors',
    tasks: 'tasks', task: 'tasks',
    workflows: 'workflows', workflow: 'workflows',
    communications: 'communications', communication: 'communications',
    notifications: 'notifications', notification: 'notifications', reminders: 'notifications', reminder: 'notifications',
    overview: 'overview', dashboard: 'overview',
    reports: 'reports',
    rbac: 'rbac',
    audit: 'audit',
    health: 'health',
  };

  if (first === 'pos') {
    return { tab: 'invoices', subTab: 'pos' as any };
  }

  if (standardModules[first]) {
    const tab = standardModules[first];
    if (parts.length === 1) return { tab, subTab: 'profile' };
    if (tab === 'invoices' && parts[1]?.toLowerCase() === 'pos') {
      return { tab: 'invoices', subTab: 'pos' as any };
    }
    if (parts[1] === 'create' || parts[1] === 'new') {
      return { tab, subTab: 'profile', isCreate: true };
    }
    if (parts[1] === 'edit' && parts[2]) {
      return { tab, subTab: 'profile', detailId: parts[2], isEdit: true };
    }
    const id = parts[1];
    const action = parts[2]?.toLowerCase();
    if (action === 'edit') return { tab, subTab: 'profile', detailId: id, isEdit: true };
    if (action === 'delete') return { tab, subTab: 'profile', detailId: id, isDelete: true };
    return { tab, subTab: 'profile', detailId: id };
  }

  if (ROUTE_TO_TAB[first]) {
    const match = ROUTE_TO_TAB[first];
    return { tab: match.tab, subTab: match.subTab || 'profile' };
  }

  return null;
}

export function parseRouteFromLocation(): ParsedRoute {
  if (typeof window === 'undefined') {
    return { tab: 'overview', subTab: 'profile' };
  }

  // 1. Try URL hash first (e.g. "#/template/create", "#/records/fleet_vehicles/100000000000/edit")
  const rawHash = (window.location.hash || '').replace(/^[#/!]+/, '').trim();
  const rawPath = (window.location.pathname || '').replace(/^\/+/, '').trim();
  const rawTarget = rawHash || (rawPath !== 'index.html' ? rawPath : '');

  if (rawTarget) {
    const parsed = parseRouteFromPath(rawTarget);
    if (parsed) return parsed;
  }

  // 2. Bare root URL (e.g. https://inaiyakanakku.com/) defaults to Dashboard (overview)
  return { tab: 'overview', subTab: 'profile' };
}

function ResponsiveSidebarBrand({
  collapsed,
  logoSrc,
  iconSrc,
}: {
  collapsed: boolean;
  logoSrc: string;
  iconSrc: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [narrowContainer, setNarrowContainer] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = (width: number) => {
      if (width > 0) setNarrowContainer(width < 120);
    };
    check(el.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        check(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const showCompactIcon = collapsed || narrowContainer;

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex items-center min-w-0 w-full',
        showCompactIcon ? 'justify-center py-1 px-0' : 'py-2 px-2.5'
      )}
    >
      {showCompactIcon ? (
        <img
          src={iconSrc}
          alt="Inaiya Kanakku"
          className="h-10 w-10 shrink-0 object-contain drop-shadow-xs mx-auto transition-transform hover:scale-105 select-none"
          draggable={false}
        />
      ) : (
        <img
          src={logoSrc}
          alt="Inaiya Kanakku — Billing + Business"
          className="h-[52px] w-auto max-w-[216px] object-contain object-left drop-shadow-xs transition-all select-none"
          draggable={false}
        />
      )}
    </div>
  );
}

/**
 * Updates browser URL hash via History API and explicitly dispatches `hashchange`
 * and `popstate` events so active module views synchronize back to list/detail state
 * even when `currentTab` does not change.
 */
export function commitHashNavigation(
  permalink: string,
  state: Record<string, unknown>,
  replace = false
) {
  if (typeof window === 'undefined') return;
  if (window.location.hash !== permalink && window.history) {
    if (replace) {
      window.history.replaceState(state, '', permalink);
    } else {
      window.history.pushState(state, '', permalink);
    }
  }
  if (typeof window.dispatchEvent === 'function') {
    const hashEvt =
      typeof HashChangeEvent === 'function'
        ? new HashChangeEvent('hashchange')
        : ({ type: 'hashchange' } as unknown as Event);
    const popEvt =
      typeof PopStateEvent === 'function'
        ? new PopStateEvent('popstate', { state })
        : ({ type: 'popstate', state } as unknown as Event);
    window.dispatchEvent(hashEvt);
    window.dispatchEvent(popEvt);
  }
}

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('auth_token'));
  const [user, setUser] = useState<User | null>(null);
  useUserDateTimePreferences();

  useEffect(() => {
    if (user && (user.dateFormat || user.timeFormat)) {
      setUserDateTimePreferences({
        dateFormat: user.dateFormat,
        timeFormat: user.timeFormat,
      });
    }
  }, [user]);
  const [accountDeletedGoodbye, setAccountDeletedGoodbye] = useState<{
    email?: string;
    displayName?: string;
  } | null>(null);
  const [goodbyeSecondsLeft, setGoodbyeSecondsLeft] = useState(15);

  useEffect(() => {
    if (!accountDeletedGoodbye) return;
    if (goodbyeSecondsLeft <= 0) {
      setAccountDeletedGoodbye(null);
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setGoodbyeSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [accountDeletedGoodbye, goodbyeSecondsLeft]);
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [posBillingEnabled, setPosBillingEnabled] = useState<boolean>(true);
  const [gstComplianceConfig, setGstComplianceConfig] = useState<GstComplianceConfig>(DEFAULT_GST_COMPLIANCE_CONFIG);
  const [moduleNavigationConfig, setModuleNavigationConfig] = useState<ModuleNavigationConfig>(DEFAULT_MODULE_NAV_CONFIG);
  const [customModulesList, setCustomModulesList] = useState<CustomModuleSummary[]>([]);

  // App UI state - restored from permalink URL hash or localStorage upon reload
  const [publicLegalPage, setPublicLegalPage] = useState<PublicLegalPage | null>(() =>
    getPublicLegalPageFromLocation()
  );
  const [portalInvoiceToken, setPortalInvoiceToken] = useState<string | null>(() =>
    getPortalInvoiceTokenFromLocation()
  );
  const navigatePublicLegal = useCallback((page: PublicLegalPage | null) => {
    setPublicLegalPage(page);
    if (typeof window !== 'undefined') {
      const targetUrl = page ? `/${page}` : '/';
      if (window.location.pathname !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
    }
  }, []);
  const [currentTab, setCurrentTab] = useState<AppTab>(() => parseRouteFromLocation().tab);
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(() => parseRouteFromLocation().subTab);
  const [, setLocationHash] = useState<string>(() => (typeof window !== 'undefined' ? window.location.hash : ''));
  const [userManualCollapsed, setUserManualCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('app-sidebar-manual-collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const routeTab = parseRouteFromLocation().tab;
    if (routeTab === 'settings') return true;
    try {
      return localStorage.getItem('app-sidebar-manual-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleSidebarCollapsedChange = (collapsed: boolean) => {
    setSidebarCollapsed(collapsed);
    if (currentTab !== 'settings') {
      setUserManualCollapsed(collapsed);
      try {
        localStorage.setItem('app-sidebar-manual-collapsed', String(collapsed));
      } catch {
        // ignore
      }
    }
  };
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [orgToDelete, setOrgToDelete] = useState<Company | null>(null);
  const [copiedOrgId, setCopiedOrgId] = useState<string | null>(null);
  const [createActionTrigger, setCreateActionTrigger] = useState(0);
  const [initialCreateTab, setInitialCreateTab] = useState<string | null>(() => {
    const route = parseRouteFromLocation();
    return route.isCreate ? route.tab : null;
  });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationCenterFilter, setNotificationCenterFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const [inAppNotifications, setInAppNotifications] = useState<any[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [quickReminderOpen, setQuickReminderOpen] = useState(false);
  const [quickReminderContext, setQuickReminderContext] = useState<OpenQuickReminderOptions | null>(null);
  const [userManualOpen, setUserManualOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [setupBannerDismissed, setSetupBannerDismissed] = useState(false);
  const [showSetupDetails, setShowSetupDetails] = useState(false);
  // Theme and Appearance states (Default to light mode, persisted in localStorage)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('app-theme-mode');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [themePreset, setThemePreset] = useState<string>(() => {
    try {
      if (!localStorage.getItem('app-theme-v47-migrated')) {
        if (localStorage.getItem('app-theme-preset') === 'indigo') {
          localStorage.setItem('app-theme-preset', 'emerald');
          localStorage.setItem('app-custom-primary', '#059669');
        }
        localStorage.setItem('app-theme-v47-migrated', '1');
      }
    } catch {
      // Ignore storage error
    }
    return localStorage.getItem('app-theme-preset') || 'emerald';
  });
  const [customPrimary, setCustomPrimary] = useState<string>(() => {
    return localStorage.getItem('app-custom-primary') || '#059669';
  });
  const [radiusPreset, setRadiusPreset] = useState<string>(() => {
    return localStorage.getItem('app-theme-radius') || 'lg';
  });
  const normalizeProductFontPreset = (val?: string | null) => {
    const supported = new Set([
      'inter',
      'roboto',
      'verdana',
      'segoe-ui',
      'ibm-plex-sans',
      'source-sans-3',
      'open-sans',
      'noto-sans',
      'lato',
      'arial',
    ]);
    return val && supported.has(val) ? val : 'segoe-ui';
  };
  const [fontPreset, setFontPreset] = useState<string>(() => {
    return normalizeProductFontPreset(localStorage.getItem('app-theme-font'));
  });
  const [fontSizePreset, setFontSizePreset] = useState<string>(() => {
    return localStorage.getItem('app-theme-font-size') || 'snug';
  });
  const [saveButtonTheme, setSaveButtonTheme] = useState<string>(() => {
    return localStorage.getItem('app-save-btn-theme') || 'primary';
  });
  const [saveButtonCustom, setSaveButtonCustom] = useState<string>(() => {
    return localStorage.getItem('app-save-btn-custom') || '#4f46e5';
  });
  const [cancelButtonTheme, setCancelButtonTheme] = useState<string>(() => {
    return localStorage.getItem('app-cancel-btn-theme') || 'outline_neutral';
  });
  const [cancelButtonCustom, setCancelButtonCustom] = useState<string>(() => {
    return localStorage.getItem('app-cancel-btn-custom') || '#e2e8f0';
  });
  const [freezeScreenPreset, setFreezeScreenPreset] = useState<string>(() => {
    return localStorage.getItem('app-freeze-preset') || 'obsidian';
  });
  const [freezeScreenCustom, setFreezeScreenCustom] = useState<string>(() => {
    return localStorage.getItem('app-freeze-color') || '#000000';
  });
  const [freezeScreenOpacity, setFreezeScreenOpacity] = useState<number>(() => {
    const val = localStorage.getItem('app-freeze-opacity');
    return val !== null ? parseFloat(val) : 0.45;
  });
  const [freezeScreenBlur, setFreezeScreenBlur] = useState<string>(() => {
    return localStorage.getItem('app-freeze-blur') || 'medium';
  });
  const [contentWidthMode, setContentWidthMode] = useState<ContentWidthMode>(() => {
    return (localStorage.getItem('app-content-width') as ContentWidthMode) || 'full';
  });
  const [customContentWidth, setCustomContentWidth] = useState<number>(() => {
    const saved = localStorage.getItem('app-content-custom-width');
    const parsed = saved ? parseInt(saved, 10) : 1440;
    return Number.isFinite(parsed) && parsed >= 800 && parsed <= 3200 ? parsed : 1440;
  });
  const [sidebarStyle, setSidebarStyle] = useState<string>(() => {
    const raw = localStorage.getItem('app-sidebar-style') || 'lyte-canvas';
    if (raw === 'brand') return 'lyte-brand';
    if (raw === 'tint') return 'lyte-tint';
    if (raw === 'canvas') return 'lyte-canvas';
    return raw;
  });
  const [sidebarActiveStyle, setSidebarActiveStyle] = useState<SidebarActiveStyle>(() => {
    const saved = localStorage.getItem('app-sidebar-active-style') as SidebarActiveStyle;
    if (saved && saved !== 'soft-pill') return saved;
    return 'left-curve-gradient';
  });
  const [sidebarIconStyle, setSidebarIconStyle] = useState<SidebarIconStyle>(() => {
    return (localStorage.getItem('app-sidebar-icon-style') as SidebarIconStyle) || 'semantic';
  });
  const [sidebarWidthPreset, setSidebarWidthPreset] = useState<'compact' | 'balanced' | 'spacious'>(() => {
    return (localStorage.getItem('app-sidebar-width') as any) || 'balanced';
  });
  const [sidebarShowGroupLabels, setSidebarShowGroupLabels] = useState<boolean>(() => {
    return localStorage.getItem('app-sidebar-group-labels') !== 'false';
  });
  const [sidebarHeaderStyle, setSidebarHeaderStyle] = useState<SidebarHeaderStyle>(() => {
    return (localStorage.getItem('app-sidebar-header-style') as SidebarHeaderStyle) || 'subtle';
  });
  const [sidebarHoverStyle, setSidebarHoverStyle] = useState<SidebarHoverStyle>(() => {
    return (localStorage.getItem('app-sidebar-hover-style') as SidebarHoverStyle) || 'left-curve-gradient';
  });
  const [sidebarHoverColor, setSidebarHoverColor] = useState<string>(() => {
    return localStorage.getItem('app-sidebar-hover-color') || '#4f46e5';
  });
  const [showSidebarCustomizer, setShowSidebarCustomizer] = useState<boolean>(false);
  const [subscriptionSnapshot, setSubscriptionSnapshot] = useState<SubscriptionSnapshot | null>(null);
  const [subscriptionInitialSection, setSubscriptionInitialSection] = useState<SubscriptionSubSection>('plans');
  const isCouponAdmin = Boolean(
    subscriptionSnapshot?.isCouponAdmin || user?.email?.trim().toLowerCase() === 'inaiyakanakku@gmail.com'
  );
  const [loading, setLoading] = useState(false);

  // Sync hover style with active style whenever active style is updated
  const handleSidebarActiveStyleChange = (style: SidebarActiveStyle) => {
    setSidebarActiveStyle(style);
    setSidebarHoverStyle(style);
    try {
      localStorage.setItem('app-sidebar-active-style', style);
      localStorage.setItem('app-sidebar-hover-style', style);
    } catch {
      // ignore
    }
  };
  const [initializing, setInitializing] = useState<boolean>(!!localStorage.getItem('auth_token'));
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [oidcConfig, setOidcConfig] = useState<{
    enabled: boolean;
    providerName: string;
    issuerHost?: string | null;
    requireMfa?: boolean;
    googleEnabled?: boolean;
    googleRedirectUri?: string;
  } | null>(null);
  const [ssoError, setSsoError] = useState<string | null>(null);
  const [ssoOnboardingOpen, setSsoOnboardingOpen] = useState(false);
  const [ssoOnboardingCompanyName, setSsoOnboardingCompanyName] = useState('');
  const [ssoOnboardingCurrency, setSsoOnboardingCurrency] = useState('INR');
  const [ssoOnboardingCountry, setSsoOnboardingCountry] = useState('IN');
  const [ssoOnboardingEmail, setSsoOnboardingEmail] = useState('');
  const [ssoOnboardingPhone, setSsoOnboardingPhone] = useState('');
  const [ssoOnboardingCity, setSsoOnboardingCity] = useState('');
  const [ssoOnboardingState, setSsoOnboardingState] = useState('');
  const [ssoOnboardingSaving, setSsoOnboardingSaving] = useState(false);
  const [ssoOnboardingError, setSsoOnboardingError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Phase 2 Data States
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [dashboardMetrics, setDashboardMetrics] = useState<any>(null);
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);
  const [gstProfile, setGstProfile] = useState<GSTProfile | null>(null);
  const [sequences, setSequences] = useState<DocumentSequence[]>([]);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [availableRoles, setAvailableRoles] = useState<any[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [healthData, setHealthData] = useState<any>(null);
  const [healthLatency, setHealthLatency] = useState<number | null>(null);

  // Forms states
  const [savingSettings, setSavingSettings] = useState(false);
  const [profileForm, setProfileForm] = useState<any>({});
  const [initialProfileSnapshot, setInitialProfileSnapshot] = useState<string>('');
  const [gstForm, setGstForm] = useState<any>({});
  const [initialGstSnapshot, setInitialGstSnapshot] = useState<string>('');
  const [seqForm, setSeqForm] = useState<any>({ documentType: 'INVOICE', prefix: 'AKM-', paddingWidth: 4, nextNumber: 1 });
  const [initialSeqSnapshot, setInitialSeqSnapshot] = useState<string>('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({});

  const clearInviteError = (field: string) => {
    setInviteErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Register form state
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regCompany, setRegCompany] = useState('');
  const [regCurrency, setRegCurrency] = useState('INR');
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  // Compact landing page login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  // Theme & Appearance Synchronization across the entire application
  useEffect(() => {
    const isAuthenticatedSession = Boolean(token && user);
    const hasActiveSession = Boolean(token);
    // Home / Sign-In / Sign-Up pages use the finalized Emerald Ledger theme;
    // during loading (initializing with token) and after login, use the user's theme preset.
    const activeThemePreset = hasActiveSession ? themePreset : 'emerald';
    const activeCustomPrimary = hasActiveSession ? customPrimary : '#047857';
    const activeSaveBtnTheme = isAuthenticatedSession ? saveButtonTheme : 'primary';
    const activeCancelBtnTheme = isAuthenticatedSession ? cancelButtonTheme : 'outline_neutral';

    // 1. Light vs Dark Mode
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
    localStorage.setItem('app-theme-mode', theme);

    // 2. Preset or Custom Accent
    if (activeThemePreset !== 'custom') {
      document.documentElement.setAttribute('data-theme', activeThemePreset);
      document.documentElement.style.removeProperty('--primary');
      document.documentElement.style.removeProperty('--primary-foreground');
      document.documentElement.style.removeProperty('--ring');
    } else {
      document.documentElement.removeAttribute('data-theme');
      document.documentElement.style.setProperty('--primary', activeCustomPrimary);
      document.documentElement.style.setProperty('--ring', activeCustomPrimary);
      // Auto-contrast foreground calculation
      const hex = activeCustomPrimary.replace('#', '');
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const b = parseInt(hex.substring(4, 6), 16) || 0;
      const yiq = (r * 299 + g * 587 + b * 114) / 1000;
      document.documentElement.style.setProperty(
        '--primary-foreground',
        yiq >= 150 ? '#0f172a' : '#ffffff'
      );
    }
    if (isAuthenticatedSession) {
      localStorage.setItem('app-theme-preset', themePreset);
      localStorage.setItem('app-custom-primary', customPrimary);
    }

    // 3. Navigation Sidebar Surface Theme (Always Light, Crisp & Highly Customizable)
    const effectiveSidebarStyle =
      sidebarStyle === 'brand' ? 'lyte-brand' :
        sidebarStyle === 'tint' ? 'lyte-tint' :
          sidebarStyle === 'canvas' ? 'lyte-canvas' : sidebarStyle;

    if (effectiveSidebarStyle === 'lyte-canvas') {
      document.documentElement.style.setProperty('--sidebar-bg', 'var(--card)');
      document.documentElement.style.setProperty('--sidebar-border', 'var(--border)');
      document.documentElement.style.setProperty('--sidebar-active-bg', 'color-mix(in srgb, var(--primary) 12%, transparent)');
      document.documentElement.style.setProperty('--sidebar-active-text', 'var(--primary)');
    } else if (effectiveSidebarStyle === 'contrast') {
      document.documentElement.style.setProperty('--sidebar-bg', '#0f172a');
      document.documentElement.style.setProperty('--sidebar-border', '#1e293b');
      document.documentElement.style.setProperty('--sidebar-active-bg', 'rgba(255, 255, 255, 0.16)');
      document.documentElement.style.setProperty('--sidebar-active-text', '#ffffff');
    } else if (effectiveSidebarStyle === 'lyte-glass') {
      document.documentElement.style.setProperty(
        '--sidebar-bg',
        theme === 'dark' ? 'rgba(28, 28, 30, 0.85)' : 'rgba(255, 255, 255, 0.85)'
      );
      document.documentElement.style.setProperty('--sidebar-border', 'var(--border)');
      document.documentElement.style.setProperty('--sidebar-active-bg', 'color-mix(in srgb, var(--primary) 12%, transparent)');
      document.documentElement.style.setProperty('--sidebar-active-text', 'var(--primary)');
    } else if (effectiveSidebarStyle === 'lyte-brand') {
      // Lyte Pastel Brand (8% theme wash, high-contrast & never solid dark)
      document.documentElement.style.setProperty(
        '--sidebar-bg',
        theme === 'dark'
          ? `color-mix(in srgb, var(--primary) 12%, #18181b)`
          : `color-mix(in srgb, var(--primary) 8%, #ffffff)`
      );
      document.documentElement.style.setProperty(
        '--sidebar-border',
        theme === 'dark'
          ? `color-mix(in srgb, var(--primary) 20%, rgba(255, 255, 255, 0.1))`
          : `color-mix(in srgb, var(--primary) 16%, rgba(0, 0, 0, 0.08))`
      );
      document.documentElement.style.setProperty(
        '--sidebar-active-bg',
        `color-mix(in srgb, var(--primary) 18%, transparent)`
      );
      document.documentElement.style.setProperty('--sidebar-active-text', 'var(--primary)');
    } else {
      // Default: 'lyte-tint' (Soft Theme Harmony - Delicate 4% wash)
      document.documentElement.style.setProperty(
        '--sidebar-bg',
        theme === 'dark'
          ? `color-mix(in srgb, var(--primary) 6%, #18181b)`
          : `color-mix(in srgb, var(--primary) 4%, #ffffff)`
      );
      document.documentElement.style.setProperty(
        '--sidebar-border',
        theme === 'dark'
          ? `color-mix(in srgb, var(--primary) 14%, rgba(255, 255, 255, 0.1))`
          : `color-mix(in srgb, var(--primary) 12%, rgba(0, 0, 0, 0.08))`
      );
      document.documentElement.style.setProperty(
        '--sidebar-active-bg',
        `color-mix(in srgb, var(--primary) 14%, transparent)`
      );
      document.documentElement.style.setProperty('--sidebar-active-text', 'var(--primary)');
    }

    // Sidebar Hover Highlight customization (Matches active theme primary color by default)
    let hoverCalc = `color-mix(in srgb, var(--primary) 10%, transparent)`;
    if (sidebarHoverStyle === 'subtle') {
      hoverCalc = theme === 'dark' ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.05)';
    } else if (sidebarHoverStyle === 'bordered') {
      hoverCalc = `color-mix(in srgb, var(--primary) 8%, transparent)`;
    } else if (sidebarHoverStyle === 'glow') {
      hoverCalc = `color-mix(in srgb, var(--primary) 16%, transparent)`;
    } else if (sidebarHoverStyle === 'custom') {
      hoverCalc = `color-mix(in srgb, ${sidebarHoverColor} 14%, transparent)`;
    }
    document.documentElement.style.setProperty('--sidebar-hover', hoverCalc);
    localStorage.setItem('app-sidebar-hover-style', sidebarHoverStyle);
    localStorage.setItem('app-sidebar-hover-color', sidebarHoverColor);
    localStorage.setItem('app-sidebar-style', effectiveSidebarStyle);
    localStorage.setItem('app-sidebar-active-style', sidebarActiveStyle);
    localStorage.setItem('app-sidebar-icon-style', sidebarIconStyle);
    localStorage.setItem('app-sidebar-width', sidebarWidthPreset);
    localStorage.setItem('app-sidebar-group-labels', String(sidebarShowGroupLabels));
    localStorage.setItem('app-sidebar-header-style', sidebarHeaderStyle);

    // 4. Corner Radius
    const radiusMap: Record<string, string> = {
      sm: '0.25rem',
      md: '0.45rem',
      lg: '0.625rem',
      xl: '0.875rem',
    };
    document.documentElement.style.setProperty('--radius', radiusMap[radiusPreset] || '0.625rem');
    localStorage.setItem('app-theme-radius', radiusPreset);

    // 5. Typography Font & Unified Font Size
    document.documentElement.setAttribute('data-font', fontPreset);
    localStorage.setItem('app-theme-font', fontPreset);
    document.documentElement.setAttribute('data-font-size', fontSizePreset);
    localStorage.setItem('app-theme-font-size', fontSizePreset);

    // 6. Save & Cancel Action Button Cohesion
    applyButtonThemes({
      saveTheme: activeSaveBtnTheme,
      saveCustomHex: saveButtonCustom,
      cancelTheme: activeCancelBtnTheme,
      cancelCustomHex: cancelButtonCustom,
    });
    if (isAuthenticatedSession) {
      localStorage.setItem('app-save-btn-theme', saveButtonTheme);
      localStorage.setItem('app-save-btn-custom', saveButtonCustom);
      localStorage.setItem('app-cancel-btn-theme', cancelButtonTheme);
      localStorage.setItem('app-cancel-btn-custom', cancelButtonCustom);
    }

    // 7. Freeze Screen & Modal Overlay Customization
    applyFreezeScreenTheme({
      colorPreset: freezeScreenPreset,
      colorHex: freezeScreenCustom,
      opacity: freezeScreenOpacity,
      blur: freezeScreenBlur,
    });
    localStorage.setItem('app-freeze-preset', freezeScreenPreset);
    localStorage.setItem('app-freeze-color', freezeScreenCustom);
    localStorage.setItem('app-freeze-opacity', freezeScreenOpacity.toString());
    localStorage.setItem('app-freeze-blur', freezeScreenBlur);

    // 8. Content Width Mode & Custom Width (Full, Ultrawide, Large, Wide, Contained, Compact, Custom)
    document.documentElement.setAttribute('data-content-width', contentWidthMode);
    document.documentElement.style.setProperty('--app-content-custom-width', `${customContentWidth}px`);
    localStorage.setItem('app-content-width', contentWidthMode);
    localStorage.setItem('app-content-custom-width', String(customContentWidth));

    // 9. Keep browser tab title image (favicon) & meta theme-color matched to active theme
    syncDocumentThemeBranding({
      theme,
      themePreset: activeThemePreset,
      customPrimary: activeCustomPrimary,
    });
  }, [token, user, theme, themePreset, customPrimary, radiusPreset, fontPreset, fontSizePreset, saveButtonTheme, saveButtonCustom, cancelButtonTheme, cancelButtonCustom, sidebarStyle, sidebarActiveStyle, sidebarIconStyle, sidebarWidthPreset, sidebarShowGroupLabels, sidebarHeaderStyle, freezeScreenPreset, freezeScreenCustom, freezeScreenOpacity, freezeScreenBlur, contentWidthMode, customContentWidth]);
  // SPA Browser History & Navigation
  const navigateToTab = useCallback(
    (tab: AppTab, subTab?: SettingsSubTab, options?: { replace?: boolean }) => {
      const effectiveTab = tab === 'template-builder' ? 'settings' : tab;
      const effectiveSubTab = tab === 'template-builder' ? 'templates' : (subTab || (effectiveTab === 'settings' ? settingsSubTab : 'profile'));
      setCurrentTab(effectiveTab);
      if (effectiveSubTab) {
        setSettingsSubTab(effectiveSubTab);
      }
      setInitialCreateTab(null);
      setMobileSidebarOpen(false);
      const permalink = buildPermalink(effectiveTab, effectiveSubTab);
      try {
        localStorage.setItem('billing_active_tab', effectiveTab);
        localStorage.setItem('billing_settings_subtab', effectiveSubTab);
      } catch {
        // ignore storage errors
      }
      commitHashNavigation(
        permalink,
        { tab: effectiveTab, subTab: effectiveSubTab },
        Boolean(options?.replace)
      );
      setLocationHash(typeof window !== 'undefined' ? window.location.hash : permalink);
    },
    [settingsSubTab]
  );

  const navigateToCreate = useCallback(
    (tab: AppTab) => {
      const effectiveTab = tab === 'template-builder' ? 'settings' : tab;
      const effectiveSubTab = tab === 'template-builder' ? 'templates' : undefined;
      setCurrentTab(effectiveTab);
      if (effectiveSubTab) setSettingsSubTab(effectiveSubTab);
      setInitialCreateTab(tab);
      setCreateActionTrigger(Date.now());
      const permalink = buildPermalink(effectiveTab, effectiveSubTab, 'create');
      try {
        localStorage.setItem('billing_active_tab', effectiveTab);
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined') {
        if (window.location.hash !== permalink) {
          window.location.hash = permalink;
        }
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        window.dispatchEvent(new PopStateEvent('popstate', { state: { tab: effectiveTab, isCreate: true } }));
        setLocationHash(window.location.hash);
      }
    },
    []
  );

  const handleSettingsSubTabChange = useCallback(
    (sub: SettingsSubTab) => {
      navigateToTab('settings', sub);
    },
    [navigateToTab]
  );

  // Sync initial permalink in URL bar and listen to browser Back / Forward events
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (token && !getPublicLegalPageFromLocation() && !getPortalInvoiceTokenFromLocation()) {
      const initial = parseRouteFromLocation();
      const currentHash = window.location.hash;
      // Only normalize if hash is completely empty or bare root
      if (!currentHash || currentHash === '#' || currentHash === '#/' || currentHash === '#!/') {
        const expectedPermalink = buildPermalink(initial.tab, initial.tab === 'settings' ? initial.subTab : undefined);
        window.history.replaceState({ tab: initial.tab, subTab: initial.subTab }, '', expectedPermalink);
      }
    }

    const handleLocationChange = () => {
      const portalTokenMatch = getPortalInvoiceTokenFromLocation();
      setPortalInvoiceToken(portalTokenMatch);
      if (portalTokenMatch) return;

      const legalMatch = getPublicLegalPageFromLocation();
      setPublicLegalPage(legalMatch);
      if (legalMatch) return;

      // Don't hijack section anchor hashes (#features, #gst-invoicing, #pricing, #contact) when logged out
      if (!token) return;

      const route = parseRouteFromLocation();
      setLocationHash(window.location.hash);
      setCurrentTab(route.tab);
      if (route.subTab) {
        setSettingsSubTab(route.subTab);
      }
      if (route.isCreate) {
        setInitialCreateTab(route.tab);
      } else {
        setInitialCreateTab(null);
      }
      try {
        localStorage.setItem('billing_active_tab', route.tab);
        if (route.subTab) {
          localStorage.setItem('billing_settings_subtab', route.subTab);
        }
      } catch {
        // ignore
      }
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);

    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, [token]);

  // Initial load + OIDC / PKCE Hybrid SSO config & callback exchange
  useEffect(() => {
    fetch('/api/v1/auth/oidc/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data) setOidcConfig(json.data);
      })
      .catch(() => {});

    if (typeof window !== 'undefined' && window.location.search) {
      const searchParams = new URLSearchParams(window.location.search);
      const ssoCode = searchParams.get('sso_code');
      const ssoErr = searchParams.get('sso_error');

      if (ssoCode || ssoErr) {
        searchParams.delete('sso_code');
        searchParams.delete('sso_error');
        const nextQuery = searchParams.toString();
        const cleanedUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash || ''}`;
        window.history.replaceState({}, '', cleanedUrl || '/');

        if (ssoErr) {
          const errorMap: Record<string, string> = {
            mfa_required: 'Multi-Factor Authentication (MFA) is required by SSO policy.',
            email_not_verified: 'Your SSO email must be verified in your identity provider.',
            invalid_or_expired_state: 'SSO sign-in session expired. Please try again.',
            account_disabled: 'Your account is disabled. Contact your administrator.',
            user_not_provisioned: 'No matching account found and auto-provisioning is disabled.',
            google_not_configured: 'Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your server environment.',
          };
          setSsoError(errorMap[ssoErr] || `SSO login failed (${ssoErr}).`);
        } else if (ssoCode) {
          setInitializing(true);
          safeFetchJson('/api/v1/auth/oidc/exchange', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: ssoCode }),
          })
            .then((result) => {
              if (!result.ok || !result.data?.data?.token) {
                throw new Error(result.error || 'Failed to complete SSO login.');
              }
              const payload = result.data.data;
              localStorage.setItem('auth_token', payload.token);
              setToken(payload.token);
              setUser(payload.user);
              setActiveCompany(payload.activeCompany);
              setCompanies(payload.companies || []);
              setSsoError(null);
              if (payload.needsOnboarding && payload.activeCompany) {
                const rawName = String(payload.activeCompany.displayName || '').trim();
                const cleanedName = /'s Workspace$/i.test(rawName) ? '' : rawName;
                setSsoOnboardingCompanyName(cleanedName);
                setSsoOnboardingCurrency(payload.activeCompany.baseCurrency || 'INR');
                setSsoOnboardingCountry(payload.activeCompany.countryCode || 'IN');
                setSsoOnboardingEmail(payload.user?.email || '');
                setSsoOnboardingPhone('');
                setSsoOnboardingCity('');
                setSsoOnboardingState('');
                setSsoOnboardingError(null);
                setSsoOnboardingOpen(true);
              }
              if (!getPublicLegalPageFromLocation() && !getPortalInvoiceTokenFromLocation()) {
                navigateToTab('overview', undefined, { replace: true });
              }
              loadThemeSettings(payload.token);
              loadCompanyProfile(payload.token, payload.activeCompany);
            })
            .catch((err: any) => {
              setSsoError(err?.message || 'SSO login failed.');
            })
            .finally(() => {
              setInitializing(false);
            });
          return;
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setActiveCompany(null);
      setCompanies([]);
      setInitializing(false);
      return;
    }

    if (!user) {
      loadProfile(token);
    }
  }, [token]);

  // When on settings, collapse left navigation panel; when navigating to other modules, restore open unless manually collapsed
  useEffect(() => {
    if (currentTab === 'settings') {
      setSidebarCollapsed(true);
    } else {
      setSidebarCollapsed(userManualCollapsed);
    }
  }, [currentTab, userManualCollapsed]);

  // Global Keyboard Shortcuts (Ctrl/Cmd + K for Search, Esc to close overlays)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        searchInputRef.current?.blur();
        setCreateMenuOpen(false);
        setNotificationsOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // View-specific data fetching
  useEffect(() => {
    if (!token || !user || !activeCompany) return;

    if (currentTab === 'overview') {
      loadSetupStatus(token);
      loadDashboardMetrics(token);
      loadAuditEvents(token);
    } else if (currentTab === 'settings') {
      loadCompanyProfile(token);
      loadGstProfile(token);
      loadAuditEvents(token);
    } else if (currentTab === 'users') {
      loadMembers(token);
      loadAvailableRoles(token);
    } else if (currentTab === 'rbac') {
      loadAvailableRoles(token);
    } else if (currentTab === 'modules') {
      loadModules(token);
    } else if (currentTab === 'audit') {
      loadAuditEvents(token);
    } else if (currentTab === 'health') {
      probeHealth();
    }
    // Refresh notifications count & recent items, plus keep invoice sequence cache warm
    loadNotifications(token);
    loadSequences(token);
  }, [currentTab, token, user?.id, activeCompany?.id]);

  // Keep active subscription summary & plan tier hydrated for Profile Popover & feature gates
  useEffect(() => {
    if (!token || !activeCompany?.id) {
      setSubscriptionSnapshot(null);
      return;
    }
    let cancelled = false;
    fetch('/api/v1/billing/subscription', {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Company-Id': activeCompany.id,
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.data) {
          setSubscriptionSnapshot(json.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, activeCompany?.id]);

  // Keep sequences synced when updated from DocumentSettingsModal
  useEffect(() => {
    const onSequenceUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ documentType?: string }>)?.detail;
      if (token && activeCompany) {
        loadSequences(token, detail?.documentType);
      }
    };
    window.addEventListener('document-sequence-updated', onSequenceUpdated);
    return () => window.removeEventListener('document-sequence-updated', onSequenceUpdated);
  }, [token, activeCompany?.id]);

  const loadNotifications = useCallback(
    async (currentToken?: string) => {
      const activeToken = currentToken || token;
      if (!activeToken) return;
      try {
        const res = await fetch('/api/v1/notifications', {
          headers: {
            Authorization: `Bearer ${activeToken}`,
            ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
          },
        });
        if (res.ok) {
          const json = await res.json();
          setInAppNotifications(json.data?.notifications || []);
          setUnreadNotificationsCount(json.data?.unreadCount || 0);
        }
      } catch (err) {
        console.error('Failed to load notifications:', err);
      }
    },
    [token, activeCompany?.id]
  );

  useEffect(() => {
    const onOpenReminder = (e: Event) => {
      const detail = (e as CustomEvent<OpenQuickReminderOptions>).detail || { sourceType: 'GENERAL' };
      setQuickReminderContext(detail);
      setQuickReminderOpen(true);
    };
    const onNotificationsUpdated = () => {
      void loadNotifications();
    };
    window.addEventListener(OPEN_QUICK_REMINDER_EVENT, onOpenReminder);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onNotificationsUpdated);
    return () => {
      window.removeEventListener(OPEN_QUICK_REMINDER_EVENT, onOpenReminder);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onNotificationsUpdated);
    };
  }, [loadNotifications]);

  const markNotificationRead = async (id: string) => {
    if (!token) return;
    try {
      await fetch(`/api/v1/notifications/${id}/read`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
      });
      setInAppNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const markNotificationUnread = async (id: string) => {
    if (!token) return;
    try {
      await fetch(`/api/v1/notifications/${id}/unread`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
      });
      setInAppNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: false } : n))
      );
      setUnreadNotificationsCount((prev) => prev + 1);
    } catch (err) {
      console.error('Failed to mark notification unread:', err);
    }
  };

  const dismissNotification = async (notif: any) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/v1/notifications/${notif.id}/dismiss`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
      });
      if (res.ok) {
        setInAppNotifications((prev) => prev.filter((n) => n.id !== notif.id));
        if (!notif.is_read) {
          setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
        }
      }
    } catch (err) {
      console.error('Failed to dismiss notification:', err);
    }
  };

  const snoozeNotification = async (notif: any, minutes: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/v1/notifications/${notif.id}/snooze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
        body: JSON.stringify({ minutes }),
      });
      if (res.ok) {
        setInAppNotifications((prev) => prev.filter((n) => n.id !== notif.id));
        if (!notif.is_read) {
          setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
        }
        const label = minutes >= 1440 ? '1 day' : minutes >= 60 ? '1 hour' : `${minutes}m`;
        notifySuccess(`Reminder snoozed for ${label}`);
      }
    } catch (err) {
      console.error('Failed to snooze reminder notification:', err);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!token) return;
    try {
      await fetch('/api/v1/notifications/mark-all-read', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
      });
      setInAppNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadNotificationsCount(0);
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  };

  const showToast = useCallback((msg: string, isError = false) => {
    if (isError) {
      const sanitized = sanitizeErrorMessage(msg);
      setErrorMessage(sanitized.description ? `${sanitized.message} (${sanitized.description})` : sanitized.message);
      notifyError(msg);
      setTimeout(() => setErrorMessage(null), 4500);
    } else {
      notifySuccess(msg);
    }
  }, []);

  const loadProfile = async (currentToken?: string) => {
    const activeToken = currentToken || token;
    if (!activeToken) return;

    setLoading(true);
    try {
      const res = await fetch('/api/v1/me', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });

      if (!res.ok) {
        if (res.status === 401) {
          localStorage.removeItem('auth_token');
          setToken(null);
          setUser(null);
          setActiveCompany(null);
          setCompanies([]);
        }
        return;
      }

      const { data } = await res.json();
      setUser(data.user);
      setActiveCompany(data.activeCompany);
      setPermissions(data.permissions || []);
      setRoles(data.roles || []);
      setIsOwner(data.isOwner || false);
      loadThemeSettings(activeToken);
      loadCompanyProfile(activeToken, data.activeCompany);

      const compRes = await fetch('/api/v1/me/companies', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (compRes.ok) {
        const compData = await compRes.json();
        setCompanies(compData.data || []);
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
    } finally {
      setLoading(false);
      setInitializing(false);
    }
  };

  const safeFetchJson = async (input: RequestInfo | URL, init?: RequestInit): Promise<{ ok: boolean; status: number; data: any; error?: string }> => {
    let res: Response;
    try {
      res = await fetch(input, init);
    } catch {
      return {
        ok: false,
        status: 0,
        data: null,
        error: 'Unable to connect to the backend server. Please verify your connection or ensure the API server (port 3000) is running.',
      };
    }

    let parsed: any = null;
    const text = await res.text();
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const errorMsg =
        parsed?.error?.message ||
        parsed?.message ||
        (res.status === 502 || res.status === 503 || res.status === 504
          ? 'The backend server is temporarily unavailable (port 3000). Please ensure the API server is active.'
          : res.status === 401
          ? 'Invalid email or password.'
          : `Request failed (HTTP ${res.status}).`);
      return { ok: false, status: res.status, data: parsed, error: errorMsg };
    }

    return { ok: true, status: res.status, data: parsed };
  };

  const handleLogin = async ({ email, password }: { email: string; password: string }) => {
    const result = await safeFetchJson('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!result.ok || !result.data?.data?.token) {
      throw new Error(result.error || 'Login failed: Invalid server response.');
    }

    const payload = result.data.data;
    localStorage.setItem('auth_token', payload.token);
    setToken(payload.token);
    setUser(payload.user);
    setActiveCompany(payload.activeCompany);
    setCompanies(payload.companies || []);
    setInitializing(false);
    navigateToTab('overview', undefined, { replace: true });
    loadThemeSettings(payload.token);
    loadCompanyProfile(payload.token, payload.activeCompany);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegBusy(true);

    try {
      const result = await safeFetchJson('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: regEmail,
          password: regPassword,
          displayName: regName,
          companyName: regCompany,
          baseCurrency: regCurrency,
        }),
      });

      if (!result.ok || !result.data?.data?.token) {
        throw new Error(result.error || 'Registration failed: Invalid server response.');
      }

      const payload = result.data.data;
      localStorage.setItem('auth_token', payload.token);
      setToken(payload.token);
      setUser(payload.user);
      setActiveCompany(payload.activeCompany);
      setCompanies(payload.companies || []);
      setAuthMode('login');
      setThemePreset('emerald');
      setCustomPrimary('#059669');
      setFontPreset('segoe-ui');
      setFontSizePreset('snug');
      setSidebarIconStyle('semantic');
      setSidebarHeaderStyle('subtle');
      setInitializing(false);
      navigateToTab('overview', undefined, { replace: true });
      loadThemeSettings(payload.token);
      loadCompanyProfile(payload.token, payload.activeCompany);
    } catch (err: any) {
      setRegError(err.message || 'Registration error');
    } finally {
      setRegBusy(false);
    }
  };

  const handleLogout = async () => {
    const activeToken = token || localStorage.getItem('auth_token');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('billing_active_tab');
    localStorage.removeItem('billing_settings_subtab');
    setToken(null);
    setUser(null);
    setActiveCompany(null);
    setCompanies([]);
    resetUserDateTimePreferences();
    setInitializing(false);
    setUserMenuOpen(false);
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (activeToken) {
      fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
        keepalive: true,
      }).catch(() => {});
    }
  };

  const handleSwitchCompany = async (companyId: string) => {
    try {
      const res = await fetch('/api/v1/me/active-company', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ companyId }),
      });

      if (res.ok) {
        const json = await res.json();
        setActiveCompany(json.data.activeCompany);
        setPermissions(json.data.permissions || []);
        showToast(`Switched tenant context to ${json.data.activeCompany.displayName}`);
        loadProfile();
        loadThemeSettings(token);
        loadCompanyProfile(token, json.data.activeCompany);
      }
    } catch (err) {
      console.error('Failed to switch company:', err);
    }
  };

  const handleCopyOrgId = async (orgId: string) => {
    try {
      await navigator.clipboard.writeText(orgId);
      setCopiedOrgId(orgId);
      setTimeout(() => setCopiedOrgId((prev) => (prev === orgId ? null : prev)), 1800);
    } catch {
      showToast(`Org ID: ${orgId}`);
    }
  };

  const handleDeleteCompany = async (targetCompany: Company) => {
    if (!token || !targetCompany?.id) return;
    const res = await fetch(`/api/v1/companies/${targetCompany.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = json?.error?.message || 'Failed to delete organization.';
      showToast(errMsg, true);
      throw new Error(errMsg);
    }

    const updatedList: Company[] = json?.data?.companies || companies.filter((c) => c.id !== targetCompany.id);
    setCompanies(updatedList);
    if (json?.data?.switchedCompany && json?.data?.activeCompany) {
      setActiveCompany(json.data.activeCompany);
      setPermissions(json.data.permissions || []);
      loadProfile();
      loadThemeSettings(token);
      loadCompanyProfile(token, json.data.activeCompany);
    }
    showToast(`Deleted organization "${targetCompany.displayName}" (${targetCompany.id.slice(0, 8)})`);
    setOrgToDelete(null);
  };

  // Phase 2 Loaders
  const loadSetupStatus = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch('/api/v1/dashboard/setup-status', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setSetupStatus(json.data);
      }
    } catch (e) {
      console.error('Failed to load setup status:', e);
    }
  };

  const loadDashboardMetrics = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch('/api/v1/dashboard/metrics', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setDashboardMetrics(json.data);
      }
    } catch (e) {
      console.error('Failed to load metrics:', e);
    }
  };

  const loadCustomModules = async (authToken = token) => {
    const activeToken = authToken || token;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/v1/custom-modules', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const rows = Array.isArray(json?.data) ? json.data : [];
        setCustomModulesList(
          rows.map((m: any) => ({
            id: m.id,
            api_name: m.api_name,
            label_plural: m.label_plural,
            label_singular: m.label_singular,
            description: m.description,
            icon: m.icon,
            status: m.status,
          }))
        );
      }
    } catch (e) {
      console.error('Failed to load custom modules:', e);
    }
  };

  const loadCompanyProfile = async (authToken = token, targetCompany = activeCompany) => {
    const comp = targetCompany || activeCompany;
    if (!authToken || !comp) return;
    try {
      const [res, settingsRes, customModRes] = await Promise.all([
        fetch(`/api/v1/companies/${comp.id}/profile`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`/api/v1/companies/${comp.id}/settings`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => null),
        fetch('/api/v1/custom-modules', {
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => null),
      ]);
      let loadedCustomMods: CustomModuleSummary[] = [];
      if (customModRes && customModRes.ok) {
        const cmJson = await customModRes.json().catch(() => null);
        const cmRows = Array.isArray(cmJson?.data) ? cmJson.data : [];
        loadedCustomMods = cmRows.map((m: any) => ({
          id: m.id,
          api_name: m.api_name,
          label_plural: m.label_plural,
          label_singular: m.label_singular,
          description: m.description,
          icon: m.icon,
          status: m.status,
        }));
      }
      setCustomModulesList(loadedCustomMods);
      if (settingsRes && settingsRes.ok) {
        const sJson = await settingsRes.json().catch(() => null);
        if (sJson?.data && sJson.data.pos_billing_enabled !== undefined) {
          setPosBillingEnabled(sJson.data.pos_billing_enabled !== false);
        } else {
          setPosBillingEnabled(true);
        }
        if (sJson?.data?.gst_compliance_config) {
          setGstComplianceConfig({ ...DEFAULT_GST_COMPLIANCE_CONFIG, ...sJson.data.gst_compliance_config });
        } else {
          setGstComplianceConfig(DEFAULT_GST_COMPLIANCE_CONFIG);
        }
        if (sJson?.data?.module_navigation_config) {
          setModuleNavigationConfig(normalizeModuleNavigationConfig(sJson.data.module_navigation_config, loadedCustomMods));
        } else {
          setModuleNavigationConfig(normalizeModuleNavigationConfig(DEFAULT_MODULE_NAV_CONFIG, loadedCustomMods));
        }
      }
      if (res.ok) {
        const json = await res.json();
        setCompanyProfile(json.data);
        const pForm = {
          addressLine1: json.data.address_line1 || '',
          addressLine2: json.data.address_line2 || '',
          city: json.data.city || '',
          stateRegion: json.data.state_region || '',
          postalCode: json.data.postal_code || '',
          contactPhone: json.data.contact_phone || '',
          contactEmail: json.data.contact_email || '',
          website: json.data.website || '',
          financialYearStartMonth: json.data.financial_year_start_month || 4,
        };
        setProfileForm(pForm);
        setInitialProfileSnapshot(JSON.stringify(pForm));
      }

    } catch (e) {
      console.error('Failed to load company profile or settings:', e);
    }
  };

  const loadThemeSettings = async (authToken = token) => {
    const activeToken = authToken || token;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/v1/layouts/theme', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        const d = json.data;
        if (d) {
          if (d.displayMode || d.display_mode) setTheme((d.displayMode || d.display_mode) === 'dark' ? 'dark' : 'light');
          if (d.themePreset || d.theme_preset) setThemePreset(d.themePreset || d.theme_preset);
          if (d.customPrimary || d.custom_primary) setCustomPrimary(d.customPrimary || d.custom_primary);
          if (d.radiusPreset || d.radius_preset) setRadiusPreset(d.radiusPreset || d.radius_preset);
          if (d.fontPreset || d.font_preset) setFontPreset(normalizeProductFontPreset(d.fontPreset || d.font_preset));
          if (d.fontSizePreset || d.font_size_preset) setFontSizePreset(d.fontSizePreset || d.font_size_preset);
          if (d.saveButtonTheme || d.save_button_theme) setSaveButtonTheme(d.saveButtonTheme || d.save_button_theme);
          if (d.saveButtonCustomColor || d.save_button_custom_color) setSaveButtonCustom(d.saveButtonCustomColor || d.save_button_custom_color);
          if (d.cancelButtonTheme || d.cancel_button_theme) setCancelButtonTheme(d.cancelButtonTheme || d.cancel_button_theme);
          if (d.cancelButtonCustomColor || d.cancel_button_custom_color) setCancelButtonCustom(d.cancelButtonCustomColor || d.cancel_button_custom_color);
          if (d.freezeScreenPreset) setFreezeScreenPreset(d.freezeScreenPreset);
          if (d.freezeScreenCustom) setFreezeScreenCustom(d.freezeScreenCustom);
          if (typeof d.freezeScreenOpacity === 'number') setFreezeScreenOpacity(d.freezeScreenOpacity);
          if (d.freezeScreenBlur) setFreezeScreenBlur(d.freezeScreenBlur);
          if (d.sidebarStyle) setSidebarStyle(d.sidebarStyle);
          if (d.sidebarActiveStyle) setSidebarActiveStyle(d.sidebarActiveStyle);
          if (d.sidebarHoverStyle) setSidebarHoverStyle(d.sidebarHoverStyle);
          if (d.sidebarHoverColor) setSidebarHoverColor(d.sidebarHoverColor);
          if (d.sidebarIconStyle) setSidebarIconStyle(d.sidebarIconStyle);
          if (d.sidebarWidthPreset) setSidebarWidthPreset(d.sidebarWidthPreset);
          if (d.sidebarShowGroupLabels !== undefined) setSidebarShowGroupLabels(d.sidebarShowGroupLabels);
          if (d.sidebarHeaderStyle) setSidebarHeaderStyle(d.sidebarHeaderStyle);
          if (d.contentWidthMode || d.content_width_mode) setContentWidthMode(d.contentWidthMode || d.content_width_mode);
          if (d.customContentWidth || d.custom_content_width) {
            const parsed = parseInt(d.customContentWidth || d.custom_content_width, 10);
            if (Number.isFinite(parsed) && parsed >= 800 && parsed <= 3200) {
              setCustomContentWidth(parsed);
            }
          }
        }
      }
    } catch (e) {
      console.error('Failed to load theme settings from backend:', e);
    }
  };

  const loadGstProfile = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/gst-profile`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setGstProfile(json.data);
        if (json.data) {
          const form = {
            legalName: json.data.legal_name || '',
            tradeName: json.data.trade_name || '',
            gstin: json.data.gstin || '',
            registrationType: json.data.registration_type || 'REGULAR',
            isComposition: !!json.data.is_composition,
          };
          setGstForm(form);
          setInitialGstSnapshot(JSON.stringify(form));
        }
      }
    } catch (e) {
      console.error('Failed to load GST profile:', e);
    }
  };

  const loadSequences = async (authToken = token, preferredType?: string) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/sequences`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        const rows = json.data || [];
        setSequences(rows);
        const invSeqCacheTarget = rows.find((s: any) => s.document_type === 'INVOICE' && s.active !== false);
        if (invSeqCacheTarget) {
          writeCachedInvoiceSequence(activeCompany.id, invSeqCacheTarget);
        }
        if (rows.length > 0) {
          const targetType = preferredType || seqForm?.documentType || 'INVOICE';
          const matchedSeq = rows.find((s: any) => s.document_type === targetType);
          if (matchedSeq) {
            const form = {
              documentType: matchedSeq.document_type,
              prefix: matchedSeq.prefix,
              paddingWidth: matchedSeq.padding_width,
              nextNumber: matchedSeq.next_number,
            };
            setSeqForm(form);
            setInitialSeqSnapshot(JSON.stringify(form));
          } else if (!preferredType) {
            const invSeq = rows.find((s: any) => s.document_type === 'INVOICE') || rows[0];
            const form = {
              documentType: invSeq.document_type,
              prefix: invSeq.prefix,
              paddingWidth: invSeq.padding_width,
              nextNumber: invSeq.next_number,
            };
            setSeqForm(form);
            setInitialSeqSnapshot(JSON.stringify(form));
          }
        }
      }
    } catch (e) {
      console.error('Failed to load sequences:', e);
    }
  };

  const loadMembers = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/users`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setMembers(json.data || []);
      }
    } catch (e) {
      console.error('Failed to load members:', e);
    }
  };

  const loadAvailableRoles = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/roles`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setAvailableRoles(json.data || []);
        if (json.data && json.data.length > 0 && !inviteRoleId) {
          setInviteRoleId(json.data[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to load roles:', e);
    }
  };

  const loadAuditEvents = async (authToken = token) => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/v1/audit-events?limit=25', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setAuditEvents(json.data || []);
      }
    } catch (e) {
      console.error('Failed to load audit events:', e);
    }
  };

  const loadModules = async (authToken = token) => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/v1/modules', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setModules(json.data || []);
      }
    } catch (e) {
      console.error('Failed to load modules:', e);
    }
  };

  const probeHealth = async () => {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/health');
      const latency = Math.round(performance.now() - t0);
      setHealthLatency(latency);
      if (res.ok) {
        const json = await res.json();
        setHealthData(json);
      }
    } catch (e) {
      console.error('Health probe failed:', e);
    }
  };

  const handleTogglePosBilling = async (enabled: boolean) => {
    if (!token || !activeCompany) return;
    const prev = posBillingEnabled;
    setPosBillingEnabled(enabled);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pos_billing_enabled: enabled }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'Failed to update POS setting');
      const persisted = json.data?.pos_billing_enabled !== false;
      setPosBillingEnabled(persisted);
      showToast(persisted ? 'POS Billing enabled on Sales & Invoices.' : 'POS Billing hidden from Sales & Invoices.');
    } catch (err: any) {
      setPosBillingEnabled(prev);
      showToast(err.message || 'Failed to update POS billing setting', true);
    }
  };

  const handleUpdateGstComplianceConfig = async (nextConfig: GstComplianceConfig) => {
    if (!token || !activeCompany) return;
    const prev = gstComplianceConfig;
    setGstComplianceConfig(nextConfig);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ gst_compliance_config: nextConfig }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'Failed to update GST compliance configuration');
      const persisted = json.data?.gst_compliance_config
        ? { ...DEFAULT_GST_COMPLIANCE_CONFIG, ...json.data.gst_compliance_config }
        : nextConfig;
      setGstComplianceConfig(persisted);
      showToast(
        persisted.enabled
          ? 'One-Click GST Filing & Compliance Exports configuration saved.'
          : 'One-Click GST Filing & Compliance Exports disabled.'
      );
    } catch (err: any) {
      setGstComplianceConfig(prev);
      showToast(err.message || 'Failed to update GST compliance configuration', true);
    }
  };

  const handleUpdateModuleNavigationConfig = async (nextConfig: ModuleNavigationConfig) => {
    if (!activeCompany || !token) return;
    const normalized = normalizeModuleNavigationConfig(nextConfig, customModulesList);
    const prev = moduleNavigationConfig;
    setModuleNavigationConfig(normalized);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ module_navigation_config: normalized }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.message || 'Failed to update module navigation order');
      }
      const persisted = json?.data?.module_navigation_config
        ? normalizeModuleNavigationConfig(json.data.module_navigation_config, customModulesList)
        : normalized;
      setModuleNavigationConfig(persisted);
      showToast('Form modules order & visibility saved.');
    } catch (err: any) {
      setModuleNavigationConfig(prev);
      showToast(err.message || 'Failed to update module navigation order', true);
    }
  };

  const handlePermanentDeleteCustomModule = async (mod: CustomModuleSummary) => {
    if (!activeCompany || !token) return;
    const targetId = mod.id || mod.api_name;
    try {
      const res = await fetch(`/api/v1/custom-modules/${encodeURIComponent(targetId)}?force=true`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 404) {
        throw new Error(json?.error?.message || json?.message || 'Failed to permanently delete custom module');
      }
      const remaining = customModulesList.filter(
        (m) => m.id !== mod.id && m.api_name !== mod.api_name
      );
      setCustomModulesList(remaining);
      const removedKey = `custom:${mod.api_name}`;
      setModuleNavigationConfig((prev) =>
        normalizeModuleNavigationConfig(
          {
            order: prev.order.filter((k) => k !== removedKey),
            hidden: prev.hidden.filter((k) => k !== removedKey),
          },
          remaining
        )
      );
      if (currentTab === 'custom-records' && parseRouteFromLocation().customModule === mod.api_name) {
        navigateToTab('overview', undefined, { replace: true });
      }
      showToast(`Custom module "${mod.label_plural}" permanently deleted.`);
    } catch (err: any) {
      showToast(err.message || 'Failed to delete custom module', true);
      throw err;
    }
  };

  // Phase 2 Mutation Handlers
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeCompany) return;
    setSavingSettings(true);

    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(profileForm),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to save profile');

      setCompanyProfile(json.data);
      setInitialProfileSnapshot(JSON.stringify(profileForm));
      showToast('Company profile and business address saved to PostgreSQL.');
      loadSetupStatus(token);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveGst = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeCompany) return;

    // Validate GST format before sending
    const check = validateGSTIN(gstForm.gstin);
    if (!check.valid) {
      showToast(check.error || 'Invalid GSTIN', true);
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/gst-profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(gstForm),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to save GST profile');

      setGstProfile(json.data);
      setInitialGstSnapshot(JSON.stringify(gstForm));
      showToast(`GSTIN ${json.data.gstin} (${json.data.state_name}) saved successfully.`);
      loadSetupStatus(token);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeCompany) return;
    setSavingSettings(true);

    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/sequences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(seqForm),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to save sequence');

      setInitialSeqSnapshot(JSON.stringify(seqForm));
      showToast(`Document numbering format saved: ${seqForm.prefix}${'0'.repeat(Math.max(0, seqForm.paddingWidth - String(seqForm.nextNumber).length))}${seqForm.nextNumber}`);
      loadSequences(token, seqForm.documentType);
      loadSetupStatus(token);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeCompany) return;
    const errs: Record<string, string> = {};
    if (!inviteName.trim()) {
      errs.name = 'Full name is required.';
    }
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) {
      errs.email = 'A valid email address is required.';
    }
    if (Object.keys(errs).length > 0) {
      setInviteErrors(errs);
      return;
    }

    setInviteBusy(true);
    setInviteErrors({});

    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: inviteEmail,
          displayName: inviteName,
          roleId: inviteRoleId,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to invite user');

      showToast(`Invited ${inviteName} (${inviteEmail}) to ${activeCompany.displayName}`);
      setShowInviteModal(false);
      setInviteEmail('');
      setInviteName('');
      loadMembers(token);
      loadSetupStatus(token);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setInviteBusy(false);
    }
  };

  const handleToggleMemberStatus = async (memberId: string, currentStatus: string) => {
    if (!token || !activeCompany) return;
    const newStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/users/${memberId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to update user status');

      showToast(`Member status updated to ${newStatus}`);
      loadMembers(token);
    } catch (err: any) {
      showToast(err.message, true);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!token || !activeCompany) return;
    if (!(await appConfirm({ title: 'Remove Team Member', message: 'Are you sure you want to remove this member? Their active sessions will be revoked.', confirmLabel: 'Remove Member' }))) return;

    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/users/${memberId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to remove member');

      showToast('Member removed from company.');
      loadMembers(token);
      loadSetupStatus(token);
    } catch (err: any) {
      showToast(err.message, true);
    }
  };

  const mapRoleToChip = (roleName: string): Role => {
    const lower = (roleName || '').toLowerCase();
    if (lower.includes('owner')) return 'owner';
    if (lower.includes('admin')) return 'admin';
    if (lower.includes('read')) return 'viewer';
    return 'member';
  };

  const isDarkSidebar = theme === 'dark' || sidebarStyle === 'contrast';
  const { logoSrc: appLogoSrc } = useThemeBrandAssets({
    themePreset: Boolean(token && user) ? themePreset : 'emerald',
    isDark: theme === 'dark',
    customPrimary: Boolean(token && user) ? customPrimary : '#059669',
  });
  const { logoSrc: sidebarLogoSrc, iconSrc: sidebarIconSrc } = useThemeBrandAssets({
    themePreset,
    isDark: isDarkSidebar,
    customPrimary,
  });

  if (portalInvoiceToken) {
    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading invoice portal..." />}>
        <PublicInvoicePortalView token={portalInvoiceToken} />
      </React.Suspense>
    );
  }

  if (publicLegalPage) {
    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading document..." />}>
        <PublicLegalView
          page={publicLegalPage}
          logoSrc={appLogoSrc}
          token={token}
          user={user}
          googleEnabled={Boolean(oidcConfig?.googleEnabled)}
          onNavigatePage={navigatePublicLegal}
          onAccountDeleted={() => {
            setToken(null);
            setUser(null);
            setActiveCompany(null);
            setCompanies([]);
          }}
        />
      </React.Suspense>
    );
  }

  // Render Loading Splash
  if (initializing) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4">
          <img
            src={appLogoSrc}
            alt="Inaiya Kanakku — Billing + Business"
            className="h-16 sm:h-20 w-auto object-contain drop-shadow-sm select-none"
            draggable={false}
          />
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span className="text-xs text-muted-foreground font-medium">Connecting to workspace...</span>
        </div>
      </div>
    );
  }

  // Render Thank-You / Farewell Screen after self-service account deletion (15s auto-redirect)
  if (accountDeletedGoodbye) {
    const progressPct = Math.round(((15 - goodbyeSecondsLeft) / 15) * 100);
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-border bg-card shadow-2xl p-8 text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Thank you for being with us
              {accountDeletedGoodbye.displayName ? `, ${accountDeletedGoodbye.displayName}` : ''}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Your account
              {accountDeletedGoodbye.email ? ` (${accountDeletedGoodbye.email})` : ''} and all
              associated personal and sole-owned organization data have been permanently deleted.
            </p>
          </div>

          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-foreground/90 leading-relaxed flex items-start gap-3 text-left">
            <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              We&apos;re grateful for the time you spent with <strong>Inaiya Kanakku</strong>. You are
              always welcome back anytime — whenever you&apos;re ready to return, we&apos;ll be right here.
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Clock className="w-3.5 h-3.5 text-primary" />
              <span>
                Redirecting to the home page in{' '}
                <span className="font-mono font-bold text-foreground">{goodbyeSecondsLeft}</span>{' '}
                second{goodbyeSecondsLeft === 1 ? '' : 's'}...
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-1000 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setAccountDeletedGoodbye(null);
              if (typeof window !== 'undefined' && window.location.hash) {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
              }
            }}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Go to Home Page Now
          </button>
        </div>
      </div>
    );
  }

  // Render Authentication Screen & Full Marketing Landing Experience (Emerald Ledger default)
  if (!token || !user) {
    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading sign in..." />}>
        <LandingAndAuthView
          theme={theme}
          setTheme={setTheme}
          themePreset="emerald"
          customPrimary="#047857"
          authMode={authMode}
          setAuthMode={setAuthMode}
          handleLogin={handleLogin}
          handleRegister={handleRegister}
          regCompany={regCompany}
          setRegCompany={setRegCompany}
          regName={regName}
          setRegName={setRegName}
          regEmail={regEmail}
          setRegEmail={setRegEmail}
          regPassword={regPassword}
          setRegPassword={setRegPassword}
          regCurrency={regCurrency}
          setRegCurrency={setRegCurrency}
          regError={regError}
          regBusy={regBusy}
          oidcConfig={oidcConfig}
          ssoError={ssoError}
          onOpenLegalPage={navigatePublicLegal}
        />
      </React.Suspense>
    );
  }

  const sidebarModuleIcons: Record<string, React.ReactNode> = {
    customers: <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
    products: <Package className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
    invoices: <Receipt className="h-4 w-4 text-primary" />,
    quotations: <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
    payments: <CreditCard className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
    expenses: <Receipt className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
    inventory: <Boxes className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
    accounts: <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
    orders: <ShoppingBag className="h-4 w-4 text-pink-600 dark:text-pink-400" />,
  };

  const navigateToCustomModule = (apiName: string) => {
    const permalink = buildPermalink('custom-records', undefined, undefined, undefined, apiName);
    setCurrentTab('custom-records');
    setInitialCreateTab(null);
    setMobileSidebarOpen(false);
    try {
      localStorage.setItem('billing_active_tab', 'custom-records');
    } catch {
      // ignore
    }
    commitHashNavigation(permalink, { tab: 'custom-records', customModule: apiName });
    setLocationHash(typeof window !== 'undefined' ? window.location.hash : permalink);
  };

  const visibleFormModules = getOrderedModulesForDisplay(moduleNavigationConfig, customModulesList).filter(
    (m) => !m.hidden
  );
  const currentCustomModuleSlug =
    currentTab === 'custom-records' ? parseRouteFromLocation().customModule : undefined;

  const sidebarNavGroups = (
    <>
      {/* Fixed Group 1: Workspace */}
      <SidebarGroup label="WORKSPACE">
        <SidebarItem
          icon={<LayoutDashboard className="h-4 w-4 text-primary" />}
          active={currentTab === 'overview'}
          href={buildPermalink('overview')}
          onClick={(e?: React.MouseEvent) => {
            e?.preventDefault();
            navigateToTab('overview');
            setMobileSidebarOpen(false);
          }}
        >
          Dashboard
        </SidebarItem>

        <SidebarItem
          icon={<BarChart3 className="h-4 w-4 text-primary" />}
          active={currentTab === 'reports'}
          href={buildPermalink('reports')}
          onClick={(e?: React.MouseEvent) => {
            e?.preventDefault();
            navigateToTab('reports');
            setMobileSidebarOpen(false);
          }}
        >
          Reports
        </SidebarItem>
      </SidebarGroup>

      {/* Group 2: Ordered & Customizable Form Modules (System + Custom) */}
      {visibleFormModules.length > 0 && (
        <SidebarGroup label="SYSTEM MODULES">
          {visibleFormModules.map((mod) => {
            if (!mod.isSystem && mod.apiName) {
              const targetHref = buildPermalink('custom-records', undefined, undefined, undefined, mod.apiName);
              return (
                <SidebarItem
                  key={mod.key}
                  icon={<Layers className="h-4 w-4 text-primary" />}
                  active={currentTab === 'custom-records' && currentCustomModuleSlug === mod.apiName}
                  href={targetHref}
                  onClick={(e?: React.MouseEvent) => {
                    e?.preventDefault();
                    navigateToCustomModule(mod.apiName!);
                  }}
                >
                  {mod.label}
                </SidebarItem>
              );
            }

            const tabKey = mod.key as AppTab;
            return (
              <SidebarItem
                key={mod.key}
                icon={sidebarModuleIcons[mod.key] || <Boxes className="h-4 w-4 text-primary" />}
                active={currentTab === tabKey}
                href={buildPermalink(tabKey)}
                onClick={(e?: React.MouseEvent) => {
                  e?.preventDefault();
                  navigateToTab(tabKey);
                  setMobileSidebarOpen(false);
                }}
              >
                {mod.label}
              </SidebarItem>
            );
          })}
        </SidebarGroup>
      )}

      {/* Fixed Group 3: Automation & Messaging */}
      <SidebarGroup label="AUTOMATION & MESSAGING">
        <SidebarItem
          icon={<Workflow className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
          active={currentTab === 'workflows'}
          href={buildPermalink('workflows')}
          onClick={(e?: React.MouseEvent) => {
            e?.preventDefault();
            navigateToTab('workflows');
            setMobileSidebarOpen(false);
          }}
        >
          Workflows
        </SidebarItem>

        <SidebarItem
          icon={<Send className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
          active={currentTab === 'communications'}
          href={buildPermalink('communications')}
          onClick={(e?: React.MouseEvent) => {
            e?.preventDefault();
            navigateToTab('communications');
            setMobileSidebarOpen(false);
          }}
        >
          Communications
        </SidebarItem>

        <SidebarItem
          icon={<Bell className="h-4 w-4 text-amber-500 dark:text-amber-400" />}
          active={currentTab === 'notifications'}
          href={buildPermalink('notifications')}
          onClick={(e?: React.MouseEvent) => {
            e?.preventDefault();
            navigateToTab('notifications');
            setMobileSidebarOpen(false);
          }}
        >
          <span className="flex items-center justify-between w-full gap-2">
            <span>Notifications &amp; Reminders</span>
            {unreadNotificationsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </span>
        </SidebarItem>
      </SidebarGroup>

      {/* Fixed Group 4: Admin Operations (strictly restricted to inaiyakanakku@gmail.com) */}
      {isCouponAdmin && (
        <SidebarGroup label="ADMIN OPERATIONS">
          <SidebarItem
            icon={<Ticket className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            active={currentTab === 'admin-coupons'}
            href={buildPermalink('admin-coupons')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('admin-coupons');
              setMobileSidebarOpen(false);
            }}
          >
            Coupon Manager
          </SidebarItem>
        </SidebarGroup>
      )}
    </>
  );

  const sidebarFooterContent = (
    <div className="pt-2 border-t border-[var(--sidebar-border)]/60">
      <ul className="list-none m-0 p-0 border-0 space-y-0.5">
        <SidebarItem
          icon={<Settings className="h-4 w-4" />}
          active={currentTab === 'settings' || currentTab === 'users' || currentTab === 'rbac' || currentTab === 'audit' || currentTab === 'health' || currentTab === 'modules' || currentTab === 'module-builder' || currentTab === 'template-builder'}
          href={buildPermalink('settings', settingsSubTab)}
          onClick={(e?: React.MouseEvent) => {
            e?.preventDefault();
            navigateToTab('settings');
            setMobileSidebarOpen(false);
          }}
        >
          Settings
        </SidebarItem>
      </ul>
    </div>
  );

  // Render Authenticated Shell
  return (
    <div data-app-shell="true" className="flex h-[100dvh] w-full overflow-hidden bg-background text-foreground">
      {/* Mobile Drawer (Slides in on small screens < md) */}
      <SidebarDrawer
        open={mobileSidebarOpen}
        onOpenChange={setMobileSidebarOpen}
        label="Platform"
        activeStyle={sidebarActiveStyle}
        hoverStyle={sidebarHoverStyle}
        iconStyle={sidebarIconStyle}
        showGroupLabels={sidebarShowGroupLabels}
        headerStyle={sidebarHeaderStyle}
        className="bg-[var(--sidebar-bg)] text-foreground select-none"
        header={
          <ResponsiveSidebarBrand
            collapsed={false}
            logoSrc={sidebarLogoSrc}
            iconSrc={sidebarIconSrc}
          />
        }
        footer={sidebarFooterContent}
      >
        {sidebarNavGroups}
      </SidebarDrawer>

      {/* Persistent Left Navigation Panel (Billing + CRM) - Visible on medium+ screens */}
      <Sidebar
        width={sidebarWidthPreset === 'compact' ? 220 : sidebarWidthPreset === 'spacious' ? 280 : 250}
        railWidth={64}
        collapsed={sidebarCollapsed}
        onCollapsedChange={handleSidebarCollapsedChange}
        label="Platform"
        activeStyle={sidebarActiveStyle}
        hoverStyle={sidebarHoverStyle}
        iconStyle={sidebarIconStyle}
        showGroupLabels={sidebarShowGroupLabels}
        headerStyle={sidebarHeaderStyle}
        className={cn(
          "hidden md:flex bg-[var(--sidebar-bg)] border-r border-[var(--sidebar-border)] text-foreground select-none transition-[width] duration-200 ease-out",
          sidebarStyle === 'lyte-glass' && "backdrop-blur-md"
        )}
        header={
          <ResponsiveSidebarBrand
            collapsed={sidebarCollapsed}
            logoSrc={sidebarLogoSrc}
            iconSrc={sidebarIconSrc}
          />
        }
        footer={sidebarFooterContent}
      >
        {sidebarNavGroups}
      </Sidebar>

      {/* Main Workspace Area */}
      <div className="flex flex-1 flex-col min-h-0 min-w-0 overflow-hidden">
        {/* Top Navigation & Global Action Bar */}
        <header className="relative flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 md:px-6 z-40">
          {/* Mobile hamburger menu button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden p-1.5 -ml-2 mr-2 text-muted-foreground hover:text-foreground shrink-0 cursor-pointer h-9 w-9 inline-flex items-center justify-center"
            aria-label="Open mobile navigation menu"
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* Left: Global Search Input with Popover Dropdown (no freeze layer) */}
          <div className="relative flex-1 max-w-md z-50">
            <div className="relative flex items-center">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchOpen(false);
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder="Search invoices, customers, products, settings..."
                className="w-full h-9 pl-9 pr-16 bg-muted/50 hover:bg-muted focus:bg-card border border-border rounded-lg text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-muted-foreground dark:hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : (
                <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono font-semibold bg-white dark:bg-background border border-border rounded text-muted-foreground">
                  Ctrl+K
                </kbd>
              )}
            </div>

            {/* In-place Popover Dropdown directly below the search input */}
            {searchOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent"
                  onClick={() => setSearchOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1.5 w-full min-w-[360px] max-w-lg bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                  <div className="max-h-84 overflow-y-auto p-1.5 space-y-1 text-xs">
                    <div className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                      <span>Quick Navigation &amp; Records</span>
                      {searchQuery && (
                        <span className="text-[10px] font-normal text-blue-600 font-mono">
                          filter: "{searchQuery}"
                        </span>
                      )}
                    </div>

                    {[
                      { label: 'Invoices & Counter Billing', sub: 'Tax invoices, billing, and statements', tab: 'invoices' },
                      { label: 'Quotations & Estimates', sub: 'Proposals, rate agreements, and 1-click invoice conversion', tab: 'quotations' },
                      { label: 'Customers Directory', sub: 'Retail & wholesale client accounts', tab: 'customers' },
                      { label: 'Products & Pricing Catalog', sub: 'Inventory, SKU, and price profiles', tab: 'products' },
                      { label: 'Payment Collections & Receipts', sub: 'Bank deposits and UPI settlements', tab: 'payments' },
                      { label: 'Sales Orders Queue', sub: 'Fulfillment & pending orders', tab: 'orders' },
                      { label: 'Chart of Accounts', sub: 'Financial balances and ledgers', tab: 'accounts' },
                      { label: 'Template Builder & PDF Studio', sub: 'Document designer and templates in Settings', tab: 'settings', subTab: 'templates' as SettingsSubTab },
                      { label: 'Custom Module Builder', sub: 'Dynamic schema and custom fields', tab: 'module-builder' },
                      { label: 'Company Profile & GST Jurisdiction', sub: 'Business settings', tab: 'settings' },
                    ]
                      .filter(
                        (item) =>
                          !searchQuery ||
                          item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          item.sub.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((item, idx) => (
                        <div
                          key={idx}
                          onClick={() => {
                            navigateToTab(item.tab as any, (item as any).subTab);
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="p-2.5 rounded-lg hover:bg-blue-50 dark:hover:bg-primary/10 cursor-pointer flex items-center justify-between text-foreground transition-colors"
                        >
                          <div>
                            <div className="font-semibold">{item.label}</div>
                            <div className="text-[11px] text-muted-foreground dark:text-muted-foreground">{item.sub}</div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                        </div>
                      ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Company selector, + Create action, Notifications, User */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Company / Workspace Switcher with Org ID & Delete (dropdown only when >1 org) */}
            {companies.length > 1 ? (
              <div className="relative z-50">
                <button
                  type="button"
                  onClick={() => setOrgMenuOpen(!orgMenuOpen)}
                  title={activeCompany?.id ? `${activeCompany.displayName} • Org ID: ${activeCompany.id}` : 'Organizations'}
                  className="flex items-center gap-1.5 text-xs font-semibold text-foreground bg-muted hover:bg-accent border border-border rounded-lg px-2.5 py-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <Building2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span className="hidden sm:inline truncate max-w-[130px]">{activeCompany?.displayName || 'My Workspace'}</span>
                  {activeCompany?.id && (
                    <span className="font-mono text-[10px] font-medium text-muted-foreground bg-background/80 border border-border/70 rounded px-1.5 py-0.5 shrink-0">
                      {activeCompany.id.slice(0, 8)}
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                </button>

                {orgMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setOrgMenuOpen(false)} />
                  <div className="absolute right-0 top-10 w-[340px] max-w-[calc(100vw-24px)] bg-card rounded-xl border border-border shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-border/60 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Organizations ({companies.length})
                      </span>
                      <span className="text-[10px] text-muted-foreground">Select or manage</span>
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-1">
                      {companies.map((c) => {
                        const isActive = c.id === activeCompany?.id;
                        const canDelete = companies.length > 1;
                        return (
                          <div
                            key={c.id}
                            className={cn(
                              'group flex items-start gap-2 px-2.5 py-2 rounded-lg transition-colors border',
                              isActive
                                ? 'bg-primary/10 border-primary/25 text-foreground'
                                : 'border-transparent hover:bg-muted/70 text-foreground'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOrgMenuOpen(false);
                                if (!isActive) handleSwitchCompany(c.id);
                              }}
                              className="flex-1 min-w-0 text-left flex items-start gap-2 cursor-pointer"
                            >
                              <div className="pt-0.5 shrink-0">
                                {isActive ? (
                                  <Check className="h-3.5 w-3.5 text-primary stroke-[2.5]" />
                                ) : (
                                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-semibold truncate max-w-[165px]">
                                    {c.displayName}
                                  </span>
                                  <span className="text-[10px] font-medium text-muted-foreground">
                                    ({c.baseCurrency})
                                  </span>
                                  {c.role && (
                                    <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                      {c.role}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                                  <span className="truncate" title={c.id}>ID: {c.id}</span>
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyOrgId(c.id);
                                }}
                                title="Copy Org ID"
                                aria-label={`Copy Org ID for ${c.displayName}`}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-background transition-colors cursor-pointer"
                              >
                                {copiedOrgId === c.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={!canDelete}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrgMenuOpen(false);
                                  setOrgToDelete(c);
                                }}
                                title={
                                  canDelete
                                    ? `Delete ${c.displayName} (${c.id.slice(0, 8)})`
                                    : 'Cannot delete your only remaining organization'
                                }
                                aria-label={`Delete ${c.displayName}`}
                                className={cn(
                                  'p-1.5 rounded-md transition-colors',
                                  canDelete
                                    ? 'text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer'
                                    : 'text-muted-foreground/35 cursor-not-allowed'
                                )}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
              </div>
            ) : (
              <div
                title={activeCompany?.id ? `${activeCompany.displayName} • Org ID: ${activeCompany.id}` : 'Organization'}
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground bg-muted border border-border rounded-lg px-2.5 py-1.5 shadow-2xs"
              >
                <Building2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span className="hidden sm:inline truncate max-w-[130px]">{activeCompany?.displayName || 'My Workspace'}</span>
                {activeCompany?.id && (
                  <span className="font-mono text-[10px] font-medium text-muted-foreground bg-background/80 border border-border/70 rounded px-1.5 py-0.5 shrink-0">
                    {activeCompany.id.slice(0, 8)}
                  </span>
                )}
              </div>
            )}

            {/* Compact Theme-Aware + Quick Create Icon Button with Dropdown */}
            <div className="relative z-50">
              <button
                type="button"
                onClick={() => setCreateMenuOpen(!createMenuOpen)}
                className="h-8 w-8 rounded-[9px] btn-create-icon grid place-items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                title="Quick Create"
                aria-label="Quick Create"
                aria-expanded={createMenuOpen}
                aria-haspopup="menu"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
              </button>

              {createMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setCreateMenuOpen(false)} />
                  <div className="absolute right-0 top-10 w-60 bg-card rounded-xl border border-border shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150 max-h-[80dvh] overflow-y-auto">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Reminders
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false);
                        setQuickReminderContext({ sourceType: 'GENERAL' });
                        setQuickReminderOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <BellPlus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>New Reminder</span>
                    </button>

                    <div className="my-1 h-px bg-border/60" />

                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Modules
                    </div>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('invoices'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <Receipt className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>New Invoice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('quotations'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>New Quotation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('orders'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
                      <span>New Order</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('customers'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>New Customer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('products'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <Package className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>New Product</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('payments'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <CreditCard className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                      <span>New Payment</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('expenses'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <Receipt className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      <span>New Expense</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('inventory'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <Boxes className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>New Stock Movement</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToCreate('accounts'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left cursor-pointer"
                    >
                      <Building2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>New Account</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Global Compose Email Action */}
            <button
              type="button"
              onClick={() => openEmailCompose({ entrySource: 'global' })}
              className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
              title="Compose Email"
              aria-label="Compose Email"
            >
              <Mail className="h-4 w-4" />
            </button>

            {/* Notifications Bell */}
            <div className="relative z-50">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(!notificationsOpen);
                  if (!notificationsOpen) {
                    loadNotifications();
                  }
                }}
                className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                title={`Notifications (${unreadNotificationsCount} unread)`}
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center ring-2 ring-white dark:ring-card">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotificationsOpen(false)} />
                  <div className="absolute right-0 top-10 w-80 sm:w-96 bg-card rounded-2xl border border-border shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between pb-2.5 border-b border-border">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground">Notifications</span>
                        {unreadNotificationsCount > 0 && (
                          <span className="text-[10px] text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-full font-semibold border border-rose-200/50">
                            {unreadNotificationsCount} Unread
                          </span>
                        )}
                      </div>
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 font-medium transition-colors cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {/* All / Unread / Read filter inside Notification Center */}
                    <div className="flex items-center gap-1 pt-2.5">
                      {(
                        [
                          { id: 'ALL', label: 'All' },
                          { id: 'UNREAD', label: `Unread (${unreadNotificationsCount})` },
                          { id: 'READ', label: 'Read' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setNotificationCenterFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                            notificationCenterFilter === tab.id
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2 mt-2.5 max-h-80 overflow-y-auto pr-1">
                      {(() => {
                        const filteredCenterNotifs = inAppNotifications.filter((n) => {
                          if (notificationCenterFilter === 'UNREAD') return !n.is_read;
                          if (notificationCenterFilter === 'READ') return Boolean(n.is_read);
                          return true;
                        });
                        if (filteredCenterNotifs.length === 0) {
                          return (
                            <div className="py-8 text-center text-xs text-muted-foreground italic">
                              {notificationCenterFilter === 'UNREAD'
                                ? 'No unread notifications.'
                                : notificationCenterFilter === 'READ'
                                ? 'No read notifications.'
                                : 'No notifications at this time.'}
                            </div>
                          );
                        }
                        return filteredCenterNotifs.map((notif) => {
                          const cat = String(notif.type || notif.category || 'SYSTEM').toUpperCase();
                          const isReminder = cat === 'REMINDER' && Boolean(notif.reminder_id);
                          return (
                            <div
                              key={notif.id}
                              onClick={() => {
                                if (!notif.is_read) {
                                  markNotificationRead(notif.id);
                                }
                                const targetUrl = notif.action_url || notif.link_url;
                                if (targetUrl) {
                                  window.location.hash = targetUrl;
                                }
                                setNotificationsOpen(false);
                              }}
                              className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                                notif.is_read
                                  ? 'bg-muted/40 border-border/40 opacity-80 hover:opacity-100'
                                  : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200/60 dark:border-indigo-800/40 shadow-sm'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-semibold text-foreground">{notif.title}</div>
                                {!notif.is_read && (
                                  <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1" />
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                                {notif.message}
                              </div>
                              <div className="text-[10px] text-muted-foreground mt-1.5 flex items-center justify-between gap-2">
                                <span>{formatAppTime(notif.notified_at || notif.created_at)}</span>
                                <span className="font-mono text-[9px] uppercase tracking-wider">{cat}</span>
                              </div>
                              <div
                                className="mt-2 pt-1.5 border-t border-border/50 flex flex-wrap items-center justify-between gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center gap-1">
                                  {isReminder && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => snoozeNotification(notif, 15)}
                                        className="px-2 py-0.5 rounded-md border border-border bg-background hover:bg-accent text-[10px] font-medium text-foreground cursor-pointer"
                                      >
                                        Snooze 15m
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => snoozeNotification(notif, 60)}
                                        className="px-2 py-0.5 rounded-md border border-border bg-background hover:bg-accent text-[10px] font-medium text-foreground cursor-pointer"
                                      >
                                        +1h
                                      </button>
                                    </>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      notif.is_read
                                        ? markNotificationUnread(notif.id)
                                        : markNotificationRead(notif.id)
                                    }
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                                  >
                                    <MailOpen className="h-2.5 w-2.5" />
                                    {notif.is_read ? 'Unread' : 'Read'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => dismissNotification(notif)}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                  >
                                    <X className="h-2.5 w-2.5" />
                                    Dismiss
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>

                    <div className="pt-3 mt-2 border-t border-border flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigateToTab('notifications');
                          setNotificationsOpen(false);
                        }}
                        className="w-full py-1.5 px-3 rounded-lg bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold transition-colors text-center cursor-pointer"
                      >
                        Manage Notifications
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* User Profile Avatar with Details */}
            <div className="relative z-50">
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-accent transition-colors cursor-pointer"
              >
                {user?.imageUrl || (user as any)?.image_url ? (
                  <img
                    src={user.imageUrl || (user as any).image_url}
                    alt={user.displayName || 'User'}
                    className="w-8 h-8 rounded-full object-cover border border-blue-200 dark:border-blue-800/40 shadow-2xs shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center justify-center border border-blue-200 dark:border-blue-800/40 shrink-0">
                    {user?.displayName ? user.displayName.slice(0, 1).toUpperCase() : 'S'}
                  </div>
                )}
                <div className="text-left hidden md:block">
                  <div className="text-xs font-bold text-foreground leading-tight">
                    {user?.displayName || 'User'}
                  </div>
                  <div className="text-[10px] text-muted-foreground capitalize">
                    {activeCompany?.role || 'Admin'}
                  </div>
                </div>
                <ChevronDown className="h-3 w-3 text-muted-foreground hidden sm:inline" />
              </button>

              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                  <div className="absolute right-0 top-11 w-64 bg-card rounded-xl border border-border shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-3 py-2 border-b border-border flex items-center gap-2.5">
                      {user?.imageUrl || (user as any)?.image_url ? (
                        <img
                          src={user.imageUrl || (user as any).image_url}
                          alt={user.displayName || 'User'}
                          className="w-9 h-9 rounded-full object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center shrink-0">
                          {user?.displayName ? user.displayName.slice(0, 1).toUpperCase() : 'U'}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-foreground truncate">{user?.displayName}</div>
                        <div className="text-[11px] text-muted-foreground truncate">{user?.email}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('settings', 'profile'); setUserMenuOpen(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-foreground hover:bg-accent text-left cursor-pointer"
                    >
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Company Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubscriptionInitialSection('plans');
                        navigateToTab('subscription');
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs text-foreground hover:bg-accent text-left whitespace-nowrap cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span>Subscription</span>
                      </span>
                      {(subscriptionSnapshot?.subscription?.planId || 'starter') === 'starter' ? (
                        <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                          <span className="text-[11px] font-medium text-muted-foreground">Free</span>
                          <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold leading-none">
                            Upgrade
                          </span>
                        </span>
                      ) : (
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold leading-none">
                          {subscriptionSnapshot?.plan?.name || 'Active'}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserManualOpen(true);
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-foreground hover:bg-accent text-left cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>User Manual</span>
                    </button>
                    <div className="h-px bg-border my-1" />
                    <button
                      type="button"
                      onClick={() => { setUserMenuOpen(false); void handleLogout(); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left font-medium cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>



        {/* Workspace Body */}
        <main
          className={cn(
            "flex-1 bg-background text-foreground min-h-0 min-w-0",
            currentTab === 'settings' || currentTab === 'template-builder' || currentTab === 'module-builder'
              ? "overflow-hidden p-0 flex flex-col [scrollbar-gutter:auto]"
              : "overflow-y-auto p-4 md:p-6 [scrollbar-gutter:stable]"
          )}
        >
          <ErrorBoundary>
            <React.Suspense fallback={<ChunkLoadFallback />}>
            {/* TAB: BILLING + CRM OVERVIEW DASHBOARD */}
            {currentTab === 'overview' && (
              <div className="space-y-4">
                {/* Optional Dismissible Setup Banner */}
                {setupStatus && !setupStatus.isFullySetup && !setupBannerDismissed && (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 dark:bg-primary/10 p-3.5 flex items-center justify-between text-xs text-foreground shadow-2xs">
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-[11px]">
                        {setupStatus.progressPercent}%
                      </span>
                      <div>
                        <span className="font-semibold block">Company Setup in Progress ({setupStatus.completedCount}/{setupStatus.totalCount} completed)</span>
                        <span className="text-[11px] text-muted-foreground">Complete GST profile and document sequences to unlock full automations.</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSetupDetails(!showSetupDetails)}
                        className="text-xs font-semibold text-primary hover:underline px-2 py-1"
                      >
                        {showSetupDetails ? 'Hide Checklist' : 'View Checklist'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupBannerDismissed(true)}
                        className="p-1 rounded text-blue-500 hover:text-blue-800"
                        title="Dismiss"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Expandable Setup Checklist */}
                {showSetupDetails && setupStatus && (
                  <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-primary" /> Setup Checklist
                      </h3>
                      <span className="text-xs font-mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                        {setupStatus.progressPercent}%
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {setupStatus.checklist.map((item) => (
                        <div
                          key={item.key}
                          className={`p-2.5 rounded-lg border text-xs flex flex-col justify-between ${item.completed ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'
                            }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="font-semibold text-foreground">{item.label}</span>
                              {item.completed ? (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                                  <Check className="h-3 w-3" /> Done
                                </span>
                              ) : (
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-0.5">
                                  <Clock className="h-3 w-3" /> Needed
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground">{item.description}</p>
                          </div>
                          <div className="mt-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (item.tab === 'settings' || item.tab === 'gst' || item.tab === 'sequences') {
                                  navigateToTab('settings', item.tab === 'gst' ? 'gst' : item.tab === 'sequences' ? 'sequences' : 'profile');
                                } else {
                                  navigateToTab(item.tab as any);
                                }
                              }}
                              className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                            >
                              Configure &rarr;
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* The Core Billing + CRM Overview Dashboard */}
                <OverviewDashboardView
                  userName={user?.displayName || 'User'}
                  companyName={activeCompany?.displayName || 'Your Workspace'}
                  currency={activeCompany?.baseCurrency === 'INR' ? '₹' : activeCompany?.baseCurrency || '₹'}
                  metrics={dashboardMetrics}
                  onNavigateTab={(tab, sub) => {
                    if (tab === 'invoices') {
                      navigateToTab('invoices');
                    } else if (tab === 'quotations') {
                      navigateToTab('quotations');
                    } else if (tab === 'payments' || tab === 'opportunities' || tab === 'leads') {
                      navigateToTab('custom-records');
                    } else if (tab === 'tasks') {
                      navigateToTab('tasks');
                    } else if (tab === 'customers') {
                      navigateToTab('customers');
                    } else if (tab === 'audit') {
                      navigateToTab('audit');
                    } else if (tab === 'settings') {
                      navigateToTab('settings', sub as any);
                    } else if (tab === 'reports') {
                      navigateToTab('reports');
                    } else {
                      navigateToTab(tab as any);
                    }
                  }}
                  onNewInvoice={() => navigateToTab('invoices')}
                  onAddCustomer={() => navigateToTab('customers')}
                  onCreateTask={() => navigateToTab('tasks')}
                  onRecordPayment={() => navigateToTab('custom-records')}
                />
              </div>
            )}

            {/* TAB: REPORTS & ANALYTICS */}
            {currentTab === 'reports' && (
              <ReportsView
                token={token || ''}
                companyId={activeCompany?.id || ''}
                permissions={permissions}
                activeCompany={activeCompany}
                gstComplianceConfig={gstComplianceConfig}
                onOpenComplianceSettings={() => navigateToTab('settings', 'profile')}
              />
            )}

            {/* TAB: COMPANY & SETTINGS */}
            {currentTab === 'settings' && (
              <SettingsView
                activeTab={
                  settingsSubTab === 'profile' || !settingsSubTab
                    ? 'company_details'
                    : settingsSubTab === 'gst'
                    ? 'company_details'
                    : settingsSubTab === 'template-builder'
                    ? 'templates'
                    : settingsSubTab
                }
                onTabChange={(tab: any) => handleSettingsSubTabChange(tab)}
                initialDetailId={parseRouteFromLocation().tab === 'settings' ? parseRouteFromLocation().detailId : undefined}
                initialCreate={parseRouteFromLocation().tab === 'settings' && !!parseRouteFromLocation().isCreate}
                initialEdit={parseRouteFromLocation().tab === 'settings' && !!parseRouteFromLocation().isEdit}
                initialDelete={parseRouteFromLocation().tab === 'settings' && !!parseRouteFromLocation().isDelete}
                posBillingEnabled={posBillingEnabled}
                onTogglePosBilling={handleTogglePosBilling}
                gstComplianceConfig={gstComplianceConfig}
                onUpdateGstComplianceConfig={handleUpdateGstComplianceConfig}
                moduleNavigationConfig={moduleNavigationConfig}
                onUpdateModuleNavigationConfig={handleUpdateModuleNavigationConfig}
                customModules={customModulesList}
                onPermanentDeleteCustomModule={handlePermanentDeleteCustomModule}
                onModulesChanged={() => loadCustomModules()}
                onBackToHome={() => navigateToTab('overview')}
                activeCompany={activeCompany}
                companyProfile={companyProfile}
                permissions={permissions}
                setCompanyProfile={setCompanyProfile}
                gstProfile={gstProfile}
                setGstProfile={setGstProfile}
                profileForm={profileForm}
                setProfileForm={setProfileForm}
                gstForm={gstForm}
                setGstForm={setGstForm}
                seqForm={seqForm}
                setSeqForm={setSeqForm}
                sequences={sequences}
                setInitialSeqSnapshot={setInitialSeqSnapshot}
                handleSaveProfile={handleSaveProfile}
                handleSaveGst={handleSaveGst}
                handleSaveSequence={handleSaveSequence}
                validateGSTIN={validateGSTIN}
                savingSettings={savingSettings}
                initialProfileSnapshot={initialProfileSnapshot}
                initialGstSnapshot={initialGstSnapshot}
                initialSeqSnapshot={initialSeqSnapshot}
                token={token}
                currentUser={user}
                onUpdateUser={(updated: Partial<User>) => {
                  setUser((prev) => (prev ? { ...prev, ...updated } : null));
                }}
                members={members}
                availableRoles={availableRoles}
                onInviteUser={async (name, email, roleId, imageUrl?: string | null) => {
                  if (!token || !activeCompany) return;
                  const res = await fetch(`/api/v1/companies/${activeCompany.id}/users`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ email, displayName: name, roleId, imageUrl }),
                  });
                  const json = await res.json();
                  if (!res.ok) throw new Error(json.error?.message || 'Failed to invite user');
                  showToast(`Invited ${name} (${email}) to ${activeCompany.displayName}`);
                  loadMembers(token);
                  loadSetupStatus(token);
                }}
                onToggleMemberStatus={handleToggleMemberStatus}
                onRemoveMember={handleRemoveMember}
                auditEvents={auditEvents}
                healthData={healthData}
                healthLatency={healthLatency}
                onRefreshHealth={probeHealth}
                onRefreshAudit={() => loadAuditEvents(token)}
                theme={theme}
                setTheme={setTheme}
                themePreset={themePreset}
                setThemePreset={setThemePreset}
                customPrimary={customPrimary}
                setCustomPrimary={setCustomPrimary}
                radiusPreset={radiusPreset}
                setRadiusPreset={setRadiusPreset}
                fontPreset={fontPreset}
                setFontPreset={setFontPreset}
                fontSizePreset={fontSizePreset}
                setFontSizePreset={setFontSizePreset}
                saveButtonTheme={saveButtonTheme}
                setSaveButtonTheme={setSaveButtonTheme}
                saveButtonCustom={saveButtonCustom}
                setSaveButtonCustom={setSaveButtonCustom}
                cancelButtonTheme={cancelButtonTheme}
                setCancelButtonTheme={setCancelButtonTheme}
                cancelButtonCustom={cancelButtonCustom}
                setCancelButtonCustom={setCancelButtonCustom}
                freezeScreenPreset={freezeScreenPreset}
                setFreezeScreenPreset={setFreezeScreenPreset}
                freezeScreenCustom={freezeScreenCustom}
                setFreezeScreenCustom={setFreezeScreenCustom}
                freezeScreenOpacity={freezeScreenOpacity}
                setFreezeScreenOpacity={setFreezeScreenOpacity}
                freezeScreenBlur={freezeScreenBlur}
                setFreezeScreenBlur={setFreezeScreenBlur}
                sidebarStyle={sidebarStyle}
                setSidebarStyle={setSidebarStyle}
                sidebarActiveStyle={sidebarActiveStyle}
                setSidebarActiveStyle={handleSidebarActiveStyleChange}
                sidebarHoverStyle={sidebarHoverStyle}
                setSidebarHoverStyle={setSidebarHoverStyle}
                sidebarHoverColor={sidebarHoverColor}
                setSidebarHoverColor={setSidebarHoverColor}
                sidebarIconStyle={sidebarIconStyle}
                setSidebarIconStyle={setSidebarIconStyle}
                sidebarWidthPreset={sidebarWidthPreset}
                setSidebarWidthPreset={setSidebarWidthPreset}
                sidebarShowGroupLabels={sidebarShowGroupLabels}
                setSidebarShowGroupLabels={setSidebarShowGroupLabels}
                sidebarHeaderStyle={sidebarHeaderStyle}
                setSidebarHeaderStyle={(style) => {
                  setSidebarHeaderStyle(style);
                  localStorage.setItem('app-sidebar-header-style', style);
                }}
                contentWidthMode={contentWidthMode}
                setContentWidthMode={setContentWidthMode}
                customContentWidth={customContentWidth}
                setCustomContentWidth={setCustomContentWidth}
                setShowSidebarCustomizer={setShowSidebarCustomizer}
                onLogoUpdated={(newLogoUrl) => {
                  setCompanyProfile((prev: any) =>
                    prev ? { ...prev, logo_file_id: newLogoUrl } : { logo_file_id: newLogoUrl }
                  );
                  showToast(newLogoUrl ? "Company logo updated across all views." : "Company logo removed.");
                }}
                onAccountDeleted={(info) => {
                  localStorage.removeItem('auth_token');
                  localStorage.removeItem('active_company_id');
                  setToken(null);
                  setUser(null);
                  setActiveCompany(null);
                  setCompanies([]);
                  setPermissions([]);
                  setRoles([]);
                  setIsOwner(false);
                  if (typeof window !== 'undefined' && window.location.hash) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  }
                  setGoodbyeSecondsLeft(15);
                  setAccountDeletedGoodbye(info);
                }}
                showToast={showToast}
              />
            )}

            {/* TAB: TEAM & ACCESS CONTROL */}
            {currentTab === 'users' && (
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-foreground">Team &amp; Access Control</h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Manage memberships, assign roles, and administer permissions for {activeCompany?.displayName}.
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setShowInviteModal(true)}>
                    <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Invite Member
                  </Button>
                </div>

                {/* Members Table */}
                <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                        <th className="py-3 px-4 font-medium">User</th>
                        <th className="py-3 px-4 font-medium">Role</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Joined</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {members.map((m) => (
                        <tr key={m.id} className="hover:bg-muted/20 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar seed={m.email} name={m.displayName} size={30} shape="squircle" fallback="initials" />
                              <div>
                                <div className="font-semibold text-foreground">{m.displayName}</div>
                                <div className="text-[11px] text-muted-foreground">{m.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <RoleChip role={mapRoleToChip(m.role?.name)} size="sm" />
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${m.membershipStatus === 'ACTIVE'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                }`}
                            >
                              {m.membershipStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground text-[11px]">
                            {formatAppDate(m.joinedAt)}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs px-2"
                              onClick={() => handleToggleMemberStatus(m.id, m.membershipStatus)}
                              title={m.membershipStatus === 'ACTIVE' ? 'Suspend Member' : 'Activate Member'}
                            >
                              {m.membershipStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs px-2 text-destructive hover:bg-destructive/10"
                              onClick={() => handleRemoveMember(m.id)}
                              title="Remove Member Access"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Invite Member Modal */}
                {showInviteModal && (
                  <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
                    <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-float space-y-4">
                      <div className="flex items-center justify-between border-b border-border/50 pb-3">
                        <h3 className="font-semibold text-sm text-foreground">Invite Team Member</h3>
                        <button
                          type="button"
                          onClick={() => setShowInviteModal(false)}
                          className="text-muted-foreground hover:text-foreground text-xs"
                        >
                          ✕
                        </button>
                      </div>

                      <form onSubmit={handleInviteUser} className="space-y-3.5">
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Full Name</label>
                          <Input
                            required
                            placeholder="e.g. Ramesh Kumar"
                            value={inviteName}
                            onChange={(e) => {
                              setInviteName(e.target.value);
                              clearInviteError('name');
                            }}
                            className={inviteErrors.name ? 'border-destructive ring-1 ring-destructive/40' : ''}
                          />
                          <InlineError message={inviteErrors.name} />
                        </div>

                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Email Address</label>
                          <Input
                            type="email"
                            required
                            placeholder="team@company.com"
                            value={inviteEmail}
                            onChange={(e) => {
                              setInviteEmail(e.target.value);
                              clearInviteError('email');
                            }}
                            className={inviteErrors.email ? 'border-destructive ring-1 ring-destructive/40' : ''}
                          />
                          <InlineError message={inviteErrors.email} />
                        </div>

                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Role &amp; Permissions</label>
                          <select
                            value={inviteRoleId}
                            onChange={(e) => setInviteRoleId(e.target.value)}
                            className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                          >
                            {availableRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.role_name} &bull; {r.description}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="pt-2 flex justify-end gap-2">
                          <Button type="submit" size="sm" loading={inviteBusy} disabled={inviteBusy || !inviteEmail.trim()}>
                            Send Invitation
                          </Button>
                          <Button type="button" variant="outline" size="sm" onClick={() => setShowInviteModal(false)}>
                            Cancel
                          </Button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB: ROLES & RBAC */}
            {currentTab === 'rbac' && (
              <div className="max-w-5xl mx-auto space-y-6">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-foreground">Roles &amp; Access Control (RBAC)</h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Catalog of system role presets and company-specific role definitions.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {availableRoles.map((r) => (
                    <div key={r.id} className="rounded-xl border border-border bg-card p-4 space-y-2 shadow-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-foreground">{r.role_name}</span>
                        <RoleChip role={mapRoleToChip(r.role_name)} size="sm" />
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{r.description}</p>
                      <div className="pt-2 text-[10px] text-muted-foreground font-mono border-t border-border/40">
                        {r.is_system ? 'System Preset' : 'Custom Company Role'}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">Active User Permissions</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {permissions.map((p) => (
                      <div key={p} className="p-2 rounded-lg bg-background/60 border border-border/60 text-[11px] font-mono text-foreground flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{p}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: MODULE REGISTRY */}
            {currentTab === 'modules' && (
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-foreground">Module Registry</h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      System and custom modules registered in PostgreSQL for this platform.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => loadModules(token)}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
                  </Button>
                </div>

                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {modules.map((m) => (
                    <div key={m.id} className="rounded-xl border border-border bg-card p-4 space-y-2 shadow-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-foreground">{m.display_name}</span>
                        <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold px-2 py-0.5 rounded">
                          {m.status}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{m.description}</p>
                      <div className="pt-2 text-[10px] font-mono text-muted-foreground flex items-center justify-between border-t border-border/40">
                        <span>Key: {m.module_key}</span>
                        <span>{m.is_system ? 'System Module' : 'Custom Module'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: AUDIT TRAIL */}
            {currentTab === 'audit' && (
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-foreground">Security Audit Trail</h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Immutable event log persisted in PostgreSQL for {activeCompany?.displayName}.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => loadAuditEvents(token)}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh Log
                  </Button>
                </div>

                <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                        <th className="py-2.5 px-4 font-medium">Timestamp</th>
                        <th className="py-2.5 px-4 font-medium">Action</th>
                        <th className="py-2.5 px-4 font-medium">Actor</th>
                        <th className="py-2.5 px-4 font-medium">Target</th>
                        <th className="py-2.5 px-4 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {auditEvents.map((evt) => (
                        <tr key={evt.id} className="hover:bg-muted/20 transition-colors">
                          <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                            {formatAppTime(evt.occurred_at, { includeSeconds: true })}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-semibold text-primary font-mono text-[11px] bg-primary/10 px-1.5 py-0.5 rounded">
                              {evt.action}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-foreground font-medium">
                            {evt.actor_name || evt.actor_email || 'System'}
                          </td>
                          <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px]">
                            {evt.target_type}:{evt.target_id ? evt.target_id.slice(0, 8) : 'all'}
                          </td>
                          <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px] max-w-xs truncate" title={JSON.stringify(evt.details)}>
                            {JSON.stringify(evt.details)}
                          </td>
                        </tr>
                      ))}
                      {auditEvents.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-muted-foreground">
                            No audit events recorded yet for this company.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: SYSTEM & HEALTH */}
            {currentTab === 'health' && (
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-foreground">API &amp; System Health</h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Live probes and OpenAPI contract specification.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={probeHealth}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Probe Now
                  </Button>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-border bg-card p-4 space-y-1">
                    <span className="text-xs text-muted-foreground">Database Engine</span>
                    <div className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Database className="h-4 w-4 text-emerald-500" />
                      <span>PostgreSQL 16 (PGlite)</span>
                    </div>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">System of Record active</span>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4 space-y-1">
                    <span className="text-xs text-muted-foreground">Round-Trip Latency</span>
                    <div className="text-sm font-semibold text-foreground">
                      {healthLatency !== null ? `${healthLatency} ms` : 'Checking...'}
                    </div>
                    <span className="text-[11px] text-muted-foreground">Local API route</span>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4 space-y-1">
                    <span className="text-xs text-muted-foreground">API Specifications</span>
                    <div className="text-sm font-semibold text-primary flex items-center gap-1">
                      <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline">
                        <span>OpenAPI 3.0.3 JSON</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <span className="text-[11px] text-muted-foreground">Contract schema documented</span>
                  </div>
                </div>

                {healthData && (
                  <div className="rounded-xl border border-border bg-card p-5 space-y-2">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Health Response Payload</h3>
                    <pre className="rounded-lg bg-background p-3 text-xs font-mono text-muted-foreground overflow-x-auto border border-border/50">
                      {JSON.stringify(healthData, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {currentTab === 'products' && activeCompany && token && (
              <ProductsView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'products' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'products')}
                createTrigger={createActionTrigger}
                initialProductId={parseRouteFromLocation().tab === 'products' ? parseRouteFromLocation().detailId : undefined}
                isGstRegistered={gstProfile?.registration_type !== 'UNREGISTERED'}
              />
            )}

            {currentTab === 'customers' && activeCompany && token && (
              <CustomersView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'customers' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'customers')}
                createTrigger={createActionTrigger}
                initialCustomerId={parseRouteFromLocation().tab === 'customers' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {/* System Module: Invoices */}
            {currentTab === 'invoices' && activeCompany && token && (
              <InvoicesView
                token={token}
                companyId={activeCompany.id}
                companyName={activeCompany.displayName}
                baseCurrency={getCurrencySymbol(activeCompany.baseCurrency)}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'invoices' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'invoices')}
                initialPos={parseRouteFromLocation().tab === 'invoices' && (parseRouteFromLocation().subTab as string) === 'pos'}
                posBillingEnabled={posBillingEnabled}
                createTrigger={createActionTrigger}
                initialInvoiceId={parseRouteFromLocation().tab === 'invoices' ? parseRouteFromLocation().detailId : undefined}
                isGstRegistered={gstProfile?.registration_type !== 'UNREGISTERED'}
                onOpenTemplateBuilder={() => navigateToTab('settings', 'templates')}
                onOpenCompanySettings={() => navigateToTab('settings', 'profile')}
              />
            )}

            {/* Phase 7 Module: Quotations & Estimates */}
            {currentTab === 'quotations' && activeCompany && token && (
              <QuotationsView
                token={token}
                companyId={activeCompany.id}
                companyName={activeCompany.displayName}
                baseCurrency={getCurrencySymbol(activeCompany.baseCurrency)}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'quotations' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'quotations')}
                createTrigger={createActionTrigger}
                initialQuotationId={parseRouteFromLocation().tab === 'quotations' ? parseRouteFromLocation().detailId : undefined}
                isGstRegistered={gstProfile?.registration_type !== 'UNREGISTERED'}
                onNavigateToInvoice={() => navigateToTab('invoices')}
              />
            )}

            {/* System Module: Payments */}
            {currentTab === 'payments' && activeCompany && token && (
              <PaymentsView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'payments' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'payments')}
                createTrigger={createActionTrigger}
                initialPaymentId={parseRouteFromLocation().tab === 'payments' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {/* Phase 8: Expenses */}
            {currentTab === 'expenses' && activeCompany && token && (
              <ExpensesView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'expenses' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'expenses')}
                createTrigger={createActionTrigger}
                initialExpenseId={parseRouteFromLocation().tab === 'expenses' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {/* Phase 8: Inventory & Stock */}
            {currentTab === 'inventory' && activeCompany && token && (
              <InventoryView
                token={token}
                companyId={activeCompany.id}
                initialCreate={initialCreateTab === 'inventory' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'inventory')}
                createTrigger={createActionTrigger}
              />
            )}

            {/* System Module: Accounts */}
            {currentTab === 'accounts' && activeCompany && token && (
              <AccountsView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
                initialCreate={initialCreateTab === 'accounts' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'accounts')}
                createTrigger={createActionTrigger}
                initialAccountId={parseRouteFromLocation().tab === 'accounts' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {/* System Module: Orders */}
            {currentTab === 'orders' && activeCompany && token && (
              <OrdersView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'orders' || (parseRouteFromLocation().isCreate && parseRouteFromLocation().tab === 'orders')}
                createTrigger={createActionTrigger}
                initialOrderId={parseRouteFromLocation().tab === 'orders' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {currentTab === 'vendors' && activeCompany && token && (
              <VendorsView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
                initialVendorId={parseRouteFromLocation().tab === 'vendors' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {currentTab === 'tasks' && activeCompany && token && (
              <TasksView
                token={token}
                companyId={activeCompany.id}
                members={members}
                permissions={permissions}
                initialTaskId={parseRouteFromLocation().tab === 'tasks' ? parseRouteFromLocation().detailId : undefined}
              />
            )}

            {/* Phase 4: Custom Module Builder */}
            {currentTab === 'module-builder' && activeCompany && token && (
              <ModuleBuilderView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
                initialModuleId={parseRouteFromLocation().tab === 'module-builder' ? parseRouteFromLocation().detailId : undefined}
                initialCreate={parseRouteFromLocation().tab === 'module-builder' && !!parseRouteFromLocation().isCreate}
                initialEdit={parseRouteFromLocation().tab === 'module-builder' && !!parseRouteFromLocation().isEdit}
                moduleNavigationConfig={moduleNavigationConfig}
                onUpdateModuleNavigationConfig={handleUpdateModuleNavigationConfig}
                customModules={customModulesList}
                onPermanentDeleteCustomModule={handlePermanentDeleteCustomModule}
                onModulesChanged={() => loadCustomModules()}
              />
            )}

            {/* Phase 5: Custom Records & Shared Operations */}
            {currentTab === 'custom-records' && activeCompany && token && (
              <CustomRecordsView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
                initialModuleApi={parseRouteFromLocation().tab === 'custom-records' ? parseRouteFromLocation().customModule : undefined}
                initialRecordId={parseRouteFromLocation().tab === 'custom-records' ? parseRouteFromLocation().detailId : undefined}
                initialCreate={parseRouteFromLocation().tab === 'custom-records' && !!parseRouteFromLocation().isCreate}
                initialEdit={parseRouteFromLocation().tab === 'custom-records' && !!parseRouteFromLocation().isEdit}
                initialDelete={parseRouteFromLocation().tab === 'custom-records' && !!parseRouteFromLocation().isDelete}
              />
            )}

            {/* Phase 6: Document Templates & PDF Engine */}
            {currentTab === 'template-builder' && activeCompany && token && (
              <TemplateBuilderView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
                initialTemplateId={(parseRouteFromLocation().tab === 'template-builder' || (parseRouteFromLocation().tab === 'settings' && parseRouteFromLocation().subTab === 'templates')) ? parseRouteFromLocation().detailId : undefined}
                initialCreate={(parseRouteFromLocation().tab === 'template-builder' || (parseRouteFromLocation().tab === 'settings' && parseRouteFromLocation().subTab === 'templates')) && !!parseRouteFromLocation().isCreate}
                initialEdit={(parseRouteFromLocation().tab === 'template-builder' || (parseRouteFromLocation().tab === 'settings' && parseRouteFromLocation().subTab === 'templates')) && !!parseRouteFromLocation().isEdit}
              />
            )}

            {/* Phase 9: Workflow Automation Engine */}
            {currentTab === 'workflows' && activeCompany && token && (
              <div className="space-y-4">
                {(subscriptionSnapshot?.subscription?.planId || 'starter') !== 'enterprise' && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs">
                      <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        <strong className="text-foreground">Workflow Automation</strong> unlocks full automated triggers &amp; alerts on the <strong className="text-foreground">Enterprise</strong> plan (preview mode on {subscriptionSnapshot?.plan?.name || 'Free'}).
                      </span>
                    </div>
                    <Button
                      size="sm"
                      className="h-7 text-xs font-semibold btn-save"
                      onClick={() => {
                        setSubscriptionInitialSection('plans');
                        navigateToTab('subscription');
                      }}
                    >
                      Upgrade to Enterprise
                    </Button>
                  </div>
                )}
                <WorkflowsView
                  token={token}
                  companyId={activeCompany.id}
                  initialCreate={initialCreateTab === 'workflows'}
                  createTrigger={createActionTrigger}
                />
              </div>
            )}

            {/* Phase 9: Communications & Messaging Hub */}
            {currentTab === 'communications' && activeCompany && token && (
              <CommunicationsView
                token={token}
                companyId={activeCompany.id}
                initialCreate={initialCreateTab === 'communications'}
                createTrigger={createActionTrigger}
              />
            )}

            {/* Notifications & Record Reminders Hub */}
            {currentTab === 'notifications' && activeCompany && token && (
              <NotificationsRemindersView
                token={token}
                companyId={activeCompany.id}
                onNotificationsSynced={loadNotifications}
                showToast={showToast}
              />
            )}

            {/* Subscription Plans & Checkout */}
            {currentTab === 'subscription' && activeCompany && token && (
              <SubscriptionView
                token={token}
                companyId={activeCompany.id}
                userEmail={user?.email}
                initialSection={subscriptionInitialSection}
                initialSnapshot={subscriptionSnapshot}
                onBackToOverview={() => navigateToTab('overview')}
                onSubscriptionChanged={(nextSnap) => setSubscriptionSnapshot(nextSnap)}
                showToast={showToast}
              />
            )}

            {/* Admin Operations: Coupon Manager (inaiyakanakku@gmail.com only) */}
            {currentTab === 'admin-coupons' && activeCompany && token && (
              <CouponManagerView
                token={token}
                companyId={activeCompany.id}
                userEmail={user?.email}
                isCouponAdmin={isCouponAdmin}
                onBackToOverview={() => navigateToTab('overview')}
                showToast={showToast}
              />
            )}
            </React.Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Sidebar Live Customization Modal */}
      {showSidebarCustomizer && (
        <React.Suspense fallback={null}>
          <SidebarCustomizerModal
            open={showSidebarCustomizer}
            onClose={() => setShowSidebarCustomizer(false)}
            sidebarStyle={sidebarStyle}
            setSidebarStyle={setSidebarStyle}
            sidebarActiveStyle={sidebarActiveStyle}
            setSidebarActiveStyle={handleSidebarActiveStyleChange}
            sidebarHoverStyle={sidebarHoverStyle}
            setSidebarHoverStyle={setSidebarHoverStyle}
            sidebarHoverColor={sidebarHoverColor}
            setSidebarHoverColor={setSidebarHoverColor}
            sidebarIconStyle={sidebarIconStyle}
            setSidebarIconStyle={setSidebarIconStyle}
            sidebarWidthPreset={sidebarWidthPreset}
            setSidebarWidthPreset={setSidebarWidthPreset}
            sidebarShowGroupLabels={sidebarShowGroupLabels}
            setSidebarShowGroupLabels={setSidebarShowGroupLabels}
            sidebarHeaderStyle={sidebarHeaderStyle}
            setSidebarHeaderStyle={(style) => {
              setSidebarHeaderStyle(style);
              localStorage.setItem('app-sidebar-header-style', style);
            }}
          />
        </React.Suspense>
      )}

      <ConfirmDialog
        open={Boolean(orgToDelete)}
        onOpenChange={(open) => {
          if (!open) setOrgToDelete(null);
        }}
        title="Delete Organization"
        description="This permanently removes the organization and all associated invoices, customers, products, templates, and settings. This action cannot be undone."
        actionLabel="Delete Organization"
        confirmText="DELETE"
        destructive
        onConfirm={() => (orgToDelete ? handleDeleteCompany(orgToDelete) : undefined)}
      >
        {orgToDelete && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 p-3 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-900 dark:text-rose-200">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span className="truncate">{orgToDelete.displayName} ({orgToDelete.baseCurrency})</span>
            </div>
            <div className="font-mono text-[11px] text-rose-700 dark:text-rose-300 break-all pl-6">
              Org ID: {orgToDelete.id}
            </div>
            {orgToDelete.id === activeCompany?.id && (
              <div className="text-[11px] text-rose-700/90 dark:text-rose-300/90 pl-6">
                This is your currently active organization. You will be automatically switched to another organization after deletion.
              </div>
            )}
          </div>
        )}
      </ConfirmDialog>

      {/* Post-SSO / Google Sign-In Workspace Onboarding Modal (Freeze Layer) */}
      {ssoOnboardingOpen && activeCompany && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4"
          style={{
            backgroundColor: 'var(--freeze-overlay-bg, rgba(15, 23, 42, 0.55))',
            backdropFilter: 'var(--freeze-blur, blur(6px))',
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-foreground">Complete Your Business Profile</h3>
                  <p className="text-xs text-muted-foreground">
                    Tell us a few basic details to personalize your invoices and workspace.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={ssoOnboardingSaving}
                onClick={() => setSsoOnboardingOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm p-1 rounded-md hover:bg-muted cursor-pointer disabled:opacity-50"
                title="Skip for now"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {ssoOnboardingError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
                {ssoOnboardingError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmedName = ssoOnboardingCompanyName.trim();
                if (!trimmedName) {
                  setSsoOnboardingError('Please enter your company or business name.');
                  return;
                }
                setSsoOnboardingError(null);
                setSsoOnboardingSaving(true);
                try {
                  const compRes = await safeFetchJson(`/api/v1/companies/${activeCompany.id}`, {
                    method: 'PATCH',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      displayName: trimmedName,
                      legalName: trimmedName,
                      baseCurrency: ssoOnboardingCurrency,
                      countryCode: ssoOnboardingCountry,
                    }),
                  });
                  if (!compRes.ok) {
                    throw new Error(compRes.error || 'Failed to save company details.');
                  }

                  const profRes = await safeFetchJson(`/api/v1/companies/${activeCompany.id}/profile`, {
                    method: 'PUT',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      contact_email: ssoOnboardingEmail.trim() || undefined,
                      contact_phone: ssoOnboardingPhone.trim() || undefined,
                      city: ssoOnboardingCity.trim() || undefined,
                      state_region: ssoOnboardingState.trim() || undefined,
                    }),
                  });
                  if (!profRes.ok) {
                    throw new Error(profRes.error || 'Failed to save business contact profile.');
                  }

                  const updatedCompany: Company = {
                    ...activeCompany,
                    displayName: trimmedName,
                    legalName: trimmedName,
                    baseCurrency: ssoOnboardingCurrency,
                    countryCode: ssoOnboardingCountry,
                  };
                  setActiveCompany(updatedCompany);
                  setCompanies((prev) =>
                    prev.map((c) => (c.id === updatedCompany.id ? { ...c, ...updatedCompany } : c))
                  );
                  setCompanyProfile((prev: any) => ({
                    ...(prev || {}),
                    contact_email: ssoOnboardingEmail.trim() || prev?.contact_email,
                    contact_phone: ssoOnboardingPhone.trim() || prev?.contact_phone,
                    city: ssoOnboardingCity.trim() || prev?.city,
                    state_region: ssoOnboardingState.trim() || prev?.state_region,
                  }));
                  loadSetupStatus(token);
                  setSsoOnboardingOpen(false);
                  showToast('Workspace details saved!');
                } catch (err: any) {
                  setSsoOnboardingError(err?.message || 'Could not save workspace details.');
                } finally {
                  setSsoOnboardingSaving(false);
                }
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">
                  Company / Business Name <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={ssoOnboardingCompanyName}
                  onChange={(e) => setSsoOnboardingCompanyName(e.target.value)}
                  placeholder="e.g. Sri Murugan Enterprises"
                  className="h-9 text-xs"
                  autoFocus
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Base Currency</label>
                  <select
                    value={ssoOnboardingCurrency}
                    onChange={(e) => setSsoOnboardingCurrency(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-lg border border-border bg-background text-foreground"
                  >
                    <option value="INR">INR (₹) - Indian Rupee</option>
                    <option value="USD">USD ($) - US Dollar</option>
                    <option value="EUR">EUR (€) - Euro</option>
                    <option value="GBP">GBP (£) - British Pound</option>
                    <option value="AED">AED - UAE Dirham</option>
                    <option value="SGD">SGD - Singapore Dollar</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Country</label>
                  <select
                    value={ssoOnboardingCountry}
                    onChange={(e) => setSsoOnboardingCountry(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-lg border border-border bg-background text-foreground"
                  >
                    <option value="IN">India (IN)</option>
                    <option value="US">United States (US)</option>
                    <option value="GB">United Kingdom (GB)</option>
                    <option value="AE">United Arab Emirates (AE)</option>
                    <option value="SG">Singapore (SG)</option>
                    <option value="AU">Australia (AU)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Business Email</label>
                  <Input
                    type="email"
                    value={ssoOnboardingEmail}
                    onChange={(e) => setSsoOnboardingEmail(e.target.value)}
                    placeholder="billing@company.com"
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Phone Number</label>
                  <Input
                    value={ssoOnboardingPhone}
                    onChange={(e) => setSsoOnboardingPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">City</label>
                  <Input
                    value={ssoOnboardingCity}
                    onChange={(e) => setSsoOnboardingCity(e.target.value)}
                    placeholder="e.g. Chennai"
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">State / Region</label>
                  <Input
                    value={ssoOnboardingState}
                    onChange={(e) => setSsoOnboardingState(e.target.value)}
                    placeholder="e.g. Tamil Nadu"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={ssoOnboardingSaving}
                  onClick={() => setSsoOnboardingOpen(false)}
                  className="h-8 text-xs"
                >
                  Skip for now
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={ssoOnboardingSaving}
                  className="btn-save h-8 text-xs font-semibold"
                >
                  {ssoOnboardingSaving ? 'Saving...' : 'Save & Continue'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Toast Notification Stack in Top Middle of Page (Auto-dismiss in 3-5 seconds) */}
      <GlobalToastHost />

      {token && activeCompany?.id && (
        <>
          {quickReminderOpen && (
            <React.Suspense fallback={null}>
              <QuickReminderDrawer
                open={quickReminderOpen}
                onOpenChange={setQuickReminderOpen}
                token={token}
                companyId={activeCompany.id}
                initialContext={quickReminderContext}
                onCreated={(count) => {
                  void loadNotifications();
                  showToast(count > 1 ? `Created ${count} reminders.` : 'Reminder saved.');
                }}
              />
            </React.Suspense>
          )}
          <LazyEmailComposerHost token={token} companyId={activeCompany.id} />
        </>
      )}

      {userManualOpen && (
        <React.Suspense fallback={null}>
          <UserManualModal open={userManualOpen} onClose={() => setUserManualOpen(false)} />
        </React.Suspense>
      )}
    </div>
  );
}
