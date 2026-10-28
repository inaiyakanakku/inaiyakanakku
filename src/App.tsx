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
  Palette,
  Sparkles,
  RotateCcw,
  Type,
  Sliders,
  Search,
  Bell,
  HelpCircle,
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
  SlidersHorizontal,
  Columns,
  Eye,
  Phone,
  Mail,
  Zap,
  Star,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  Sidebar,
  SidebarGroup,
  SidebarItem,
  type SidebarActiveStyle,
  type SidebarHoverStyle,
  type SidebarIconStyle,
  type SidebarHeaderStyle,
  SIDEBAR_ACTIVE_STYLE_OPTIONS,
  SIDEBAR_HOVER_STYLE_OPTIONS,
} from '@/components/ui/sidebar';
import { SidebarCustomizerModal } from '@/components/common/SidebarCustomizerModal';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { AuthCard, LoginForm } from '@/components/ui/auth';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RoleChip, type Role } from '@/components/ui/role-chip';
import { Badge } from '@/components/ui/badge';
import { InlineError } from '@/components/ui/inline-error';
import { validateGSTIN } from '@/lib/gst';
import { CustomersView } from '@/components/views/CustomersView';
import { VendorsView } from '@/components/views/VendorsView';
import { ProductsView } from '@/components/views/ProductsView';
import { TasksView } from '@/components/views/TasksView';
import { ModuleBuilderView } from '@/components/views/ModuleBuilderView';
import { CustomRecordsView } from '@/components/views/CustomRecordsView';
import { TemplateBuilderView } from '@/components/views/TemplateBuilderView';
import { OverviewDashboardView } from '@/components/views/OverviewDashboardView';
import { InvoicesView } from '@/components/views/InvoicesView';
import { PaymentsView } from '@/components/views/PaymentsView';
import { AccountsView } from '@/components/views/AccountsView';
import { OrdersView } from '@/components/views/OrdersView';
import { QuotationsView } from '@/components/views/QuotationsView';
import { ExpensesView } from '@/components/views/ExpensesView';
import { InventoryView } from '@/components/views/InventoryView';
import { WorkflowsView } from '@/components/views/WorkflowsView';
import { CommunicationsView } from '@/components/views/CommunicationsView';
import { ReportsView } from '@/components/views/ReportsView';
import { LayoutCustomizationView } from '@/components/views/LayoutCustomizationView';
import { LandingAndAuthView } from '@/components/views/LandingAndAuthView';
import { SalesPersonsSettingsView } from '@/components/views/SalesPersonsSettingsView';
import { CompanyLogoSettingsView } from '@/components/views/CompanyLogoSettingsView';
import { applyButtonThemes, SAVE_BUTTON_PRESETS, CANCEL_BUTTON_PRESETS } from '@/lib/theme';
import { notifySuccess, notifyError, sanitizeErrorMessage, type NotificationPayload } from '@/lib/notify';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

interface User {
  id: string;
  email: string;
  displayName: string;
  status: string;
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
  | 'communications';

export type SettingsSubTab =
  | 'profile'
  | 'logo'
  | 'gst'
  | 'sequences'
  | 'sales_persons'
  | 'appearance'
  | 'layouts'
  | 'modules'
  | 'module-builder'
  | 'template-builder'
  | 'users'
  | 'rbac'
  | 'audit'
  | 'health';

export const ROUTE_TO_TAB: Record<string, { tab: AppTab; subTab?: SettingsSubTab }> = {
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
  'custom-modules': { tab: 'module-builder' },
  'module-builder': { tab: 'module-builder' },
  'custom-records': { tab: 'custom-records' },
  'template-builder': { tab: 'template-builder' },
  templates: { tab: 'template-builder' },
  settings: { tab: 'settings', subTab: 'profile' },
  'settings/profile': { tab: 'settings', subTab: 'profile' },
  'settings/logo': { tab: 'settings', subTab: 'logo' },
  logo: { tab: 'settings', subTab: 'logo' },
  'company-logo': { tab: 'settings', subTab: 'logo' },
  'settings/gst': { tab: 'settings', subTab: 'gst' },
  'settings/sequences': { tab: 'settings', subTab: 'sequences' },
  'settings/appearance': { tab: 'settings', subTab: 'appearance' },
  'settings/layouts': { tab: 'settings', subTab: 'layouts' },
  layouts: { tab: 'settings', subTab: 'layouts' },
  'page-layouts': { tab: 'settings', subTab: 'layouts' },
  'form-customization': { tab: 'settings', subTab: 'layouts' },
  'settings/modules': { tab: 'settings', subTab: 'modules' },
  'settings/module-builder': { tab: 'settings', subTab: 'module-builder' },
  'settings/template-builder': { tab: 'settings', subTab: 'template-builder' },
  'settings/users': { tab: 'settings', subTab: 'users' },
  'settings/rbac': { tab: 'settings', subTab: 'rbac' },
  'settings/audit': { tab: 'settings', subTab: 'audit' },
  'settings/health': { tab: 'settings', subTab: 'health' },
  users: { tab: 'settings', subTab: 'users' },
  'users-roles': { tab: 'settings', subTab: 'users' },
  rbac: { tab: 'settings', subTab: 'rbac' },
  modules: { tab: 'settings', subTab: 'modules' },
  audit: { tab: 'settings', subTab: 'audit' },
  health: { tab: 'settings', subTab: 'health' },
  tasks: { tab: 'tasks' },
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
  'module-builder': '#/custom-modules',
  'custom-records': '#/custom-records',
  'template-builder': '#/templates',
  settings: '#/settings',
  users: '#/users',
  rbac: '#/rbac',
  modules: '#/modules',
  audit: '#/audit',
  health: '#/health',
  tasks: '#/tasks',
};

export function buildPermalink(tab: AppTab, subTab?: SettingsSubTab): string {
  if (tab === 'settings' && subTab && subTab !== 'profile') {
    return `#/settings/${subTab}`;
  }
  return TAB_TO_ROUTE[tab] || `#!/${tab}`;
}

export function parseRouteFromLocation(): { tab: AppTab; subTab: SettingsSubTab } {
  if (typeof window === 'undefined') {
    return { tab: 'overview', subTab: 'profile' };
  }

  // 1. Try URL hash (e.g. "#/customers", "#/settings/appearance", "#/templates")
  const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
  const normalizedHash = rawHash.replace(/^\//, '').toLowerCase();
  if (normalizedHash && ROUTE_TO_TAB[normalizedHash]) {
    const match = ROUTE_TO_TAB[normalizedHash];
    return { tab: match.tab, subTab: match.subTab || 'profile' };
  }

  // 2. Try URL pathname if non-root (e.g. "/customers" or "/settings/appearance")
  const normalizedPath = window.location.pathname.replace(/^\//, '').toLowerCase().trim();
  if (normalizedPath && ROUTE_TO_TAB[normalizedPath]) {
    const match = ROUTE_TO_TAB[normalizedPath];
    return { tab: match.tab, subTab: match.subTab || 'profile' };
  }

  // 3. Try localStorage (remember last visited tab upon reload)
  try {
    const savedTab = localStorage.getItem('billing_active_tab') as AppTab | null;
    const savedSubTab = (localStorage.getItem('billing_settings_subtab') as SettingsSubTab) || 'profile';
    if (savedTab && TAB_TO_ROUTE[savedTab]) {
      return { tab: savedTab, subTab: savedSubTab };
    }
  } catch {
    // Ignore storage error
  }

  // 4. Fallback default
  return { tab: 'overview', subTab: 'profile' };
}

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('auth_token'));
  const [user, setUser] = useState<User | null>(null);
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [isOwner, setIsOwner] = useState(false);

  // App UI state - restored from permalink URL hash or localStorage upon reload
  const [currentTab, setCurrentTab] = useState<AppTab>(() => parseRouteFromLocation().tab);
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(() => parseRouteFromLocation().subTab);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [initialCreateTab, setInitialCreateTab] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [inAppNotifications, setInAppNotifications] = useState<any[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [setupBannerDismissed, setSetupBannerDismissed] = useState(false);
  const [showSetupDetails, setShowSetupDetails] = useState(false);
  // Theme and Appearance states (Default to light mode, persisted in localStorage)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('app-theme-mode');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [themePreset, setThemePreset] = useState<string>(() => {
    return localStorage.getItem('app-theme-preset') || 'indigo';
  });
  const [customPrimary, setCustomPrimary] = useState<string>(() => {
    return localStorage.getItem('app-custom-primary') || '#4f46e5';
  });
  const [radiusPreset, setRadiusPreset] = useState<string>(() => {
    return localStorage.getItem('app-theme-radius') || 'lg';
  });
  const [fontPreset, setFontPreset] = useState<string>(() => {
    return localStorage.getItem('app-theme-font') || 'inter';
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
  const [sidebarStyle, setSidebarStyle] = useState<string>(() => {
    const raw = localStorage.getItem('app-sidebar-style') || 'lyte-canvas';
    if (raw === 'brand') return 'lyte-brand';
    if (raw === 'tint') return 'lyte-tint';
    if (raw === 'canvas') return 'lyte-canvas';
    return raw;
  });
  const [sidebarActiveStyle, setSidebarActiveStyle] = useState<SidebarActiveStyle>(() => {
    return (localStorage.getItem('app-sidebar-active-style') as SidebarActiveStyle) || 'soft-pill';
  });
  const [sidebarIconStyle, setSidebarIconStyle] = useState<SidebarIconStyle>(() => {
    return (localStorage.getItem('app-sidebar-icon-style') as SidebarIconStyle) || 'themed';
  });
  const [sidebarWidthPreset, setSidebarWidthPreset] = useState<'compact' | 'balanced' | 'spacious'>(() => {
    return (localStorage.getItem('app-sidebar-width') as any) || 'balanced';
  });
  const [sidebarShowGroupLabels, setSidebarShowGroupLabels] = useState<boolean>(() => {
    return localStorage.getItem('app-sidebar-group-labels') !== 'false';
  });
  const [sidebarHeaderStyle, setSidebarHeaderStyle] = useState<SidebarHeaderStyle>(() => {
    return (localStorage.getItem('app-sidebar-header-style') as SidebarHeaderStyle) || 'line';
  });
  const [sidebarHoverStyle, setSidebarHoverStyle] = useState<SidebarHoverStyle>(() => {
    return (localStorage.getItem('app-sidebar-hover-style') as SidebarHoverStyle) || 'theme';
  });
  const [sidebarHoverColor, setSidebarHoverColor] = useState<string>(() => {
    return localStorage.getItem('app-sidebar-hover-color') || '#4f46e5';
  });
  const [showSidebarCustomizer, setShowSidebarCustomizer] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState<boolean>(!!localStorage.getItem('auth_token'));
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toasts, setToasts] = useState<NotificationPayload[]>([]);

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
  const [defaultCustomerMode, setDefaultCustomerMode] = useState<'EMPTY' | 'COUNTER_LOGIN'>('EMPTY');
  const [initialCustomerMode, setInitialCustomerMode] = useState<'EMPTY' | 'COUNTER_LOGIN'>('EMPTY');
  const [savingCustomerSetting, setSavingCustomerSetting] = useState(false);
  const [customerSettingSavedNotice, setCustomerSettingSavedNotice] = useState(false);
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
  const [loginEmail, setLoginEmail] = useState('admin@akmillets.com');
  const [loginPassword, setLoginPassword] = useState('Password123!');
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
    if (themePreset !== 'custom') {
      document.documentElement.setAttribute('data-theme', themePreset);
      document.documentElement.style.removeProperty('--primary');
      document.documentElement.style.removeProperty('--primary-foreground');
      document.documentElement.style.removeProperty('--ring');
    } else {
      document.documentElement.removeAttribute('data-theme');
      document.documentElement.style.setProperty('--primary', customPrimary);
      document.documentElement.style.setProperty('--ring', customPrimary);
      // Auto-contrast foreground calculation
      const hex = customPrimary.replace('#', '');
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const b = parseInt(hex.substring(4, 6), 16) || 0;
      const yiq = (r * 299 + g * 587 + b * 114) / 1000;
      document.documentElement.style.setProperty(
        '--primary-foreground',
        yiq >= 150 ? '#0f172a' : '#ffffff'
      );
    }
    localStorage.setItem('app-theme-preset', themePreset);
    localStorage.setItem('app-custom-primary', customPrimary);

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

    // 5. Typography Font
    document.documentElement.setAttribute('data-font', fontPreset);
    localStorage.setItem('app-theme-font', fontPreset);

    // 6. Save & Cancel Action Button Cohesion
    applyButtonThemes({
      saveTheme: saveButtonTheme,
      saveCustomHex: saveButtonCustom,
      cancelTheme: cancelButtonTheme,
      cancelCustomHex: cancelButtonCustom,
    });
    localStorage.setItem('app-save-btn-theme', saveButtonTheme);
    localStorage.setItem('app-save-btn-custom', saveButtonCustom);
    localStorage.setItem('app-cancel-btn-theme', cancelButtonTheme);
    localStorage.setItem('app-cancel-btn-custom', cancelButtonCustom);
  }, [theme, themePreset, customPrimary, radiusPreset, fontPreset, saveButtonTheme, saveButtonCustom, cancelButtonTheme, cancelButtonCustom, sidebarStyle, sidebarActiveStyle, sidebarIconStyle, sidebarWidthPreset, sidebarShowGroupLabels, sidebarHeaderStyle]);
  // SPA Browser History & Navigation
  const navigateToTab = useCallback(
    (tab: AppTab, subTab?: SettingsSubTab, options?: { replace?: boolean }) => {
      setCurrentTab(tab);
      const targetSub = subTab || (tab === 'settings' ? settingsSubTab : 'profile');
      if (subTab) {
        setSettingsSubTab(subTab);
      }
      const permalink = buildPermalink(tab, targetSub);
      try {
        localStorage.setItem('billing_active_tab', tab);
        localStorage.setItem('billing_settings_subtab', targetSub);
      } catch {
        // ignore storage errors
      }
      if (typeof window !== 'undefined' && window.location.hash !== permalink) {
        if (options?.replace) {
          window.history.replaceState({ tab, subTab: targetSub }, '', permalink);
        } else {
          window.history.pushState({ tab, subTab: targetSub }, '', permalink);
        }
      }
    },
    [settingsSubTab]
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

    if (token) {
      const initial = parseRouteFromLocation();
      const expectedPermalink = buildPermalink(initial.tab, initial.tab === 'settings' ? initial.subTab : undefined);
      if (window.location.hash !== expectedPermalink) {
        window.history.replaceState({ tab: initial.tab, subTab: initial.subTab }, '', expectedPermalink);
      }
    }

    const handleLocationChange = () => {
      // Don't hijack section anchor hashes (#features, #gst-invoicing, #pricing, #contact) when logged out
      if (!token) return;

      const route = parseRouteFromLocation();
      setCurrentTab(route.tab);
      if (route.subTab) {
        setSettingsSubTab(route.subTab);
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

  // Initial load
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
      loadSequences(token);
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
    // Refresh notifications count & recent items
    loadNotifications(token);
  }, [currentTab, token, user?.id, activeCompany?.id]);

  const loadNotifications = async (currentToken?: string) => {
    const activeToken = currentToken || token;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/v1/notifications', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setInAppNotifications(json.data?.notifications || []);
        setUnreadNotificationsCount(json.data?.unreadCount || 0);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    }
  };

  const markNotificationRead = async (id: string) => {
    if (!token) return;
    try {
      await fetch(`/api/v1/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      setInAppNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!token) return;
    try {
      await fetch('/api/v1/notifications/mark-all-read', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      setInAppNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadNotificationsCount(0);
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  };

  // Listen for global notification events from views and components
  useEffect(() => {
    const handleNotify = (e: Event) => {
      const customEvent = e as CustomEvent<NotificationPayload>;
      if (customEvent.detail) {
        const payload = customEvent.detail;
        const id = payload.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const toastItem = { ...payload, id };
        setToasts((prev) => [...prev, toastItem]);
        const duration = payload.duration ?? (payload.type === 'error' ? 5000 : 3500);
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
    };
    window.addEventListener('billing:notify', handleNotify);
    return () => window.removeEventListener('billing:notify', handleNotify);
  }, []);

  const showToast = (msg: string, isError = false) => {
    if (isError) {
      const sanitized = sanitizeErrorMessage(msg);
      setErrorMessage(sanitized.description ? `${sanitized.message} (${sanitized.description})` : sanitized.message);
      notifyError(msg);
      setTimeout(() => setErrorMessage(null), 4500);
    } else {
      setStatusMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setStatusMessage(null), 3500);
    }
  };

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

  const handleLogin = async ({ email, password }: { email: string; password: string }) => {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error?.message || 'Login failed');
    }

    localStorage.setItem('auth_token', json.data.token);
    setToken(json.data.token);
    setUser(json.data.user);
    setActiveCompany(json.data.activeCompany);
    setCompanies(json.data.companies || []);
    setInitializing(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegBusy(true);

    try {
      const res = await fetch('/api/v1/auth/register', {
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

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Registration failed');
      }

      localStorage.setItem('auth_token', json.data.token);
      setToken(json.data.token);
      setUser(json.data.user);
      setActiveCompany(json.data.activeCompany);
      setCompanies(json.data.companies || []);
      setAuthMode('login');
      setInitializing(false);
    } catch (err: any) {
      setRegError(err.message || 'Registration error');
    } finally {
      setRegBusy(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (e) {
        // Continue logout anyway
      }
    }
    localStorage.removeItem('auth_token');
    setToken(null);
    setUser(null);
    setActiveCompany(null);
    setCompanies([]);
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
      }
    } catch (err) {
      console.error('Failed to switch company:', err);
    }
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

  const loadCompanyProfile = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/profile`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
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

      // Load company settings (e.g. default_customer_mode)
      const settingsRes = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (settingsRes.ok) {
        const sJson = await settingsRes.json();
        if (sJson.data?.default_customer_mode) {
          setDefaultCustomerMode(sJson.data.default_customer_mode);
          setInitialCustomerMode(sJson.data.default_customer_mode);
        }
      }
    } catch (e) {
      console.error('Failed to load company profile or settings:', e);
    }
  };

  const handleSaveCustomerSetting = async () => {
    if (!activeCompany) return;
    setSavingCustomerSetting(true);
    setCustomerSettingSavedNotice(false);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ default_customer_mode: defaultCustomerMode }),
      });
      if (res.ok) {
        setCustomerSettingSavedNotice(true);
        setInitialCustomerMode(defaultCustomerMode);
        notifySuccess('Default customer settings saved successfully!');
        setTimeout(() => setCustomerSettingSavedNotice(false), 4000);
      } else {
        const errJson = await res.json().catch(() => ({}));
        notifyError(errJson.error?.message || 'Failed to save default customer setting.');
      }
    } catch (e: any) {
      console.error('Failed to save default customer setting:', e);
      notifyError(e.message || 'Failed to save default customer setting.');
    } finally {
      setSavingCustomerSetting(false);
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

  const loadSequences = async (authToken = token) => {
    if (!authToken || !activeCompany) return;
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/sequences`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setSequences(json.data || []);
        if (json.data && json.data.length > 0) {
          const invSeq = json.data.find((s: any) => s.document_type === 'INVOICE') || json.data[0];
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
      loadSequences(token);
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
    if (!confirm('Are you sure you want to remove this member? Their active sessions will be revoked.')) return;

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

  // Render Loading Splash
  if (initializing) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4">
          <img
            src={theme === 'dark' ? '/kanakku-logo-dark.png' : '/kanakku-logo-full.png'}
            alt="Kanakku Pro"
            className="h-14 w-auto object-contain drop-shadow-sm select-none"
            draggable={false}
          />
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span className="text-xs text-muted-foreground font-medium">Connecting to workspace...</span>
        </div>
      </div>
    );
  }

  // Render Authentication Screen & Full Marketing Landing Experience
  if (!token || !user) {
    return (
      <LandingAndAuthView
        theme={theme}
        setTheme={setTheme}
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
      />
    );
  }

  const isDarkSidebar = theme === 'dark' || sidebarStyle === 'contrast';

  // Render Authenticated Shell
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      {/* Persistent Left Navigation Panel (Billing + CRM) */}
      <Sidebar
        width={sidebarWidthPreset === 'compact' ? 220 : sidebarWidthPreset === 'spacious' ? 280 : 250}
        railWidth={64}
        collapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed}
        label="Platform"
        activeStyle={sidebarActiveStyle}
        hoverStyle={sidebarHoverStyle}
        iconStyle={sidebarIconStyle}
        showGroupLabels={sidebarShowGroupLabels}
        headerStyle={sidebarHeaderStyle}
        className={cn(
          "bg-[var(--sidebar-bg)] border-r border-[var(--sidebar-border)] text-foreground select-none transition-[width] duration-200 ease-out",
          sidebarStyle === 'lyte-glass' && "backdrop-blur-md"
        )}
        header={
          <div className="flex items-center min-w-0 py-2.5 px-3">
            {sidebarCollapsed ? (
              /* Collapsed: brand app icon */
              <img
                src={isDarkSidebar ? '/kanakku-icon-dark.png' : '/kanakku-icon-light.png'}
                alt="Kanakku Pro"
                className="h-10 w-10 shrink-0 object-contain drop-shadow-xs mx-auto transition-transform hover:scale-105 select-none"
                draggable={false}
              />
            ) : (
              /* Expanded: prominent, clear, theme-matched brand logo */
              <img
                src={isDarkSidebar ? '/kanakku-logo-dark.png' : '/kanakku-logo-full.png'}
                alt="Kanakku Pro — Billing & Inventory"
                className="h-11 w-auto max-w-[215px] object-contain object-left drop-shadow-xs transition-all select-none"
                draggable={false}
              />
            )}
          </div>
        }
        footer={
          <div className="pt-2 border-t border-[var(--sidebar-border)]/60">
            <ul className="list-none m-0 p-0 border-0">
              <SidebarItem
                icon={<Settings className="h-4 w-4 text-slate-600 dark:text-slate-400" />}
                active={currentTab === 'settings' || currentTab === 'users' || currentTab === 'rbac' || currentTab === 'audit' || currentTab === 'health' || currentTab === 'modules' || currentTab === 'module-builder' || currentTab === 'template-builder'}
                href={buildPermalink('settings', settingsSubTab)}
                onClick={(e?: React.MouseEvent) => {
                  e?.preventDefault();
                  navigateToTab('settings');
                }}
              >
                Settings
              </SidebarItem>
            </ul>
          </div>
        }
      >
        {/* Group 1: Workspace */}
        <SidebarGroup label="WORKSPACE">
          <SidebarItem
            icon={<LayoutDashboard className="h-4 w-4 text-primary" />}
            active={currentTab === 'overview'}
            href={buildPermalink('overview')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('overview');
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
            }}
          >
            Reports
          </SidebarItem>
        </SidebarGroup>

        {/* Group 2: System Modules (Customers, Products, Invoice, Payment, Accounts, Orders) */}
        <SidebarGroup label="SYSTEM MODULES">
          <SidebarItem
            icon={<Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            active={currentTab === 'customers'}
            href={buildPermalink('customers')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('customers');
            }}
          >
            Customers
          </SidebarItem>

          <SidebarItem
            icon={<Package className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
            active={currentTab === 'products'}
            href={buildPermalink('products')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('products');
            }}
          >
            Products
          </SidebarItem>

          <SidebarItem
            icon={<Receipt className="h-4 w-4 text-primary" />}
            active={currentTab === 'invoices'}
            href={buildPermalink('invoices')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('invoices');
            }}
          >
            Invoices
          </SidebarItem>

          <SidebarItem
            icon={<FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
            active={currentTab === 'quotations'}
            href={buildPermalink('quotations')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('quotations');
            }}
          >
            Quotations
          </SidebarItem>

          <SidebarItem
            icon={<FileText className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
            active={currentTab === 'template-builder'}
            href={buildPermalink('template-builder')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('template-builder');
            }}
          >
            Templates
          </SidebarItem>

          <SidebarItem
            icon={<CreditCard className="h-4 w-4 text-violet-600 dark:text-violet-400" />}
            active={currentTab === 'payments'}
            href={buildPermalink('payments')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('payments');
            }}
          >
            Payments
          </SidebarItem>

          <SidebarItem
            icon={<Receipt className="h-4 w-4 text-rose-600 dark:text-rose-400" />}
            active={currentTab === 'expenses'}
            href={buildPermalink('expenses')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('expenses');
            }}
          >
            Expenses
          </SidebarItem>

          <SidebarItem
            icon={<Boxes className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
            active={currentTab === 'inventory'}
            href={buildPermalink('inventory')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('inventory');
            }}
          >
            Inventory
          </SidebarItem>

          <SidebarItem
            icon={<Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
            active={currentTab === 'accounts'}
            href={buildPermalink('accounts')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('accounts');
            }}
          >
            Accounts
          </SidebarItem>

          <SidebarItem
            icon={<ShoppingBag className="h-4 w-4 text-pink-600 dark:text-pink-400" />}
            active={currentTab === 'orders'}
            href={buildPermalink('orders')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('orders');
            }}
          >
            Orders
          </SidebarItem>
        </SidebarGroup>

        {/* Group: Automation & Messaging */}
        <SidebarGroup label="AUTOMATION & MESSAGING">
          <SidebarItem
            icon={<Workflow className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
            active={currentTab === 'workflows'}
            href={buildPermalink('workflows')}
            onClick={(e?: React.MouseEvent) => {
              e?.preventDefault();
              navigateToTab('workflows');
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
            }}
          >
            Communications
          </SidebarItem>
        </SidebarGroup>
      </Sidebar>

      {/* Main Workspace Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Navigation & Global Action Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 md:px-6 z-20">
          {/* Left: Global Search Input with Popover Dropdown (no freeze layer) */}
          <div className="relative flex-1 max-w-md z-30">
            <div className="relative flex items-center">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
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
                placeholder="Search invoices, customers, products, settings... (Ctrl + K)"
                className="w-full h-8.5 pl-9 pr-8 bg-slate-50 hover:bg-slate-100/80 focus:bg-white dark:bg-muted/60 dark:hover:bg-muted dark:focus:bg-card border border-slate-200/90 dark:border-border rounded-lg text-xs text-slate-800 dark:text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-2xs"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : (
                <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono font-semibold bg-white dark:bg-background border border-slate-200 dark:border-border rounded text-slate-400">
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
                <div className="absolute left-0 top-full mt-1.5 w-full min-w-[360px] max-w-lg bg-white dark:bg-card border border-slate-200 dark:border-border rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                  <div className="max-h-84 overflow-y-auto p-1.5 space-y-1 text-xs">
                    <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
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
                      { label: 'INV-2025-0048 • Acme Corp (₹52,400)', sub: 'Recent Invoice • Paid', tab: 'invoices' },
                      { label: 'Customers Directory', sub: 'Retail & wholesale client accounts', tab: 'customers' },
                      { label: 'Products & Pricing Catalog', sub: 'Inventory, SKU, and price profiles', tab: 'products' },
                      { label: 'Payment Collections & Receipts', sub: 'Bank deposits and UPI settlements', tab: 'payments' },
                      { label: 'Sales Orders Queue', sub: 'Fulfillment & pending orders', tab: 'orders' },
                      { label: 'Chart of Accounts', sub: 'Financial balances and ledgers', tab: 'accounts' },
                      { label: 'Template Builder & PDF Studio', sub: 'Document designer and templates', tab: 'template-builder' },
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
                            navigateToTab(item.tab as any);
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className="p-2.5 rounded-lg hover:bg-blue-50 dark:hover:bg-primary/10 cursor-pointer flex items-center justify-between text-slate-800 dark:text-foreground transition-colors"
                        >
                          <div>
                            <div className="font-semibold">{item.label}</div>
                            <div className="text-[11px] text-slate-400 dark:text-muted-foreground">{item.sub}</div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Company selector, + Create action, Notifications, User */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Company / Workspace Switcher */}
            <div className="hidden lg:flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-foreground bg-slate-50 dark:bg-muted border border-slate-200 dark:border-border rounded-lg px-2.5 py-1.5 shadow-2xs relative">
              <Building2 className="h-3.5 w-3.5 text-blue-600" />
              <span className="truncate max-w-[130px]">{activeCompany?.displayName || 'Acme Technologies'}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
              {companies.length > 1 && (
                <select
                  value={activeCompany?.id}
                  onChange={(e) => handleSwitchCompany(e.target.value)}
                  className="opacity-0 absolute inset-0 cursor-pointer w-full h-full"
                  title="Switch Company Context"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName} ({c.baseCurrency})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Prominent + Create Button with Dropdown (themed & customizable button) */}
            <div className="relative">
              <Button
                size="sm"
                onClick={() => setCreateMenuOpen(!createMenuOpen)}
                className="h-8.5 px-3 rounded-lg btn-save font-semibold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer border-0"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Create</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
              </Button>

              {createMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setCreateMenuOpen(false)} />
                  <div className="absolute right-0 top-10 w-56 bg-white dark:bg-card rounded-xl border border-slate-200 dark:border-border shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Quick Create
                    </div>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('invoices'); setInitialCreateTab('invoices'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <Receipt className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>New invoice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('quotations'); setInitialCreateTab('quotations'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>New quotation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('customers'); setInitialCreateTab('customers'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Add customer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('products'); setInitialCreateTab('products'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <Package className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Add product</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('payments'); setInitialCreateTab('payments'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <CreditCard className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                      <span>Record payment</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('expenses'); setInitialCreateTab('expenses'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <Receipt className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      <span>Record expense</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('inventory'); setInitialCreateTab('inventory'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <Boxes className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Stock movement</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('orders'); setInitialCreateTab('orders'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-pink-600 dark:text-pink-400" />
                      <span>New order</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('accounts'); setInitialCreateTab('accounts'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-primary/10 dark:hover:bg-primary/20 hover:text-primary transition-colors text-left"
                    >
                      <Building2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>New account</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('workflows'); setInitialCreateTab('workflows'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-amber-50 dark:hover:bg-primary/10 hover:text-amber-600 transition-colors text-left"
                    >
                      <Workflow className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>New workflow</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('communications'); setInitialCreateTab('communications'); setCreateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-foreground hover:bg-sky-50 dark:hover:bg-primary/10 hover:text-sky-600 transition-colors text-left"
                    >
                      <Send className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                      <span>Send message</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(!notificationsOpen);
                  if (!notificationsOpen) {
                    loadNotifications();
                  }
                }}
                className="relative p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-foreground hover:bg-slate-100 dark:hover:bg-muted transition-colors cursor-pointer"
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
                  <div className="absolute right-0 top-10 w-80 sm:w-96 bg-white dark:bg-card rounded-2xl border border-slate-200 dark:border-border shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-border">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-foreground">Notifications</span>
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
                          className="text-[11px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 font-medium transition-colors"
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 mt-3 max-h-80 overflow-y-auto pr-1">
                      {inAppNotifications.length > 0 ? (
                        inAppNotifications.map((notif) => (
                          <div
                            key={notif.id}
                            onClick={() => {
                              if (!notif.is_read) {
                                markNotificationRead(notif.id);
                              }
                              if (notif.action_url) {
                                window.location.hash = notif.action_url;
                              }
                              setNotificationsOpen(false);
                            }}
                            className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${notif.is_read
                                ? 'bg-slate-50/60 dark:bg-muted/40 border-slate-100 dark:border-border/40 opacity-75 hover:opacity-100'
                                : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200/60 dark:border-indigo-800/40 shadow-sm'
                              }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-semibold text-slate-900 dark:text-foreground">
                                {notif.title}
                              </div>
                              {!notif.is_read && (
                                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {notif.message}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-1.5 flex items-center justify-between">
                              <span>{new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                              <span className="font-mono text-[9px] uppercase tracking-wider">{notif.type || 'SYSTEM'}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="py-8 text-center text-xs text-slate-400 italic">
                          No notifications at this time.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Help / Support Icon */}
            <button
              type="button"
              onClick={() => showToast('Billing + CRM Help Center & User Guides')}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-foreground hover:bg-slate-100 dark:hover:bg-muted transition-colors cursor-pointer"
              title="Help & Support"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            {/* User Profile Avatar with Details */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center justify-center border border-blue-200 dark:border-blue-800/40">
                  {user?.displayName ? user.displayName.slice(0, 1).toUpperCase() : 'S'}
                </div>
                <div className="text-left hidden md:block">
                  <div className="text-xs font-bold text-slate-900 dark:text-foreground leading-tight">
                    {user?.displayName || 'Sundharesan'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-muted-foreground capitalize">
                    {activeCompany?.role || 'Admin'}
                  </div>
                </div>
                <ChevronDown className="h-3 w-3 text-slate-400 hidden sm:inline" />
              </button>

              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                  <div className="absolute right-0 top-11 w-56 bg-white dark:bg-card rounded-xl border border-slate-200 dark:border-border shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-border">
                      <div className="text-xs font-bold text-slate-900 dark:text-foreground truncate">{user?.displayName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('settings', 'profile'); setUserMenuOpen(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-foreground hover:bg-slate-100 dark:hover:bg-muted text-left"
                    >
                      <Building2 className="h-3.5 w-3.5 text-slate-500" />
                      <span>Company Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigateToTab('settings', 'appearance'); setUserMenuOpen(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-foreground hover:bg-slate-100 dark:hover:bg-muted text-left"
                    >
                      <Palette className="h-3.5 w-3.5 text-primary" />
                      <span>Themes &amp; Appearance</span>
                    </button>
                    <div className="h-px bg-slate-100 dark:bg-border my-1" />
                    <button
                      type="button"
                      onClick={() => { handleLogout(); setUserMenuOpen(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left font-medium"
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
        <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-background text-foreground">
          <ErrorBoundary>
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
                  userName={user?.displayName || 'Sundharesan'}
                  companyName={activeCompany?.displayName || 'Acme Technologies'}
                  currency={activeCompany?.baseCurrency === 'INR' ? '₹' : activeCompany?.baseCurrency || '₹'}
                  onNavigateTab={(tab, sub) => {
                    if (tab === 'invoices' || tab === 'quotations') {
                      navigateToTab('template-builder');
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
                  onNewInvoice={() => navigateToTab('template-builder')}
                  onAddCustomer={() => navigateToTab('customers')}
                  onCreateTask={() => navigateToTab('tasks')}
                  onRecordPayment={() => navigateToTab('custom-records')}
                />
              </div>
            )}

            {/* TAB: REPORTS & ANALYTICS */}
            {currentTab === 'reports' && (
              <ReportsView
                token={token}
                companyId={activeCompany?.id || ''}
                permissions={permissions}
                activeCompany={activeCompany}
              />
            )}

            {/* TAB: COMPANY & SETTINGS */}
            {currentTab === 'settings' && (
              <div className="max-w-5xl mx-auto space-y-6">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-foreground">Company Settings &amp; Administration</h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Configure business legal details, GST profile, and document sequence numbering.
                  </p>
                </div>

                {/* Sub-tabs using Layro Tabs */}
                <Tabs value={settingsSubTab} onValueChange={(v: any) => handleSettingsSubTabChange(v)}>
                  <TabsList variant="segmented">
                    <TabsTrigger value="profile">Profile &amp; Address</TabsTrigger>
                    <TabsTrigger value="logo">Company Logo</TabsTrigger>
                    <TabsTrigger value="gst">GST &amp; Tax Jurisdiction</TabsTrigger>
                    <TabsTrigger value="sequences">Document Sequences</TabsTrigger>
                    <TabsTrigger value="sales_persons">Sales Persons</TabsTrigger>
                    <TabsTrigger value="appearance">Appearance &amp; Themes</TabsTrigger>
                    <TabsTrigger value="layouts">Page &amp; Form Layouts</TabsTrigger>
                  </TabsList>
                </Tabs>

                {/* In-view Feedback Banners for Settings (Green for Success, Red for Error) */}
                {statusMessage && (
                  <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between animate-in fade-in duration-150">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{statusMessage}</span>
                    </div>
                    <button onClick={() => setStatusMessage(null)} className="text-emerald-700 dark:text-emerald-400 hover:underline">
                      Dismiss
                    </button>
                  </div>
                )}
                {errorMessage && (
                  <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between animate-in fade-in duration-150">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>{errorMessage}</span>
                    </div>
                    <button onClick={() => setErrorMessage(null)} className="text-rose-700 dark:text-rose-400 hover:underline">
                      Dismiss
                    </button>
                  </div>
                )}

                {/* 1. Profile & Address Form */}
                {settingsSubTab === 'profile' && (
                  <div className="space-y-6">
                    {/* Quick Logo Brand Summary Banner */}
                    <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {companyProfile?.logo_file_id ? (
                          <img
                            src={companyProfile.logo_file_id}
                            alt="Company Logo"
                            className="h-12 w-12 object-contain rounded-xl border border-border/80 bg-white dark:bg-black/20 p-1 shadow-2xs"
                          />
                        ) : (
                          <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Building2 className="h-6 w-6" />
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-foreground">Company Brand Logo</h4>
                            {companyProfile?.logo_file_id ? (
                              <Badge tone="success" size="sm">Active Logo</Badge>
                            ) : (
                              <Badge tone="outline" size="sm">Not Configured</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {companyProfile?.logo_file_id
                              ? 'Custom logo is actively rendered across your bills, invoices, and application header.'
                              : 'Upload a brand logo to appear on tax invoices, estimates, and customer documents.'}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleSettingsSubTabChange('logo')}
                        className="text-xs gap-1.5"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-primary" />
                        <span>{companyProfile?.logo_file_id ? 'Edit Logo & Crop' : 'Upload & Customize Logo'} &rarr;</span>
                      </Button>
                    </div>

                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
                      <div className="border-b border-border/60 pb-3">
                        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-primary" /> Registered Business Profile
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          This address and contact info appears on your counter bills, estimates and tax invoices.
                        </p>
                      </div>

                      <form onSubmit={handleSaveProfile} className="space-y-4">
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">Address Line 1</label>
                            <Input
                              placeholder="e.g. 124 Millet Harvest Lane"
                              value={profileForm.addressLine1 || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, addressLine1: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">Address Line 2 (Optional)</label>
                            <Input
                              placeholder="e.g. Suite 4, T. Nagar"
                              value={profileForm.addressLine2 || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, addressLine2: e.target.value })}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">City</label>
                            <Input
                              placeholder="e.g. Chennai"
                              value={profileForm.city || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">State / Region</label>
                            <Input
                              placeholder="e.g. Tamil Nadu"
                              value={profileForm.stateRegion || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, stateRegion: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">Postal Code (PIN)</label>
                            <Input
                              placeholder="e.g. 600017"
                              value={profileForm.postalCode || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, postalCode: e.target.value })}
                            />
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-3 gap-4">
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">Business Phone</label>
                            <Input
                              placeholder="e.g. +91 98401 23456"
                              value={profileForm.contactPhone || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, contactPhone: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">Billing Email</label>
                            <Input
                              type="email"
                              placeholder="billing@company.com"
                              value={profileForm.contactEmail || ''}
                              onChange={(e) => setProfileForm({ ...profileForm, contactEmail: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-foreground block mb-1">Financial Year Start</label>
                            <select
                              value={profileForm.financialYearStartMonth || 4}
                              onChange={(e) => setProfileForm({ ...profileForm, financialYearStartMonth: parseInt(e.target.value, 10) })}
                              className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                            >
                              <option value={4}>April (Standard India FY: Apr - Mar)</option>
                              <option value={1}>January (Calendar Year: Jan - Dec)</option>
                              <option value={7}>July (Jul - Jun)</option>
                              <option value={10}>October (Oct - Sep)</option>
                            </select>
                          </div>
                        </div>

                        <div className="pt-2 flex justify-end gap-2">
                          <Button
                            type="submit"
                            loading={savingSettings}
                            disabled={savingSettings || JSON.stringify(profileForm) === initialProfileSnapshot}
                          >
                            Save Profile Settings
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              if (initialProfileSnapshot) {
                                try { setProfileForm(JSON.parse(initialProfileSnapshot)); } catch { }
                              }
                            }}
                            disabled={savingSettings || JSON.stringify(profileForm) === initialProfileSnapshot}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    </div>

                    {/* Default Customer Configuration for Invoices */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div className="border-b border-border/60 pb-3 flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <Users className="h-4 w-4 text-primary" /> Invoice Default Customer Configuration
                          </h3>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Configure whether newly opened invoice forms start with an empty customer field or automatically pre-select the active counter cashier.
                          </p>
                        </div>
                        <Badge tone="primary" size="sm">Configurable</Badge>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3 pt-1">
                        <div
                          onClick={() => setDefaultCustomerMode('EMPTY')}
                          className={`p-3.5 border rounded-xl cursor-pointer text-left transition-all ${defaultCustomerMode === 'EMPTY'
                              ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                              : 'border-border/70 hover:border-border hover:bg-muted/30'
                            }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                              <span>Empty (No Default Customer)</span>
                            </div>
                            {defaultCustomerMode === 'EMPTY' && <Check className="h-4 w-4 text-primary" />}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Customer field starts blank on every new bill. Billing operator searches or creates a customer. (Default &amp; Recommended)
                          </p>
                        </div>

                        <div
                          onClick={() => setDefaultCustomerMode('COUNTER_LOGIN')}
                          className={`p-3.5 border rounded-xl cursor-pointer text-left transition-all ${defaultCustomerMode === 'COUNTER_LOGIN'
                              ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                              : 'border-border/70 hover:border-border hover:bg-muted/30'
                            }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                              <span>Current Counter Login Person</span>
                            </div>
                            {defaultCustomerMode === 'COUNTER_LOGIN' && <Check className="h-4 w-4 text-primary" />}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Automatically sets the active cashier or logged-in counter user as the customer on invoice creation.
                          </p>
                        </div>
                      </div>

                      {customerSettingSavedNotice && (
                        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Default customer setting saved to backend successfully!</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-border/40">
                        <span className="text-xs text-muted-foreground">
                          Active backend setting: <strong className="text-foreground">{defaultCustomerMode === 'EMPTY' ? 'Empty (Blank)' : 'Current Counter Login Person'}</strong>
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={handleSaveCustomerSetting}
                            loading={savingCustomerSetting}
                            disabled={savingCustomerSetting || defaultCustomerMode === initialCustomerMode}
                          >
                            Save Customer Preference
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDefaultCustomerMode(initialCustomerMode)}
                            disabled={savingCustomerSetting || defaultCustomerMode === initialCustomerMode}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 1b. Company Logo & Branding Studio */}
                {settingsSubTab === 'logo' && activeCompany && (
                  <CompanyLogoSettingsView
                    activeCompany={activeCompany}
                    token={token}
                    companyProfile={companyProfile}
                    onLogoUpdated={(newLogoUrl) => {
                      setCompanyProfile((prev: any) =>
                        prev ? { ...prev, logo_file_id: newLogoUrl } : { logo_file_id: newLogoUrl }
                      );
                      showToast(newLogoUrl ? 'Company logo updated across all views.' : 'Company logo removed.');
                    }}
                    onCancel={() => handleSettingsSubTabChange('profile')}
                  />
                )}

                {/* 2. GST & Tax Jurisdiction Form */}
                {settingsSubTab === 'gst' && (
                  <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
                    <div className="border-b border-border/60 pb-3">
                      <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-emerald-500" /> India GST Registration Profile
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        15-character Goods and Services Tax Identification Number with automatic state jurisdiction resolution.
                      </p>
                    </div>

                    <form onSubmit={handleSaveGst} className="space-y-4">
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">GSTIN (15 characters)</label>
                          <Input
                            placeholder="e.g. 33AAACA1234A1Z5"
                            value={gstForm.gstin || ''}
                            onChange={(e) => setGstForm({ ...gstForm, gstin: e.target.value.toUpperCase() })}
                            className="font-mono uppercase tracking-wider"
                            maxLength={15}
                          />
                          {gstForm.gstin && (
                            <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                              {validateGSTIN(gstForm.gstin).valid ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> State: {validateGSTIN(gstForm.gstin).stateName} (Code {validateGSTIN(gstForm.gstin).stateCode})
                                </span>
                              ) : (
                                <span className="text-amber-500 flex items-center gap-1">
                                  <AlertCircle className="h-3.5 w-3.5" /> {validateGSTIN(gstForm.gstin).error}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Registration Type</label>
                          <select
                            value={gstForm.registrationType || 'REGULAR'}
                            onChange={(e) => setGstForm({ ...gstForm, registrationType: e.target.value })}
                            className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                          >
                            <option value="REGULAR">Regular Taxpayer (CGST + SGST / IGST)</option>
                            <option value="COMPOSITION">Composition Scheme (Flat Rate)</option>
                            <option value="UNREGISTERED">Unregistered / Exempt Small Business</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Legal Registered Name</label>
                          <Input
                            placeholder="e.g. AK Millet Snacks Private Limited"
                            value={gstForm.legalName || ''}
                            onChange={(e) => setGstForm({ ...gstForm, legalName: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Trade / Brand Name</label>
                          <Input
                            placeholder="e.g. AK Millet Snacks"
                            value={gstForm.tradeName || ''}
                            onChange={(e) => setGstForm({ ...gstForm, tradeName: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="pt-2 flex justify-end gap-2">
                        <Button
                          type="submit"
                          loading={savingSettings}
                          disabled={savingSettings || JSON.stringify(gstForm) === initialGstSnapshot || !gstForm.gstin?.trim()}
                        >
                          Save GST Registration
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            if (initialGstSnapshot) {
                              try { setGstForm(JSON.parse(initialGstSnapshot)); } catch { }
                            }
                          }}
                          disabled={savingSettings || JSON.stringify(gstForm) === initialGstSnapshot}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  </div>
                )}

                {/* 3. Document Sequence Numbering Form */}
                {settingsSubTab === 'sequences' && (
                  <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
                    <div className="border-b border-border/60 pb-3">
                      <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <Hash className="h-4 w-4 text-primary" /> Document Sequences &amp; Atomic Numbering
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Configure prefixes and digit widths for invoices, quotations and orders. Atomic locks prevent duplicate bill numbers.
                      </p>
                    </div>

                    <form onSubmit={handleSaveSequence} className="space-y-4">
                      <div className="grid sm:grid-cols-3 gap-4">
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Document Type</label>
                          <select
                            value={seqForm.documentType}
                            onChange={(e) => setSeqForm({ ...seqForm, documentType: e.target.value })}
                            className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                          >
                            <option value="INVOICE">Sales Invoice</option>
                            <option value="QUOTATION">Quotation / Estimate</option>
                            <option value="ORDER">Sales Order</option>
                            <option value="RECEIPT">Payment Receipt</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Prefix</label>
                          <Input
                            placeholder="e.g. AKM-"
                            value={seqForm.prefix}
                            onChange={(e) => setSeqForm({ ...seqForm, prefix: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Padding Width (Digits)</label>
                          <Input
                            type="number"
                            min={1}
                            max={10}
                            value={seqForm.paddingWidth}
                            onChange={(e) => setSeqForm({ ...seqForm, paddingWidth: parseInt(e.target.value, 10) || 4 })}
                          />
                        </div>
                      </div>

                      {/* Live Preview */}
                      <div className="rounded-lg bg-muted/40 p-4 border border-border/60 flex items-center justify-between">
                        <div>
                          <span className="text-xs text-muted-foreground block">Live Document Number Preview:</span>
                          <span className="text-lg font-mono font-bold text-primary">
                            {seqForm.prefix}{'0'.repeat(Math.max(0, seqForm.paddingWidth - String(seqForm.nextNumber).length))}{seqForm.nextNumber}
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground">e.g. Reference format for AK Millet counter bills</span>
                      </div>

                      <div className="pt-2 flex justify-end gap-2">
                        <Button
                          type="submit"
                          loading={savingSettings}
                          disabled={savingSettings || JSON.stringify(seqForm) === initialSeqSnapshot || !seqForm.prefix?.trim()}
                        >
                          Save Sequence Settings
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            if (initialSeqSnapshot) {
                              try { setSeqForm(JSON.parse(initialSeqSnapshot)); } catch { }
                            }
                          }}
                          disabled={savingSettings || JSON.stringify(seqForm) === initialSeqSnapshot}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  </div>
                )}

                {/* 4. Appearance & Themes Studio */}
                {settingsSubTab === 'appearance' && (
                  <div className="space-y-6">
                    {/* Top Banner & Reset */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                          <Palette className="h-5 w-5 text-primary" /> Application Appearance &amp; Themes
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          Customize visual theme palettes, dark/light modes, corner rounding, and typography across the entire platform.
                        </p>
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setTheme('light');
                          setThemePreset('indigo');
                          setCustomPrimary('#4f46e5');
                          setRadiusPreset('lg');
                          setFontPreset('inter');
                          setSidebarStyle('tint');
                          setStatusMessage('Theme reset to default (Light mode with Cyber Indigo).');
                          setTimeout(() => setStatusMessage(null), 3000);
                        }}
                        className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset to Defaults
                      </Button>
                    </div>

                    {/* 1. Light vs Dark Mode Customization (Default: Light Mode) */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Sun className="h-4 w-4 text-primary" /> Display Mode
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Set your preferred workspace lighting. Light mode is configured as the default.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                        {/* Light Mode Card */}
                        <div
                          onClick={() => setTheme('light')}
                          className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${theme === 'light'
                              ? 'border-primary bg-primary/5 shadow-xs'
                              : 'border-border/70 hover:border-border hover:bg-muted/30'
                            }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center">
                                <Sun className="h-5 w-5" />
                              </div>
                              <div>
                                <div className="font-semibold text-sm text-foreground flex items-center gap-2">
                                  Light Mode
                                  <span className="text-[10px] bg-primary/10 text-primary font-mono px-1.5 py-0.5 rounded font-medium">
                                    Default
                                  </span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  Clean, bright, high-contrast workspace with crisp typography.
                                </p>
                              </div>
                            </div>
                            {theme === 'light' && (
                              <div className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Dark Mode Card */}
                        <div
                          onClick={() => setTheme('dark')}
                          className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${theme === 'dark'
                              ? 'border-primary bg-primary/5 shadow-xs'
                              : 'border-border/70 hover:border-border hover:bg-muted/30'
                            }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                                <Moon className="h-5 w-5" />
                              </div>
                              <div>
                                <div className="font-semibold text-sm text-foreground">
                                  Dark Mode
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  Soft charcoal and obsidian surfaces for low-light environments.
                                </p>
                              </div>
                            </div>
                            {theme === 'dark' && (
                              <div className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2. Curated Theme Presets Gallery */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-primary" /> Curated Modern Theme Presets
                          </h4>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Select a curated color harmony inspired by leading SaaS, finance, and enterprise platforms.
                          </p>
                        </div>
                        <span className="text-xs font-mono text-muted-foreground">
                          Active: <strong className="text-primary capitalize">{themePreset}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
                        {[
                          {
                            id: 'indigo',
                            name: 'Cyber Indigo',
                            tagline: 'High-Tech Financial & SaaS',
                            primaryHex: '#4f46e5',
                            accentHex: '#818cf8',
                            badge: 'Recommended',
                          },
                          {
                            id: 'emerald',
                            name: 'Emerald Wealth',
                            tagline: 'Fintech, Accounting & Stripe-inspired',
                            primaryHex: '#059669',
                            accentHex: '#34d399',
                            badge: 'Fintech',
                          },
                          {
                            id: 'amber',
                            name: 'Sunset Amber & Bronze',
                            tagline: 'Warm Artisan, Luxury & Enterprise',
                            primaryHex: '#d97706',
                            accentHex: '#fbbf24',
                            badge: 'Warm',
                          },
                          {
                            id: 'cyan',
                            name: 'Ocean Cyan & Teal',
                            tagline: 'Nordic Flow, Crisp Clarity & SaaS',
                            primaryHex: '#0891b2',
                            accentHex: '#22d3ee',
                            badge: 'Clean',
                          },
                          {
                            id: 'violet',
                            name: 'Royal Amethyst',
                            tagline: 'Creative Studio & Modern Boutique',
                            primaryHex: '#7c3aed',
                            accentHex: '#a78bfa',
                            badge: 'Creative',
                          },
                          {
                            id: 'rose',
                            name: 'Rose Quartz & Crimson',
                            tagline: 'Luxury Retail & Premium Goods',
                            primaryHex: '#e11d48',
                            accentHex: '#fb7185',
                            badge: 'Luxury',
                          },
                          {
                            id: 'obsidian',
                            name: 'Layro Obsidian',
                            tagline: 'Minimalist Monochrome & Slate',
                            primaryHex: '#09090b',
                            accentHex: '#71717a',
                            badge: 'Minimal',
                          },
                        ].map((preset) => {
                          const isSelected = themePreset === preset.id;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => setThemePreset(preset.id)}
                              className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between gap-3 ${isSelected
                                  ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                                  : 'border-border/70 hover:border-border hover:bg-muted/30'
                                }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                                    {preset.name}
                                  </div>
                                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                                    {preset.tagline}
                                  </p>
                                </div>
                                <span className="text-[10px] font-medium font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                                  {preset.badge}
                                </span>
                              </div>

                              {/* Color Palette Preview Strip */}
                              <div className="flex items-center justify-between pt-1 border-t border-border/50">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-4 h-4 rounded-full border border-black/10 shadow-2xs"
                                    style={{ backgroundColor: preset.primaryHex }}
                                    title={`Primary: ${preset.primaryHex}`}
                                  />
                                  <span
                                    className="w-4 h-4 rounded-full border border-black/10 shadow-2xs"
                                    style={{ backgroundColor: preset.accentHex }}
                                    title={`Accent: ${preset.accentHex}`}
                                  />
                                  <span className="w-4 h-4 rounded-full border border-black/10 bg-card shadow-2xs" title="Surface Card" />
                                  <span className="w-4 h-4 rounded-full border border-black/10 bg-background shadow-2xs" title="Background Canvas" />
                                </div>

                                <span className={`text-[11px] font-medium flex items-center gap-1 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`}>
                                  {isSelected ? (
                                    <>
                                      <Check className="h-3 w-3" /> Active
                                    </>
                                  ) : (
                                    'Select'
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Custom Brand Primary Color */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <Palette className="h-4 w-4 text-primary" /> Custom Brand Accent
                          </h4>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Specify an exact hex color to match your company logo and brand identity.
                          </p>
                        </div>
                        {themePreset === 'custom' && (
                          <span className="text-xs bg-primary/10 text-primary font-mono px-2 py-0.5 rounded font-medium">
                            Custom Mode Active
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-1">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={customPrimary}
                            onChange={(e) => {
                              setCustomPrimary(e.target.value);
                              setThemePreset('custom');
                            }}
                            className="w-10 h-10 rounded-lg cursor-pointer border border-border p-1 bg-background"
                          />
                          <Input
                            value={customPrimary}
                            onChange={(e) => {
                              setCustomPrimary(e.target.value);
                              setThemePreset('custom');
                            }}
                            placeholder="#4f46e5"
                            className="w-32 font-mono text-xs uppercase"
                          />
                        </div>

                        <div className="h-6 w-[1px] bg-border hidden sm:block" />

                        {/* Quick Swatches */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-muted-foreground">Quick swatches:</span>
                          {[
                            '#4f46e5',
                            '#059669',
                            '#d97706',
                            '#0891b2',
                            '#7c3aed',
                            '#e11d48',
                            '#2563eb',
                            '#0284c7',
                            '#09090b',
                          ].map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => {
                                setCustomPrimary(hex);
                                setThemePreset('custom');
                              }}
                              className={`w-6 h-6 rounded-full border border-black/20 shadow-2xs transition-transform hover:scale-110 ${themePreset === 'custom' && customPrimary.toLowerCase() === hex.toLowerCase()
                                  ? 'ring-2 ring-offset-2 ring-primary scale-110'
                                  : ''
                                }`}
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 4. Corner Radius & Shape */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Sliders className="h-4 w-4 text-primary" /> Surface Geometry &amp; Corner Radius
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Adjust how rounded buttons, panels, tables, and dialogs appear throughout the interface.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                        {[
                          { id: 'sm', label: 'Sharp & Crisp', sub: '0.25rem (4px)' },
                          { id: 'md', label: 'Soft Smooth', sub: '0.45rem (7px)' },
                          { id: 'lg', label: 'Modern Squircle', sub: '0.625rem (10px)' },
                          { id: 'xl', label: 'Full Rounded', sub: '0.875rem (14px)' },
                        ].map((r) => {
                          const isSelected = radiusPreset === r.id;
                          return (
                            <div
                              key={r.id}
                              onClick={() => setRadiusPreset(r.id)}
                              className={`p-3.5 border rounded-xl cursor-pointer text-left transition-all ${isSelected
                                  ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                                  : 'border-border/70 hover:border-border hover:bg-muted/30'
                                }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-semibold text-xs text-foreground">{r.label}</span>
                                {isSelected && <Check className="h-3 w-3 text-primary" />}
                              </div>
                              <div
                                className="h-8 w-full border-2 border-primary/40 bg-muted/30 flex items-center justify-center text-[10px] text-muted-foreground font-mono"
                                style={{
                                  borderRadius:
                                    r.id === 'sm'
                                      ? '0.25rem'
                                      : r.id === 'md'
                                        ? '0.45rem'
                                        : r.id === 'lg'
                                          ? '0.625rem'
                                          : '0.875rem',
                                }}
                              >
                                {r.sub}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 5. Typography Selection */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Type className="h-4 w-4 text-primary" /> Application Typography
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Select the primary typeface rendered across all tables, forms, charts, and invoices.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                        {[
                          {
                            id: 'inter',
                            name: 'Inter',
                            tagline: 'Standard Neutral (Default)',
                            desc: 'Highly legible grotesque typeface engineered for computer screens and data grids.',
                            fontFamily: 'Inter, sans-serif',
                          },
                          {
                            id: 'outfit',
                            name: 'Outfit',
                            tagline: 'Geometric & Energetic',
                            desc: 'Modern geometric sans with distinctive curves, lending a fresh, contemporary touch.',
                            fontFamily: 'Outfit, sans-serif',
                          },
                          {
                            id: 'plus-jakarta',
                            name: 'Plus Jakarta Sans',
                            tagline: 'Clean & Contemporary',
                            desc: 'Refined neo-grotesque design balancing high visual clarity and executive elegance.',
                            fontFamily: 'Plus Jakarta Sans, sans-serif',
                          },
                        ].map((f) => {
                          const isSelected = fontPreset === f.id;
                          return (
                            <div
                              key={f.id}
                              onClick={() => setFontPreset(f.id)}
                              className={`p-4 border rounded-xl cursor-pointer text-left transition-all flex flex-col justify-between gap-3 ${isSelected
                                  ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                                  : 'border-border/70 hover:border-border hover:bg-muted/30'
                                }`}
                              style={{ fontFamily: f.fontFamily }}
                            >
                              <div>
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-base text-foreground">{f.name}</span>
                                  {isSelected && <Check className="h-4 w-4 text-primary" />}
                                </div>
                                <span className="text-[11px] font-mono text-muted-foreground block mt-0.5">
                                  {f.tagline}
                                </span>
                                <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                                  {f.desc}
                                </p>
                              </div>

                              <div className="p-2 rounded bg-muted/40 text-xs font-medium text-foreground">
                                123,456.78 INR • Sample Invoice
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 6. Live Interactive Component Preview */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Activity className="h-4 w-4 text-primary" /> Live Application Component Preview
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Preview how buttons, form controls, badges, and metrics look with your active theme in real time.
                        </p>
                      </div>

                      <div className="rounded-xl border border-border/80 bg-background/80 p-5 space-y-4">
                        {/* Metric Card Preview */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                            <span className="text-xs text-muted-foreground">Monthly Invoiced</span>
                            <div className="text-lg font-bold text-foreground mt-0.5">₹4,82,300.00</div>
                            <span className="text-[10px] font-semibold text-primary mt-1 block">
                              +18.4% from last month
                            </span>
                          </div>
                          <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                            <span className="text-xs text-muted-foreground">GST Output Tax</span>
                            <div className="text-lg font-bold text-foreground mt-0.5">₹86,814.00</div>
                            <span className="text-[10px] text-muted-foreground mt-1 block">
                              Integrated &bull; Scoped
                            </span>
                          </div>
                          <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                            <span className="text-xs text-muted-foreground">Active Customers</span>
                            <div className="text-lg font-bold text-foreground mt-0.5">142 Accounts</div>
                            <span className="text-[10px] text-muted-foreground mt-1 block">
                              100% Normalized
                            </span>
                          </div>
                        </div>

                        {/* Interactive Controls Preview */}
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <Button size="sm">
                            <Plus className="h-3.5 w-3.5 mr-1" /> Create Invoice
                          </Button>
                          <Button variant="secondary" size="sm">
                            Preview Draft
                          </Button>
                          <Button variant="outline" size="sm">
                            Export Excel
                          </Button>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              Active Theme: {themePreset}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              GST Registered
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 6. Action Buttons Cohesion (Save & Cancel Theming Studio) */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <Sliders className="h-4 w-4 text-primary" /> Action Buttons Cohesion (Save &amp; Cancel)
                          </h4>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Set unified themes for all Save/Submit and Cancel/Back buttons across all full-page forms, drawers, and record views.
                          </p>
                        </div>
                        <Badge tone="outline" className="text-[11px] bg-primary/10 text-primary border-primary/20 shrink-0">
                          Cross-Platform Button Sync
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                        {/* Save Button Theme */}
                        <div className="space-y-3">
                          <label className="text-xs font-semibold text-foreground block">
                            Save / Primary Action Theme
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {SAVE_BUTTON_PRESETS.map((preset) => {
                              const isSelected = saveButtonTheme === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setSaveButtonTheme(preset.id)}
                                  className={`p-2.5 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${isSelected
                                      ? 'border-primary ring-1 ring-primary bg-primary/5'
                                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                                    }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                                      style={{ backgroundColor: preset.bg === 'var(--primary)' ? customPrimary : preset.bg }}
                                    />
                                    <span className="text-xs font-medium text-foreground">{preset.name}</span>
                                  </div>
                                  {isSelected && <Check className="h-3 w-3 text-primary" />}
                                </button>
                              );
                            })}
                          </div>
                          {saveButtonTheme === 'custom' && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="color"
                                value={saveButtonCustom}
                                onChange={(e) => setSaveButtonCustom(e.target.value)}
                                className="w-8 h-8 rounded border border-border p-0.5 cursor-pointer"
                              />
                              <Input
                                value={saveButtonCustom}
                                onChange={(e) => setSaveButtonCustom(e.target.value)}
                                placeholder="#4f46e5"
                                className="font-mono text-xs w-32 uppercase"
                              />
                            </div>
                          )}
                        </div>

                        {/* Cancel Button Theme */}
                        <div className="space-y-3">
                          <label className="text-xs font-semibold text-foreground block">
                            Cancel / Secondary Action Theme
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {CANCEL_BUTTON_PRESETS.map((preset) => {
                              const isSelected = cancelButtonTheme === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setCancelButtonTheme(preset.id)}
                                  className={`p-2.5 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${isSelected
                                      ? 'border-primary ring-1 ring-primary bg-primary/5'
                                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                                    }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-border shrink-0"
                                      style={{
                                        backgroundColor: preset.bg === 'transparent' ? '#ffffff' : preset.bg,
                                        borderColor: preset.border === 'transparent' ? '#cbd5e1' : preset.border,
                                      }}
                                    />
                                    <span className="text-xs font-medium text-foreground">{preset.name}</span>
                                  </div>
                                  {isSelected && <Check className="h-3 w-3 text-primary" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Live Button Pair Interactive Mockup */}
                      <div className="p-4 bg-muted/40 rounded-xl border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <span className="text-xs font-semibold text-foreground block">Live Button Pair Preview:</span>
                          <span className="text-[11px] text-muted-foreground">
                            All save buttons and cancel buttons across invoices, customers, and forms immediately reflect this style.
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Button variant="save" size="sm" className="text-xs gap-1.5">
                            <Check className="h-3.5 w-3.5" />
                            <span>Save Changes</span>
                          </Button>
                          <Button variant="cancel" size="sm" className="text-xs">
                            Cancel
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* 7. Navigation Sidebar Surface Theme & Layout */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-3">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <PanelLeft className="h-4 w-4 text-primary" /> Navigation Left Panel Customization
                          </h4>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Tailor the left panel surface to stay light and elegant with your theme, customize active indicators, icons, and density.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setShowSidebarCustomizer(true)}
                            className="text-xs gap-1.5 font-semibold text-primary border-primary/30 hover:bg-primary/10 shadow-2xs cursor-pointer"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                            <span>Customize Left Panel</span>
                          </Button>
                        </div>
                      </div>

                      {/* A. Surface Theme (Always Light & Clean) */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <Palette className="h-3.5 w-3.5 text-primary" /> Panel Surface Theme (Always Light &amp; Clean)
                          </label>
                          <Badge tone="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20">
                            {sidebarStyle === 'lyte-canvas'
                              ? 'Lyte Canvas (Default)'
                              : sidebarStyle === 'lyte-tint'
                                ? 'Lyte Harmony (4% Tint)'
                                : sidebarStyle === 'lyte-brand'
                                  ? 'Lyte Brand (8% Tint)'
                                  : sidebarStyle === 'lyte-glass'
                                    ? 'Lyte Frosted Glass'
                                    : 'Dark Slate'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
                          {[
                            {
                              id: 'lyte-canvas',
                              name: 'Lyte Canvas',
                              tag: 'Layro Pro Default',
                              desc: 'Pure crisp white card canvas. Completely light and airy with no color flood.',
                              previewBg: '#ffffff',
                              previewBorder: 'var(--border)',
                            },
                            {
                              id: 'lyte-tint',
                              name: 'Lyte Harmony',
                              tag: 'Soft 4% Wash',
                              desc: 'Delicate 4% pastel wash of your active theme color. Never oversaturated.',
                              previewBg: 'color-mix(in srgb, var(--primary) 8%, #ffffff)',
                              previewBorder: 'color-mix(in srgb, var(--primary) 18%, rgba(0,0,0,0.08))',
                            },
                            {
                              id: 'lyte-brand',
                              name: 'Lyte Brand',
                              tag: 'Pastel Presence',
                              desc: 'Refined 8% brand pastel presence for clear visual identity with high contrast.',
                              previewBg: 'color-mix(in srgb, var(--primary) 15%, #ffffff)',
                              previewBorder: 'color-mix(in srgb, var(--primary) 25%, rgba(0,0,0,0.08))',
                            },
                            {
                              id: 'lyte-glass',
                              name: 'Lyte Glass',
                              tag: 'Translucent',
                              desc: 'Frosted glass with backdrop-blur for a floating, modern macOS aesthetic.',
                              previewBg: 'rgba(255, 255, 255, 0.75)',
                              previewBorder: 'var(--border)',
                            },
                            {
                              id: 'contrast',
                              name: 'Dark Slate',
                              tag: 'High Contrast',
                              desc: 'Obsidian charcoal surface with high contrast white typography.',
                              previewBg: '#0f172a',
                              previewBorder: '#1e293b',
                            },
                          ].map((s) => {
                            const isSelected = sidebarStyle === s.id;
                            return (
                              <div
                                key={s.id}
                                onClick={() => setSidebarStyle(s.id)}
                                className={`p-3 border rounded-xl cursor-pointer text-left transition-all flex flex-col justify-between gap-2.5 ${isSelected
                                    ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                                    : 'border-border/70 hover:border-border hover:bg-muted/30'
                                  }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="font-semibold text-xs text-foreground">{s.name}</span>
                                    {isSelected && <Check className="h-3 w-3 text-primary" />}
                                  </div>
                                  <span className="text-[10px] font-mono text-muted-foreground block">
                                    {s.tag}
                                  </span>
                                  <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                                    {s.desc}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                                  <div
                                    className="w-4 h-4 rounded-sm border shadow-2xs shrink-0"
                                    style={{
                                      backgroundColor: s.previewBg,
                                      borderColor: s.previewBorder,
                                    }}
                                  />
                                  <span className="text-[11px] font-medium text-muted-foreground">
                                    {isSelected ? 'Active Style' : 'Choose'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* B. Active Module Item Style */}
                      <div className="space-y-2.5 pt-2 border-t border-border/50">
                        <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-primary" /> Active Module Item Style
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {SIDEBAR_ACTIVE_STYLE_OPTIONS.map((a) => {
                            const isSelected = sidebarActiveStyle === a.id;
                            return (
                              <div
                                key={a.id}
                                onClick={() => setSidebarActiveStyle(a.id)}
                                className={`p-3 border rounded-xl cursor-pointer text-left transition-all ${isSelected
                                    ? 'border-primary ring-1 ring-primary bg-primary/5'
                                    : 'border-border/70 hover:border-border hover:bg-muted/30'
                                  }`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <span className="font-semibold text-xs text-foreground">{a.name}</span>
                                  {isSelected && <Check className="h-3 w-3 text-primary" />}
                                </div>
                                <div className={`px-2 py-1.5 rounded-[7px] text-[11px] text-center truncate ${a.preview}`}>
                                  Active Module
                                </div>
                                <span className="text-[10px] text-muted-foreground mt-1.5 block text-center truncate">
                                  {a.sub}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* C. Module Hover Highlight */}
                      <div className="space-y-2.5 pt-2 border-t border-border/50">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <Eye className="h-3.5 w-3.5 text-primary" /> Module Hover Highlight
                          </label>
                          <span className="text-[11px] text-muted-foreground font-mono">
                            {sidebarHoverStyle === 'theme'
                              ? 'Theme Matched (Default)'
                              : sidebarHoverStyle === 'subtle'
                              ? 'Subtle Neutral'
                              : sidebarHoverStyle === 'bordered'
                              ? 'Left Accent Line'
                              : sidebarHoverStyle === 'glow'
                              ? 'Soft Glow'
                              : 'Custom Accent'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                          {SIDEBAR_HOVER_STYLE_OPTIONS.map((h) => {
                            const isSelected = sidebarHoverStyle === h.id;
                            return (
                              <div
                                key={h.id}
                                onClick={() => setSidebarHoverStyle(h.id)}
                                className={`p-2.5 border rounded-xl cursor-pointer text-left transition-all ${
                                  isSelected
                                    ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                                    : 'border-border/70 hover:border-border hover:bg-muted/30'
                                }`}
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-semibold text-xs text-foreground">{h.name}</span>
                                  {isSelected && <Check className="h-3 w-3 text-primary" />}
                                </div>
                                <span className="text-[10px] text-muted-foreground block line-clamp-2 leading-relaxed">
                                  {h.sub}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {sidebarHoverStyle === 'custom' && (
                          <div className="p-3 bg-muted/20 border border-border/70 rounded-xl space-y-2 animate-in fade-in">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-foreground">Custom Hover Accent Color</span>
                              <span className="text-xs font-mono text-muted-foreground">{sidebarHoverColor}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {['#4f46e5', '#2563eb', '#0d9488', '#059669', '#d97706', '#7c3aed', '#db2777', '#0284c7'].map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => setSidebarHoverColor(c)}
                                  className={`w-6 h-6 rounded-full border transition-transform ${
                                    sidebarHoverColor === c ? 'scale-110 ring-2 ring-primary ring-offset-2' : 'hover:scale-105'
                                  }`}
                                  style={{ backgroundColor: c }}
                                  title={c}
                                />
                              ))}
                              <input
                                type="color"
                                value={sidebarHoverColor}
                                onChange={(e) => setSidebarHoverColor(e.target.value)}
                                className="w-7 h-7 rounded border border-border cursor-pointer bg-transparent p-0.5"
                                title="Pick custom hover color"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* D. Icon Color & Panel Density Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/50">
                        {/* Icon Style */}
                        <div className="space-y-2">
                          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <Layers className="h-3.5 w-3.5 text-primary" /> Icon Color Style
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'themed' as SidebarIconStyle, label: 'Themed', sub: 'Matches theme' },
                              { id: 'semantic' as SidebarIconStyle, label: 'Semantic', sub: 'Category colors' },
                              { id: 'monochrome' as SidebarIconStyle, label: 'Minimal', sub: 'Neutral slate' },
                            ].map((ic) => {
                              const isSelected = sidebarIconStyle === ic.id;
                              return (
                                <div
                                  key={ic.id}
                                  onClick={() => setSidebarIconStyle(ic.id)}
                                  className={`p-2 border rounded-xl cursor-pointer text-center transition-all ${isSelected
                                      ? 'border-primary ring-1 ring-primary bg-primary/5'
                                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                                    }`}
                                >
                                  <span className="font-semibold text-xs block text-foreground">{ic.label}</span>
                                  <span className="text-[10px] text-muted-foreground block truncate">{ic.sub}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Width Preset */}
                        <div className="space-y-2">
                          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <Columns className="h-3.5 w-3.5 text-primary" /> Panel Width
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'compact' as const, label: 'Compact', px: '220px' },
                              { id: 'balanced' as const, label: 'Balanced', px: '250px' },
                              { id: 'spacious' as const, label: 'Spacious', px: '280px' },
                            ].map((w) => {
                              const isSelected = sidebarWidthPreset === w.id;
                              return (
                                <div
                                  key={w.id}
                                  onClick={() => setSidebarWidthPreset(w.id)}
                                  className={`p-2 border rounded-xl cursor-pointer text-center transition-all ${isSelected
                                      ? 'border-primary ring-1 ring-primary bg-primary/5'
                                      : 'border-border/70 hover:border-border hover:bg-muted/30'
                                    }`}
                                >
                                  <span className="font-semibold text-xs block text-foreground">{w.label}</span>
                                  <span className="text-[10px] text-muted-foreground font-mono block">{w.px}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Section Headers Toggle */}
                        <div className="space-y-2">
                          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <Eye className="h-3.5 w-3.5 text-primary" /> Section Headers
                          </label>
                          <div
                            onClick={() => setSidebarShowGroupLabels(!sidebarShowGroupLabels)}
                            className="p-2.5 border border-border/70 hover:border-border rounded-xl cursor-pointer flex items-center justify-between transition-all bg-muted/20"
                          >
                            <div>
                              <span className="text-xs font-medium text-foreground block">
                                {sidebarShowGroupLabels ? 'Visible' : 'Hidden'}
                              </span>
                              <span className="text-[10px] text-muted-foreground block">
                                {sidebarShowGroupLabels ? 'Category headers shown' : 'Minimalist flow'}
                              </span>
                            </div>
                            <div
                              className={`w-9 h-5 rounded-full transition-colors relative ${sidebarShowGroupLabels ? 'bg-primary' : 'bg-muted-foreground/30'
                                }`}
                            >
                              <div
                                className={`w-3.5 h-3.5 rounded-full bg-white transition-transform absolute top-0.75 left-0.75 ${sidebarShowGroupLabels ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. Page & Form Layouts Studio */}
                {settingsSubTab === 'layouts' && activeCompany && token && (
                  <LayoutCustomizationView
                    token={token}
                    companyId={activeCompany.id}
                    activeCompany={activeCompany}
                  />
                )}

                {/* 6. Sales Persons Management */}
                {settingsSubTab === 'sales_persons' && activeCompany && token && (
                  <SalesPersonsSettingsView
                    token={token}
                    companyId={activeCompany.id}
                  />
                )}
              </div>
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
                            {new Date(m.joinedAt).toLocaleDateString()}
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
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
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
                            placeholder="ramesh@akmillets.com"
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
                            {new Date(evt.occurred_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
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
                initialCreate={initialCreateTab === 'products'}
                isGstRegistered={gstProfile?.registration_type !== 'UNREGISTERED'}
              />
            )}

            {currentTab === 'customers' && activeCompany && token && (
              <CustomersView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'customers'}
              />
            )}

            {/* System Module: Invoices */}
            {currentTab === 'invoices' && activeCompany && token && (
              <InvoicesView
                token={token}
                companyId={activeCompany.id}
                companyName={activeCompany.displayName}
                baseCurrency={activeCompany.baseCurrency || '₹'}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'invoices'}
                isGstRegistered={gstProfile?.registration_type !== 'UNREGISTERED'}
                onOpenTemplateBuilder={() => navigateToTab('template-builder')}
              />
            )}

            {/* Phase 7 Module: Quotations & Estimates */}
            {currentTab === 'quotations' && activeCompany && token && (
              <QuotationsView
                token={token}
                companyId={activeCompany.id}
                companyName={activeCompany.displayName}
                baseCurrency={activeCompany.baseCurrency || '₹'}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'quotations'}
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
                initialCreate={initialCreateTab === 'payments'}
              />
            )}

            {/* Phase 8: Expenses */}
            {currentTab === 'expenses' && activeCompany && token && (
              <ExpensesView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'expenses'}
              />
            )}

            {/* Phase 8: Inventory & Stock */}
            {currentTab === 'inventory' && activeCompany && token && (
              <InventoryView
                token={token}
                companyId={activeCompany.id}
                initialCreate={initialCreateTab === 'inventory'}
              />
            )}

            {/* System Module: Accounts */}
            {currentTab === 'accounts' && activeCompany && token && (
              <AccountsView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
                initialCreate={initialCreateTab === 'accounts'}
              />
            )}

            {/* System Module: Orders */}
            {currentTab === 'orders' && activeCompany && token && (
              <OrdersView
                token={token}
                companyId={activeCompany.id}
                roles={roles}
                permissions={permissions}
                initialCreate={initialCreateTab === 'orders'}
              />
            )}

            {currentTab === 'vendors' && activeCompany && token && (
              <VendorsView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
              />
            )}

            {currentTab === 'tasks' && activeCompany && token && (
              <TasksView
                token={token}
                companyId={activeCompany.id}
                members={members}
                permissions={permissions}
              />
            )}

            {/* Phase 4: Custom Module Builder */}
            {currentTab === 'module-builder' && activeCompany && token && (
              <ModuleBuilderView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
              />
            )}

            {/* Phase 5: Custom Records & Shared Operations */}
            {currentTab === 'custom-records' && activeCompany && token && (
              <CustomRecordsView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
              />
            )}

            {/* Phase 6: Document Templates & PDF Engine */}
            {currentTab === 'template-builder' && activeCompany && token && (
              <TemplateBuilderView
                token={token}
                companyId={activeCompany.id}
                permissions={permissions}
              />
            )}

            {/* Phase 9: Workflow Automation Engine */}
            {currentTab === 'workflows' && activeCompany && token && (
              <WorkflowsView
                token={token}
                companyId={activeCompany.id}
                initialCreate={initialCreateTab === 'workflows'}
              />
            )}

            {/* Phase 9: Communications & Messaging Hub */}
            {currentTab === 'communications' && activeCompany && token && (
              <CommunicationsView
                token={token}
                companyId={activeCompany.id}
                initialCreate={initialCreateTab === 'communications'}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Sidebar Live Customization Modal */}
      <SidebarCustomizerModal
        open={showSidebarCustomizer}
        onClose={() => setShowSidebarCustomizer(false)}
        sidebarStyle={sidebarStyle}
        setSidebarStyle={setSidebarStyle}
        sidebarActiveStyle={sidebarActiveStyle}
        setSidebarActiveStyle={setSidebarActiveStyle}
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

      {/* Floating Toast Notification Stack (Green for Success, Red for Failure/Error) */}
      <div
        className="fixed top-5 right-5 z-[99999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const isSuccess = t.type === 'success';
          const isError = t.type === 'error';
          return (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl p-3.5 shadow-xl border flex items-start gap-3 transition-all animate-in slide-in-from-top-2 duration-200 ${isSuccess
                  ? 'bg-emerald-50 dark:bg-emerald-950/95 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                  : isError
                    ? 'bg-rose-50 dark:bg-rose-950/95 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                    : 'bg-card border-border text-foreground'
                }`}
            >
              {isSuccess && <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />}
              {isError && <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />}
              {!isSuccess && !isError && <Bell className="h-5 w-5 text-primary shrink-0 mt-0.5" />}
              <div className="flex-1 min-w-0 pr-1">
                <p className="text-sm font-semibold leading-tight">{t.message}</p>
                {t.description && <p className="text-xs opacity-90 mt-1 leading-normal">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-current opacity-60 hover:opacity-100 p-0.5 rounded transition-opacity"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
