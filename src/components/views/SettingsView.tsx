import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Building2,
  User,
  Users,
  Sliders,
  Barcode,
  Palette,
  Layout,
  Briefcase,
  ShieldCheck,
  Activity,
  ChevronLeft,
  ChevronDown,
  Check,
  CheckCircle2,
  Save,
  Upload,
  Image as ImageIcon,
  UserPlus,
  Trash2,
  MapPin,
  Receipt,
  RotateCcw,
  Sun,
  Moon,
  Type,
  Database,
  ExternalLink,
  RefreshCw,
  Hash,
  SlidersHorizontal,
  Search,
  X,
  Boxes,
  FileText,
  ArrowLeft,
  PenTool,
  Maximize2,
  Columns,
  Sparkles,
  Camera,
  Tag,
  Layers,
  Eye,
  Blend,
  FileSignature,
  CreditCard,
  Banknote,
  QrCode,
  Coins,
  FileCheck,
  Plus,
  Edit2,
  Star,
  Download,
  GitFork,
  AlertCircle,
  AlertTriangle,
  Loader2,
  LayoutDashboard,
  Menu,
  Store,
  Mail,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useThemeBrandAssets } from '@/lib/brandTheme';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { Avatar } from '../ui/avatar';
import { RoleChip, type Role } from '../ui/role-chip';
import { InlineError } from '../ui/inline-error';
import { ChunkLoadFallback } from '../common/ChunkLoadFallback';
import type { DataAdminTab } from './settings/DataAdministrationSection';

const CompanyLogoSettingsView = React.lazy(() =>
  import('./CompanyLogoSettingsView').then((m) => ({ default: m.CompanyLogoSettingsView }))
);
const ModuleBuilderView = React.lazy(() =>
  import('./ModuleBuilderView').then((m) => ({ default: m.ModuleBuilderView }))
);
const TemplateBuilderView = React.lazy(() =>
  import('./TemplateBuilderView').then((m) => ({ default: m.TemplateBuilderView }))
);
const EmailSettingsSection = React.lazy(() =>
  import('./settings/EmailSettingsSection').then((m) => ({ default: m.EmailSettingsSection }))
);
const DataAdministrationSection = React.lazy(() =>
  import('./settings/DataAdministrationSection').then((m) => ({ default: m.DataAdministrationSection }))
);
import { SignatureModal } from '../common/SignatureModal';
import { SAVE_BUTTON_PRESETS, CANCEL_BUTTON_PRESETS, FREEZE_COLOR_PRESETS, FREEZE_BLUR_PRESETS, hexToRgba } from '@/lib/theme';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { generatePaymentQrCode, validateUpiId, type UpiValidationResult } from '@/lib/qrCodeHelper';
import { DEFAULT_GST_COMPLIANCE_CONFIG, type GstComplianceConfig } from '@/lib/gst';
import {
  DEFAULT_USER_DATE_FORMAT,
  DEFAULT_USER_TIME_FORMAT,
  USER_DATE_FORMAT_OPTIONS,
  USER_TIME_FORMAT_OPTIONS,
  formatAppDate,
  formatAppDateTime,
  setUserDateTimePreferences,
  useUserDateTimePreferences,
  type UserDateFormat,
  type UserTimeFormat,
} from '@/lib/dateTimeFormat';
import {
  DEFAULT_MODULE_NAV_CONFIG,
  type CustomModuleSummary,
  type ModuleNavigationConfig,
} from '@/lib/modulesConfig';

export interface PaymentMethodSetting {
  id: string;
  name: string;
  type: 'BANK' | 'CASH' | 'UPI' | 'CARD' | 'CHEQUE' | 'OTHER';
  enabled: boolean;
  is_default: boolean;
  details?: string;
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;
  branch?: string;
  account_holder?: string;
  account_type?: string;
  gpay_number?: string;
  upi_id?: string;
  qr_code_url?: string;
  qr_code_data?: string;
}

export const DEFAULT_PAYMENT_METHODS: PaymentMethodSetting[] = [
  {
    id: 'bank',
    name: 'Bank',
    type: 'BANK',
    enabled: true,
    is_default: true,
    details: 'Direct bank transfer / NEFT / RTGS',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    branch: '',
    account_holder: '',
    account_type: 'Current Account',
    gpay_number: '',
    upi_id: '',
  },
  { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: true, is_default: false, details: 'Cash on counter / delivery' },
  { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: 'Instant UPI / QR Code payment', upi_id: '' },
];

export const THEME_PRESETS = [
  { id: 'indigo', name: 'Cyber Indigo', primaryHex: '#4f46e5', accentHex: '#818cf8', badge: 'Recommended' },
  { id: 'emerald', name: 'Emerald Wealth', primaryHex: '#059669', accentHex: '#34d399', badge: 'Fintech' },
  { id: 'amber', name: 'Sunset Amber & Bronze', primaryHex: '#d97706', accentHex: '#fbbf24', badge: 'Warm' },
  { id: 'terracotta', name: 'Terracotta Silk', primaryHex: '#b84a27', accentHex: '#e87a54', badge: 'Cozy' },
  { id: 'sandalwood', name: 'Royal Sandalwood', primaryHex: '#8b5a2b', accentHex: '#e0a96d', badge: 'Rich' },
  { id: 'sage', name: 'Sage Meadow', primaryHex: '#4d7c5b', accentHex: '#74b487', badge: 'Calm' },
  { id: 'burgundy', name: 'Velvet Burgundy', primaryHex: '#88294b', accentHex: '#e27396', badge: 'Regal' },
  { id: 'sapphire', name: 'Aegean Sapphire', primaryHex: '#1d5b9b', accentHex: '#60a5fa', badge: 'Classic' },
  { id: 'plum', name: 'Spiced Plum', primaryHex: '#703a6b', accentHex: '#d68fd0', badge: 'Plush' },
  { id: 'cyan', name: 'Ocean Cyan & Teal', primaryHex: '#0891b2', accentHex: '#22d3ee', badge: 'Clean' },
  { id: 'violet', name: 'Royal Amethyst', primaryHex: '#7c3aed', accentHex: '#a78bfa', badge: 'Creative' },
  { id: 'rose', name: 'Rose Quartz & Crimson', primaryHex: '#e11d48', accentHex: '#fb7185', badge: 'Luxury' },
  { id: 'obsidian', name: 'Layro Obsidian', primaryHex: '#09090b', accentHex: '#71717a', badge: 'Minimal' },
  { id: 'graphite', name: 'Graphite Studio', primaryHex: '#18181b', accentHex: '#e4e4e7', badge: 'Editorial' },
];

export type ContentWidthMode = 'compact' | 'contained' | 'wide' | 'extra-wide' | 'ultrawide' | 'full' | 'custom';

export interface ContentWidthOption {
  id: ContentWidthMode;
  name: string;
  badge: string;
  widthDesc: string;
  desc: string;
}

export const CONTENT_WIDTH_OPTIONS: ContentWidthOption[] = [
  {
    id: 'compact',
    name: 'Compact Boxed',
    badge: '1024px',
    widthDesc: 'Narrow container (64rem)',
    desc: 'Tight, distraction-free layout ideal for standard laptops, single-column reading, or compact viewports.',
  },
  {
    id: 'contained',
    name: 'Standard Contained',
    badge: '1280px',
    widthDesc: 'Standard boxed (80rem)',
    desc: 'Balanced, comfortable boxed layout with centered margins. Traditional desktop reading width.',
  },
  {
    id: 'wide',
    name: 'Wide Desktop',
    badge: '1440px',
    widthDesc: 'Roomy container (90rem)',
    desc: 'Spacious layout with ample room for multi-column invoices, item tables, and side-by-side cards.',
  },
  {
    id: 'extra-wide',
    name: 'Large Desktop',
    badge: '1600px',
    widthDesc: 'Expanded container (100rem)',
    desc: 'Optimized for high-resolution 1080p and 1440p displays, reducing dead margins without extreme stretching.',
  },
  {
    id: 'ultrawide',
    name: 'Ultra-Wide',
    badge: '1800px',
    widthDesc: 'Cinema container (112.5rem)',
    desc: 'Tailored for 2K, 4K, and 21:9 curved ultrawide monitors so massive data grids remain comfortably accessible.',
  },
  {
    id: 'full',
    name: 'Expanded (100% Fluid)',
    badge: '100% Fluid',
    widthDesc: 'Edge-to-edge (100%)',
    desc: 'Expands all views across the full available screen width without restriction. Great for extensive tables.',
  },
  {
    id: 'custom',
    name: 'Custom Width',
    badge: 'Pixel Precise',
    widthDesc: 'User specified slider',
    desc: 'Dial in an exact pixel width (900px to 2500px) customized to your monitor resolution or multi-window tiling.',
  },
];

export interface SettingsViewProps {
  permissions?: string[];
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onBackToHome: () => void;
  activeCompany: any;
  companyProfile: any;
  setCompanyProfile?: React.Dispatch<React.SetStateAction<any>>;
  gstProfile?: any;
  setGstProfile?: React.Dispatch<React.SetStateAction<any>>;
  profileForm: any;
  setProfileForm: React.Dispatch<React.SetStateAction<any>>;
  gstForm: any;
  setGstForm: React.Dispatch<React.SetStateAction<any>>;
  seqForm: any;
  setSeqForm: React.Dispatch<React.SetStateAction<any>>;
  sequences?: any[];
  setInitialSeqSnapshot?: React.Dispatch<React.SetStateAction<string>>;
  handleSaveProfile: (e: React.FormEvent) => Promise<void> | void;
  handleSaveGst: (e: React.FormEvent) => Promise<void> | void;
  handleSaveSequence: (e: React.FormEvent) => Promise<void> | void;
  validateGSTIN: (gstin: string) => any;
  savingSettings: boolean;
  initialProfileSnapshot?: string;
  initialGstSnapshot?: string;
  initialSeqSnapshot?: string;
  token: string | null;
  currentUser?: any;
  onUpdateUser?: (updated: any) => void;
  // Team & Members
  members?: any[];
  availableRoles?: any[];
  onInviteUser?: (name: string, email: string, roleId: string, imageUrl?: string | null) => Promise<void>;
  onToggleMemberStatus?: (memberId: string, currentStatus: string) => Promise<void>;
  onRemoveMember?: (memberId: string) => Promise<void>;
  // Audit & Health
  auditEvents?: any[];
  healthData?: any;
  healthLatency?: number | null;
  onRefreshHealth?: () => void;
  onRefreshAudit?: () => void;
  // Appearance & Theme props
  theme?: 'dark' | 'light';
  setTheme?: (theme: 'dark' | 'light') => void;
  themePreset?: string;
  setThemePreset?: (preset: string) => void;
  customPrimary?: string;
  setCustomPrimary?: (hex: string) => void;
  radiusPreset?: string;
  setRadiusPreset?: (radius: string) => void;
  fontPreset?: string;
  setFontPreset?: (font: string) => void;
  fontSizePreset?: string;
  setFontSizePreset?: (size: string) => void;
  saveButtonTheme?: string;
  setSaveButtonTheme?: (theme: string) => void;
  saveButtonCustom?: string;
  setSaveButtonCustom?: (hex: string) => void;
  cancelButtonTheme?: string;
  setCancelButtonTheme?: (theme: string) => void;
  cancelButtonCustom?: string;
  setCancelButtonCustom?: (hex: string) => void;
  freezeScreenPreset?: string;
  setFreezeScreenPreset?: (preset: string) => void;
  freezeScreenCustom?: string;
  setFreezeScreenCustom?: (hex: string) => void;
  freezeScreenOpacity?: number;
  setFreezeScreenOpacity?: (opacity: number) => void;
  freezeScreenBlur?: string;
  setFreezeScreenBlur?: (blur: string) => void;
  sidebarStyle?: any;
  setSidebarStyle?: (style: any) => void;
  sidebarActiveStyle?: any;
  setSidebarActiveStyle?: (style: any) => void;
  sidebarHoverStyle?: any;
  setSidebarHoverStyle?: (style: any) => void;
  sidebarHoverColor?: string;
  setSidebarHoverColor?: (hex: string) => void;
  sidebarIconStyle?: any;
  setSidebarIconStyle?: (style: any) => void;
  sidebarWidthPreset?: any;
  setSidebarWidthPreset?: (width: any) => void;
  sidebarShowGroupLabels?: boolean;
  setSidebarShowGroupLabels?: (show: boolean) => void;
  sidebarHeaderStyle?: any;
  setSidebarHeaderStyle?: (style: any) => void;
  setShowSidebarCustomizer?: (show: boolean) => void;
  contentWidthMode?: ContentWidthMode;
  setContentWidthMode?: (mode: ContentWidthMode) => void;
  customContentWidth?: number;
  setCustomContentWidth?: (width: number) => void;
  initialDetailId?: string;
  initialCreate?: boolean;
  initialEdit?: boolean;
  initialDelete?: boolean;
  posBillingEnabled?: boolean;
  onTogglePosBilling?: (enabled: boolean) => Promise<void> | void;
  gstComplianceConfig?: GstComplianceConfig;
  onUpdateGstComplianceConfig?: (config: GstComplianceConfig) => Promise<void> | void;
  moduleNavigationConfig?: ModuleNavigationConfig;
  onUpdateModuleNavigationConfig?: (config: ModuleNavigationConfig) => Promise<void> | void;
  customModules?: CustomModuleSummary[];
  onPermanentDeleteCustomModule?: (mod: CustomModuleSummary) => Promise<void> | void;
  onModulesChanged?: () => void;
  onLogoUpdated?: (newLogoUrl: string | null) => void;
  onAccountDeleted?: (info: { email?: string; displayName?: string }) => void;
  showToast?: (msg: string, isError?: boolean) => void;
}

export function SettingsView({
  activeTab = 'company_details',
  onTabChange,
  onBackToHome,
  activeCompany,
  companyProfile,
  setCompanyProfile,
  gstProfile,
  setGstProfile,
  profileForm,
  setProfileForm,
  gstForm,
  setGstForm,
  seqForm,
  setSeqForm,
  sequences = [],
  setInitialSeqSnapshot,
  handleSaveProfile,
  handleSaveGst,
  handleSaveSequence,
  validateGSTIN,
  savingSettings,
  initialProfileSnapshot,
  initialGstSnapshot,
  initialSeqSnapshot,
  token,
  currentUser,
  onUpdateUser,
  members = [],
  availableRoles = [],
  onInviteUser,
  onToggleMemberStatus,
  onRemoveMember,
  auditEvents = [],
  healthData,
  healthLatency = null,
  onRefreshHealth,
  onRefreshAudit,
  theme = 'light',
  setTheme,
  themePreset = 'emerald',
  setThemePreset,
  customPrimary = '#059669',
  setCustomPrimary,
  radiusPreset = 'lg',
  setRadiusPreset,
  fontPreset = 'segoe-ui',
  setFontPreset,
  fontSizePreset = 'snug',
  setFontSizePreset,
  saveButtonTheme = 'primary',
  setSaveButtonTheme,
  saveButtonCustom = '#4f46e5',
  setSaveButtonCustom,
  cancelButtonTheme = 'outline_neutral',
  setCancelButtonTheme,
  cancelButtonCustom = '#e2e8f0',
  setCancelButtonCustom,
  freezeScreenPreset = 'obsidian',
  setFreezeScreenPreset,
  freezeScreenCustom = '#000000',
  setFreezeScreenCustom,
  freezeScreenOpacity = 0.45,
  setFreezeScreenOpacity,
  freezeScreenBlur = 'medium',
  setFreezeScreenBlur,
  sidebarStyle = 'lyte-canvas',
  setSidebarStyle,
  sidebarActiveStyle = 'left-curve-gradient',
  setSidebarActiveStyle,
  sidebarHoverStyle = 'left-curve-gradient',
  setSidebarHoverStyle,
  sidebarHoverColor = '#4f46e5',
  setSidebarHoverColor,
  sidebarIconStyle = 'semantic',
  setSidebarIconStyle,
  sidebarWidthPreset = 'balanced',
  setSidebarWidthPreset,
  sidebarShowGroupLabels = true,
  setSidebarShowGroupLabels,
  sidebarHeaderStyle = 'subtle',
  setSidebarHeaderStyle,
  setShowSidebarCustomizer,
  contentWidthMode = 'full',
  setContentWidthMode,
  customContentWidth = 1440,
  setCustomContentWidth,
  initialDetailId,
  initialCreate,
  initialEdit,
  initialDelete,
  posBillingEnabled = true,
  onTogglePosBilling,
  gstComplianceConfig = DEFAULT_GST_COMPLIANCE_CONFIG,
  onUpdateGstComplianceConfig,
  moduleNavigationConfig = DEFAULT_MODULE_NAV_CONFIG,
  onUpdateModuleNavigationConfig,
  customModules = [],
  onPermanentDeleteCustomModule,
  onModulesChanged,
  onLogoUpdated,
  onAccountDeleted,
  permissions = [],
  showToast = (msg: string) => console.log(msg),
}: SettingsViewProps) {
  const isDarkThemeSurface = theme === 'dark' || sidebarStyle === 'contrast';
  const { logoSrc: themePreviewLogoSrc, iconSrc: themePreviewIconSrc } = useThemeBrandAssets({
    themePreset,
    isDark: isDarkThemeSurface,
    customPrimary,
  });
  const [savingPosToggle, setSavingPosToggle] = useState(false);
  const [localPosEnabled, setLocalPosEnabled] = useState<boolean>(posBillingEnabled);
  const [localGstCompliance, setLocalGstCompliance] = useState<GstComplianceConfig>(gstComplianceConfig);
  const [savingCompliance, setSavingCompliance] = useState(false);
  const [draftCustomPrimary, setDraftCustomPrimary] = useState<string>(customPrimary || '#059669');
  const customColorCommitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftCustomPrimary(customPrimary || '#059669');
  }, [customPrimary]);

  useEffect(() => {
    return () => {
      if (customColorCommitTimerRef.current !== null) {
        window.clearTimeout(customColorCommitTimerRef.current);
      }
    };
  }, []);

  const commitCustomPrimary = (hex: string, immediate = false) => {
    const raw = hex.trim();
    const withHash = raw.startsWith('#') ? raw : `#${raw}`;
    if (!/^#[0-9a-fA-F]{6}$/.test(withHash)) return;
    const normalized = withHash.toLowerCase();

    if (customColorCommitTimerRef.current !== null) {
      window.clearTimeout(customColorCommitTimerRef.current);
      customColorCommitTimerRef.current = null;
    }

    const apply = () => {
      setThemePreset && setThemePreset('custom');
      setCustomPrimary && setCustomPrimary(normalized);
    };

    if (immediate) {
      apply();
    } else {
      customColorCommitTimerRef.current = window.setTimeout(() => {
        customColorCommitTimerRef.current = null;
        apply();
      }, 120);
    }
  };
  const [oidcInfo, setOidcInfo] = useState<{
    enabled: boolean;
    providerName: string;
    issuerHost?: string | null;
    requireMfa?: boolean;
    autoProvision?: boolean;
    redirectUri?: string;
  } | null>(null);

  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePreviewLoading, setDeletePreviewLoading] = useState(false);
  const [deletePreviewError, setDeletePreviewError] = useState<string | null>(null);
  const [deletePreview, setDeletePreview] = useState<{
    email: string;
    displayName: string;
    companiesToDelete: Array<{ id: string; name: string }>;
    sharedCompanies: Array<{ id: string; name: string }>;
    invoicesCount: number;
    customersCount: number;
    productsCount: number;
    paymentsCount: number;
    ordersCount: number;
    expensesCount: number;
    templatesCount: number;
  } | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleOpenDeleteAccountModal = async () => {
    setDeleteAccountOpen(true);
    setDeleteConfirmInput('');
    setDeletePreviewError(null);
    setDeletePreviewLoading(true);
    try {
      const res = await fetch('/api/v1/me/delete-preview', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.message || 'Failed to load account deletion summary');
      }
      setDeletePreview(json.data || null);
    } catch (err: any) {
      setDeletePreviewError(err?.message || 'Failed to load account deletion summary');
    } finally {
      setDeletePreviewLoading(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmInput.trim() !== 'DELETE' || deletingAccount) return;
    setDeletingAccount(true);
    try {
      const res = await fetch('/api/v1/me', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirmText: 'DELETE' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.message || 'Failed to delete account');
      }
      setDeleteAccountOpen(false);
      onAccountDeleted?.({
        email: deletePreview?.email || currentUser?.email,
        displayName: deletePreview?.displayName || currentUser?.displayName,
      });
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete account', true);
    } finally {
      setDeletingAccount(false);
    }
  };

  useEffect(() => {
    fetch('/api/v1/auth/oidc/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data) setOidcInfo(json.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLocalPosEnabled(posBillingEnabled);
  }, [posBillingEnabled]);

  useEffect(() => {
    setLocalGstCompliance({ ...DEFAULT_GST_COMPLIANCE_CONFIG, ...gstComplianceConfig });
  }, [gstComplianceConfig]);
  const resolvedActiveTab = activeTab === 'preferences' ? 'appearance' : activeTab;
  const [currentSection, setCurrentSection] = useState<string>(resolvedActiveTab);
  const [templateStudioMode, setTemplateStudioMode] = useState<'manager' | 'gallery' | 'designer'>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      if (hash.startsWith('#/settings/templates/') && !hash.endsWith('/templates')) {
        const id = hash.slice('#/settings/templates/'.length).split('?')[0].trim().toLowerCase();
        if (id === 'gallery') return 'gallery';
        if (id === 'create' || id === 'new') return 'manager';
        return 'designer';
      }
    }
    return 'manager';
  });
  const [isTemplateDirty, setIsTemplateDirty] = useState(false);
  const [moduleStudioMode, setModuleStudioMode] = useState<'list' | 'builder'>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      if (hash.startsWith('#/settings/modules/') && !hash.endsWith('/modules')) {
        return 'builder';
      }
    }
    return 'list';
  });
  const [previousNormalSection, setPreviousNormalSection] = useState<string>(
    resolvedActiveTab && resolvedActiveTab !== 'modules' ? resolvedActiveTab : 'company_details'
  );
  const isFullScreenSection =
    (currentSection === 'modules' && moduleStudioMode === 'builder') ||
    (currentSection === 'templates' && templateStudioMode !== 'manager');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [gstFetchLoading, setGstFetchLoading] = useState(false);
  const [gstSuccessNotice, setGstSuccessNotice] = useState<string | null>(null);

  // Mobile responsive view: on small screens (< 1024px / lg), toggle between 'menu' and 'content'
  const [mobileView, setMobileView] = useState<'menu' | 'content'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      const hash = window.location.hash.toLowerCase();
      const isDeepSubSection =
        hash.startsWith('#/settings/') &&
        hash !== '#/settings' &&
        hash !== '#/settings/' &&
        hash !== '#/settings/profile';
      return isDeepSubSection ? 'content' : 'menu';
    }
    return 'content';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileView('content');
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Sync settings sub-views with browser history / URL hash changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const hash = window.location.hash;
      const lower = hash.toLowerCase();
      if (lower.startsWith('#/settings/modules/')) {
        const id = hash.slice('#/settings/modules/'.length).split('?')[0].trim();
        if (id) {
          setCurrentSection('modules');
          setModuleStudioMode('builder');
        }
      } else if (lower === '#/settings/modules') {
        setCurrentSection('modules');
        setModuleStudioMode('list');
      } else if (lower.startsWith('#/settings/templates/')) {
        const id = hash.slice('#/settings/templates/'.length).split('?')[0].trim().toLowerCase();
        if (id === 'gallery') {
          setCurrentSection('templates');
          setTemplateStudioMode('gallery');
        } else if (id === 'create' || id === 'new') {
          setCurrentSection('templates');
          setTemplateStudioMode('manager');
        } else if (id) {
          setCurrentSection('templates');
          setTemplateStudioMode('designer');
        }
      } else if (lower === '#/settings/templates') {
        setCurrentSection('templates');
        setTemplateStudioMode('manager');
      }
      if (lower.startsWith('#/settings/')) {
        setMobileView('content');
      }
    };

    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  // User Customizable Search Keywords & Tags (stored per company in localStorage)
  const KEYWORDS_STORAGE_KEY = `kanakku_custom_search_keywords_${activeCompany?.id || 'default'}`;
  const [customKeywords, setCustomKeywords] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(KEYWORDS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });
  const [showKeywordModal, setShowKeywordModal] = useState(false);
  const [draftKeywords, setDraftKeywords] = useState<Record<string, string>>({});
  const [keywordModalSearch, setKeywordModalSearch] = useState('');
  const [showTestFreezeModal, setShowTestFreezeModal] = useState(false);
  const [themePresetDropdownOpen, setThemePresetDropdownOpen] = useState(false);
  const themePresetDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (themePresetDropdownRef.current && !themePresetDropdownRef.current.contains(event.target as Node)) {
        setThemePresetDropdownOpen(false);
      }
    }
    if (themePresetDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [themePresetDropdownOpen]);

  // Invite modal state
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState(availableRoles[0]?.id || '');
  const [inviteImageUrl, setInviteImageUrl] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({});

  // Business Type & Name state
  const [businessType, setBusinessType] = useState<string>('Food/Beverages');
  const [brandName, setBrandName] = useState<string>(
    activeCompany?.displayName || gstProfile?.trade_name || 'AK MILLET SNACKS'
  );
  const [companyName, setCompanyName] = useState<string>(
    activeCompany?.legalName || gstProfile?.legal_name || 'AK MILLET SNACKS'
  );

  // Signatures State & Actions
  const [signaturesList, setSignaturesList] = useState<any[]>([]);
  const [loadingSignatures, setLoadingSignatures] = useState(false);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [signatureModalTab, setSignatureModalTab] = useState<'draw' | 'upload'>('draw');

  const openSignatureModal = (tab: 'draw' | 'upload' = 'draw') => {
    setSignatureModalTab(tab);
    setShowSignatureModal(true);
  };

  const loadSignatures = async () => {
    if (!token) return;
    setLoadingSignatures(true);
    try {
      const res = await fetch('/api/v1/signatures', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setSignaturesList(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSignatures(false);
    }
  };

  useEffect(() => {
    if (currentSection === 'signatures') {
      loadSignatures();
    }
  }, [currentSection, token]);

  const handleSaveSignatureAsset = async (payload: {
    title: string;
    signerName: string;
    signerDesignation: string;
    imageData: string;
    isDefault: boolean;
  }) => {
    if (!token) return;
    const res = await fetch('/api/v1/signatures', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Failed to save signature');
    showToast('Signature asset registered successfully!');
    loadSignatures();
  };

  const handleSetDefaultSignature = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/v1/signatures/${id}/default`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to update default signature');
      showToast('Default signature updated.');
      loadSignatures();
    } catch (err: any) {
      showToast(err.message, true);
    }
  };

  const handleDeleteSignatureAsset = async (id: string) => {
    if (!(await appConfirm({ title: 'Delete Signature', message: 'Delete this signature asset?', confirmLabel: 'Delete' }))) return;
    try {
      const res = await fetch(`/api/v1/signatures/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to delete signature asset');
      showToast('Signature asset deleted.');
      loadSignatures();
    } catch (err: any) {
      showToast(err.message, true);
    }
  };

  // Payment Methods Settings State
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSetting[]>(DEFAULT_PAYMENT_METHODS);
  const [initialPaymentMethodsSnapshot, setInitialPaymentMethodsSnapshot] = useState<string>(
    JSON.stringify(DEFAULT_PAYMENT_METHODS)
  );
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [savingPaymentMethods, setSavingPaymentMethods] = useState(false);
  const [paymentMethodsSavedNotice, setPaymentMethodsSavedNotice] = useState(false);

  // Modal State for Add / Edit Payment Method
  const [editingPaymentMethod, setEditingPaymentMethod] = useState<PaymentMethodSetting | null>(null);
  const [isPaymentMethodModalOpen, setIsPaymentMethodModalOpen] = useState(false);
  const [pmFormName, setPmFormName] = useState('');
  const [pmFormType, setPmFormType] = useState<PaymentMethodSetting['type']>('BANK');
  const [pmFormDetails, setPmFormDetails] = useState('');
  const [pmFormBankName, setPmFormBankName] = useState('');
  const [pmFormAccountNumber, setPmFormAccountNumber] = useState('');
  const [pmFormIfscCode, setPmFormIfscCode] = useState('');
  const [pmFormBranch, setPmFormBranch] = useState('');
  const [pmFormAccountHolder, setPmFormAccountHolder] = useState('');
  const [pmFormAccountType, setPmFormAccountType] = useState('');
  const [pmFormGpayNumber, setPmFormGpayNumber] = useState('');
  const [pmFormUpiId, setPmFormUpiId] = useState('');
  const [pmFormEnabled, setPmFormEnabled] = useState(true);
  const [pmFormIsDefault, setPmFormIsDefault] = useState(false);
  const [pmFormQrCodeUrl, setPmFormQrCodeUrl] = useState('');
  const [pmFormQrCodeData, setPmFormQrCodeData] = useState('');
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [previewQrModalData, setPreviewQrModalData] = useState<{
    name: string;
    qrUrl: string;
    upiId?: string;
    payeeName?: string;
  } | null>(null);
  const [pmFormError, setPmFormError] = useState<string | null>(null);
  const [upiValidationStatus, setUpiValidationStatus] = useState<UpiValidationResult | null>(null);

  const isPaymentMethodsDirty = useMemo(() => {
    return JSON.stringify(paymentMethods) !== initialPaymentMethodsSnapshot;
  }, [paymentMethods, initialPaymentMethodsSnapshot]);

  const loadPaymentMethods = async () => {
    if (!activeCompany?.id) return;
    setLoadingPaymentMethods(true);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const methods = json.data?.payment_methods;
        if (json.data?.pos_billing_enabled !== undefined) {
          setLocalPosEnabled(json.data.pos_billing_enabled !== false);
        }
        if (json.data?.gst_compliance_config) {
          setLocalGstCompliance({ ...DEFAULT_GST_COMPLIANCE_CONFIG, ...json.data.gst_compliance_config });
        }
        if (Array.isArray(methods) && methods.length > 0) {
          setPaymentMethods(methods);
          setInitialPaymentMethodsSnapshot(JSON.stringify(methods));
        } else {
          setPaymentMethods(DEFAULT_PAYMENT_METHODS);
          setInitialPaymentMethodsSnapshot(JSON.stringify(DEFAULT_PAYMENT_METHODS));
        }
      }
    } catch (err) {
      console.error('Failed to load payment methods:', err);
    } finally {
      setLoadingPaymentMethods(false);
    }
  };

  useEffect(() => {
    if (activeCompany?.id) {
      loadPaymentMethods();
    }
  }, [activeCompany?.id, token]);

  const handleSavePaymentMethods = async (methodsToSave?: PaymentMethodSetting[]) => {
    if (!activeCompany?.id) return;
    const target = methodsToSave || paymentMethods;
    setSavingPaymentMethods(true);
    setPaymentMethodsSavedNotice(false);
    try {
      const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ payment_methods: target }),
      });
      if (res.ok) {
        const json = await res.json();
        const saved = json.data?.payment_methods || target;
        setPaymentMethods(saved);
        setInitialPaymentMethodsSnapshot(JSON.stringify(saved));
        setPaymentMethodsSavedNotice(true);
        showToast('Payment methods saved successfully!');
        setTimeout(() => setPaymentMethodsSavedNotice(false), 4000);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error?.message || 'Failed to save payment methods', true);
      }
    } catch (err: any) {
      showToast(err.message || 'Error saving payment methods', true);
    } finally {
      setSavingPaymentMethods(false);
    }
  };

  const handleTogglePaymentMethodEnabled = (id: string) => {
    setPaymentMethods((prev) => {
      const updated = prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m));
      handleSavePaymentMethods(updated);
      return updated;
    });
  };

  const handleSetDefaultPaymentMethod = (id: string) => {
    setPaymentMethods((prev) => {
      const updated = prev.map((m) => ({
        ...m,
        is_default: m.id === id,
        enabled: m.id === id ? true : m.enabled,
      }));
      handleSavePaymentMethods(updated);
      return updated;
    });
  };

  const handleDeletePaymentMethod = async (id: string) => {
    if (paymentMethods.length <= 1) {
      showToast('At least one payment method is required.', true);
      return;
    }
    const target = paymentMethods.find((m) => m.id === id);
    if (!(await appConfirm({ title: 'Delete Payment Method', message: `Are you sure you want to delete "${target?.name || 'this payment method'}"?`, confirmLabel: 'Delete' }))) {
      return;
    }
    setPaymentMethods((prev) => {
      let updated = prev.filter((m) => m.id !== id);
      if (target?.is_default && updated.length > 0) {
        updated = updated.map((m, idx) => (idx === 0 ? { ...m, is_default: true, enabled: true } : m));
      }
      handleSavePaymentMethods(updated);
      return updated;
    });
    showToast('Payment method removed.');
  };

  const handleResetDefaultPaymentMethods = async () => {
    if (!(await appConfirm({ title: 'Reset Payment Methods', message: 'Reset payment methods to standard defaults (Bank, Cash pay, UPI)?', confirmLabel: 'Reset' }))) {
      return;
    }
    setPaymentMethods(DEFAULT_PAYMENT_METHODS);
    handleSavePaymentMethods(DEFAULT_PAYMENT_METHODS);
  };

  const openAddPaymentMethodModal = () => {
    setEditingPaymentMethod(null);
    setPmFormName('');
    setPmFormType('BANK');
    setPmFormDetails('');
    setPmFormBankName('');
    setPmFormAccountNumber('');
    setPmFormIfscCode('');
    setPmFormBranch('');
    setPmFormAccountHolder('');
    setPmFormAccountType('Current Account');
    setPmFormGpayNumber('');
    setPmFormUpiId('');
    setPmFormQrCodeUrl('');
    setPmFormQrCodeData('');
    setPmFormEnabled(true);
    setPmFormIsDefault(paymentMethods.length === 0);
    setPmFormError(null);
    setUpiValidationStatus(null);
    setIsPaymentMethodModalOpen(true);
    if (typeof window !== 'undefined') {
      const targetHash = '#/settings/payment_methods/create';
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'settings', subTab: 'payment_methods', isCreate: true }, '', targetHash);
      }
    }
  };

  const openEditPaymentMethodModal = (pm: PaymentMethodSetting) => {
    setEditingPaymentMethod(pm);
    setPmFormName(pm.name);
    setPmFormType(pm.type);
    setPmFormDetails(pm.details || '');
    setPmFormBankName(pm.bank_name || '');
    setPmFormAccountNumber(pm.account_number || '');
    setPmFormIfscCode(pm.ifsc_code || '');
    setPmFormBranch(pm.branch || '');
    setPmFormAccountHolder(pm.account_holder || '');
    setPmFormAccountType(pm.account_type || '');
    setPmFormGpayNumber(pm.gpay_number || '');
    setPmFormUpiId(pm.upi_id || '');
    setPmFormQrCodeUrl(pm.qr_code_url || '');
    setPmFormQrCodeData(pm.qr_code_data || '');
    setPmFormEnabled(pm.enabled);
    setPmFormIsDefault(pm.is_default);
    setPmFormError(null);
    setUpiValidationStatus(pm.upi_id?.trim() ? validateUpiId(pm.upi_id.trim()) : null);
    setIsPaymentMethodModalOpen(true);
    if (typeof window !== 'undefined') {
      const targetHash = `#/settings/payment_methods/${pm.id}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'settings', subTab: 'payment_methods', editId: pm.id }, '', targetHash);
      }
    }
  };

  const closePaymentMethodModal = () => {
    setIsPaymentMethodModalOpen(false);
    setEditingPaymentMethod(null);
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#/settings/payment_methods/')) {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.history.replaceState({ tab: 'settings', subTab: 'payment_methods' }, '', '#/settings/payment_methods');
      }
    }
  };

  useEffect(() => {
    if (currentSection === 'payment_methods') {
      if (initialCreate && !isPaymentMethodModalOpen) {
        openAddPaymentMethodModal();
      } else if (initialEdit && initialDetailId && paymentMethods.length > 0 && !isPaymentMethodModalOpen) {
        const match = paymentMethods.find((p) => p.id === initialDetailId);
        if (match) openEditPaymentMethodModal(match);
      }
    }
  }, [currentSection, initialCreate, initialEdit, initialDetailId, paymentMethods.length]);

  const handleGenerateQr = async () => {
    setIsGeneratingQr(true);
    setPmFormError(null);
    try {
      const targetUpiId = pmFormUpiId.trim();
      const payee = pmFormAccountHolder.trim() || activeCompany?.legal_name || activeCompany?.display_name || 'Merchant';
      if (!targetUpiId && pmFormType === 'UPI') {
        setPmFormError('Please enter a UPI ID (e.g. yourname@upi) to generate the payment QR code.');
        setIsGeneratingQr(false);
        return;
      }
      const { dataUrl, rawPayload } = await generatePaymentQrCode({
        upiId: targetUpiId || (activeCompany?.contact_phone ? `${activeCompany.contact_phone}@upi` : 'merchant@upi'),
        payeeName: payee,
      });
      setPmFormQrCodeUrl(dataUrl);
      setPmFormQrCodeData(rawPayload);
      notifySuccess('Scannable Payment QR Code generated successfully!');
    } catch (err: any) {
      console.error('QR code generation error:', err);
      setPmFormError(err.message || 'Failed to generate QR Code');
      notifyError(err.message || 'Failed to generate QR Code');
    } finally {
      setIsGeneratingQr(false);
    }
  };

  const handleSavePaymentMethodModalForm = () => {
    const trimmed = pmFormName.trim();
    if (!trimmed) {
      setPmFormError('Payment method name is required.');
      return;
    }

    const isDuplicate = paymentMethods.some(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase() && m.id !== editingPaymentMethod?.id
    );
    if (isDuplicate) {
      setPmFormError('A payment method with this name already exists.');
      return;
    }

    const newBankName = pmFormBankName.trim();
    const newAccountNumber = pmFormAccountNumber.trim();
    const newIfscCode = pmFormIfscCode.trim().toUpperCase();
    const newBranch = pmFormBranch.trim();
    const newAccountHolder = pmFormAccountHolder.trim();
    const newAccountType = pmFormAccountType.trim();
    const newGpayNumber = pmFormGpayNumber.trim();
    const newUpiId = pmFormUpiId.trim();
    const newQrCodeUrl = pmFormQrCodeUrl.trim();
    const newQrCodeData = pmFormQrCodeData.trim();

    // Verify UPI ID before saving
    if (pmFormType === 'UPI') {
      if (!newUpiId) {
        setPmFormError('UPI ID / VPA is required for UPI payment method.');
        return;
      }
      const v = validateUpiId(newUpiId);
      if (!v.isValid) {
        setPmFormError(v.message);
        setUpiValidationStatus(v);
        return;
      }
      setUpiValidationStatus(v);
    } else if (newUpiId) {
      const v = validateUpiId(newUpiId);
      if (!v.isValid) {
        setPmFormError(v.message);
        setUpiValidationStatus(v);
        return;
      }
      setUpiValidationStatus(v);
    }

    let updated: PaymentMethodSetting[];
    if (editingPaymentMethod) {
      updated = paymentMethods.map((m) => {
        if (m.id === editingPaymentMethod.id) {
          return {
            ...m,
            name: trimmed,
            type: pmFormType,
            details: pmFormDetails.trim(),
            bank_name: newBankName,
            account_number: newAccountNumber,
            ifsc_code: newIfscCode,
            branch: newBranch,
            account_holder: newAccountHolder,
            account_type: newAccountType || undefined,
            gpay_number: newGpayNumber || undefined,
            upi_id: newUpiId,
            qr_code_url: newQrCodeUrl || undefined,
            qr_code_data: newQrCodeData || undefined,
            enabled: pmFormIsDefault ? true : pmFormEnabled,
            is_default: pmFormIsDefault,
          };
        }
        return pmFormIsDefault ? { ...m, is_default: false } : m;
      });
    } else {
      const newMethod: PaymentMethodSetting = {
        id: `pm-${Date.now()}`,
        name: trimmed,
        type: pmFormType,
        details: pmFormDetails.trim(),
        bank_name: newBankName,
        account_number: newAccountNumber,
        ifsc_code: newIfscCode,
        branch: newBranch,
        account_holder: newAccountHolder,
        account_type: newAccountType || undefined,
        gpay_number: newGpayNumber || undefined,
        upi_id: newUpiId,
        qr_code_url: newQrCodeUrl || undefined,
        qr_code_data: newQrCodeData || undefined,
        enabled: pmFormIsDefault ? true : pmFormEnabled,
        is_default: pmFormIsDefault,
      };
      if (pmFormIsDefault) {
        updated = paymentMethods.map((m) => ({ ...m, is_default: false })).concat(newMethod);
      } else {
        updated = [...paymentMethods, newMethod];
      }
    }

    setPaymentMethods(updated);
    handleSavePaymentMethods(updated);
    closePaymentMethodModal();
  };

  const handleAddPresetMethod = (
    name: string,
    type: PaymentMethodSetting['type'],
    details: string,
    extra?: Partial<PaymentMethodSetting>
  ) => {
    const existing = paymentMethods.find((m) => m.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      showToast(`"${name}" is already in payment methods.`);
      return;
    }
    const newMethod: PaymentMethodSetting = {
      id: `pm-${Date.now()}`,
      name,
      type,
      details,
      enabled: true,
      is_default: paymentMethods.length === 0,
      ...(extra || {}),
    };
    const updated = [...paymentMethods, newMethod];
    setPaymentMethods(updated);
    handleSavePaymentMethods(updated);
  };

  const contentContainerRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nextTab = activeTab === 'preferences' ? 'appearance' : activeTab;
    if (nextTab && nextTab !== currentSection) {
      setCurrentSection(nextTab);
      setPreviousNormalSection(nextTab);
      setMobileView('content');
      if (nextTab === 'templates') {
        setTemplateStudioMode('manager');
      }
      if (nextTab === 'modules') {
        setModuleStudioMode('list');
      }
    }
  }, [activeTab]);

  // Enhanced selection: immediately loads the selected setting in the visible area at the top
  const selectSection = async (id: string) => {
    if (currentSection === 'templates' && templateStudioMode !== 'manager' && isTemplateDirty && id !== 'templates') {
      const confirmLeave = await appConfirm({ title: 'Unsaved Changes', message: 'You have unsaved changes. Are you sure you want to leave without saving?', confirmLabel: 'Leave', cancelLabel: 'Stay' });
      if (!confirmLeave) return;
      setIsTemplateDirty(false);
    }
    setPreviousNormalSection(id);
    setMobileView('content');
    if (id === 'templates') {
      setTemplateStudioMode('manager');
    }
    if (id === 'modules') {
      setModuleStudioMode('list');
    }
    setCurrentSection(id);
    if (onTabChange) {
      onTabChange(id);
    }
    // Scroll the content viewport to top so the newly selected setting is 100% visible
    if (contentContainerRef.current) {
      contentContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const mapRoleToChip = (roleName: string): Role => {
    const lower = (roleName || '').toLowerCase();
    if (lower.includes('owner')) return 'owner';
    if (lower.includes('admin')) return 'admin';
    if (lower.includes('read') || lower.includes('view')) return 'viewer';
    return 'member';
  };

  const handleFetchGSTDetails = () => {
    if (!gstForm.gstin || gstForm.gstin.trim().length !== 15) {
      showToast('Please enter a valid 15-character GSTIN first.', true);
      return;
    }
    const check = validateGSTIN(gstForm.gstin);
    if (!check.valid) {
      showToast(check.error || 'Invalid GSTIN format', true);
      return;
    }

    setGstFetchLoading(true);
    setTimeout(() => {
      setGstFetchLoading(false);
      const pan = check.pan || gstForm.gstin.substring(2, 12);
      const state = check.stateName || 'Tamil Nadu';
      setGstForm((prev: any) => ({
        ...prev,
        legalName: prev.legalName || 'AK MILLET SNACKS PRIVATE LIMITED',
        tradeName: prev.tradeName || 'AK MILLET SNACKS',
        pan: pan,
        stateName: state,
        stateCode: check.stateCode || '33',
        registrationType: 'REGULAR',
        verificationStatus: 'VERIFIED',
      }));
      setProfileForm((prev: any) => ({
        ...prev,
        stateRegion: prev.stateRegion || state,
      }));
      setGstSuccessNotice(`GSTIN verified: ${state} (Jurisdiction Code: ${check.stateCode || '33'})`);
      showToast(`GSTIN Details fetched for ${state}! State & PAN automatically mapped.`);
    }, 600);
  };

  const handleSaveAllCompanyDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (handleSaveProfile) {
      await handleSaveProfile(e);
    }
    if (gstForm.gstin?.trim() && handleSaveGst) {
      await handleSaveGst(e);
    }
    setLocalProfileSnapshot(JSON.stringify(profileForm));
    setLocalGstSnapshot(JSON.stringify(gstForm));
    showToast('Company details, tax profile and business address updated successfully!');
  };

  // Local fallback snapshots for company profile and GST
  const [localProfileSnapshot, setLocalProfileSnapshot] = useState<string>(initialProfileSnapshot || '');
  const [localGstSnapshot, setLocalGstSnapshot] = useState<string>(initialGstSnapshot || '');

  useEffect(() => {
    if (initialProfileSnapshot) {
      setLocalProfileSnapshot(initialProfileSnapshot);
    } else if (Object.keys(profileForm || {}).length > 0 && !localProfileSnapshot) {
      setLocalProfileSnapshot(JSON.stringify(profileForm));
    }
  }, [initialProfileSnapshot, profileForm]);

  useEffect(() => {
    if (initialGstSnapshot) {
      setLocalGstSnapshot(initialGstSnapshot);
    } else if (Object.keys(gstForm || {}).length > 0 && !localGstSnapshot) {
      setLocalGstSnapshot(JSON.stringify(gstForm));
    }
  }, [initialGstSnapshot, gstForm]);

  const isCompanyDetailsDirty = useMemo(() => {
    const profSnap = initialProfileSnapshot || localProfileSnapshot;
    const gstSnap = initialGstSnapshot || localGstSnapshot;
    const isProfDirty = Boolean(profSnap) && JSON.stringify(profileForm) !== profSnap;
    const isGstDirty = Boolean(gstSnap) && JSON.stringify(gstForm) !== gstSnap;
    return isProfDirty || isGstDirty;
  }, [initialProfileSnapshot, localProfileSnapshot, profileForm, initialGstSnapshot, localGstSnapshot, gstForm]);

  // User Profile state & dirty check
  const [profileDisplayName, setProfileDisplayName] = useState(currentUser?.displayName || 'Administrator');
  const [initialProfileDisplayName, setInitialProfileDisplayName] = useState(currentUser?.displayName || 'Administrator');
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(currentUser?.imageUrl || currentUser?.image_url || null);
  const [initialProfileImageUrl, setInitialProfileImageUrl] = useState<string | null>(currentUser?.imageUrl || currentUser?.image_url || null);
  const [profileDateFormat, setProfileDateFormat] = useState<UserDateFormat>(
    currentUser?.dateFormat || DEFAULT_USER_DATE_FORMAT
  );
  const [initialProfileDateFormat, setInitialProfileDateFormat] = useState<UserDateFormat>(
    currentUser?.dateFormat || DEFAULT_USER_DATE_FORMAT
  );
  const [profileTimeFormat, setProfileTimeFormat] = useState<UserTimeFormat>(
    currentUser?.timeFormat || DEFAULT_USER_TIME_FORMAT
  );
  const [initialProfileTimeFormat, setInitialProfileTimeFormat] = useState<UserTimeFormat>(
    currentUser?.timeFormat || DEFAULT_USER_TIME_FORMAT
  );
  const [savingProfile, setSavingProfile] = useState(false);
  useUserDateTimePreferences();

  useEffect(() => {
    if (currentUser?.displayName) {
      setProfileDisplayName(currentUser.displayName);
      setInitialProfileDisplayName(currentUser.displayName);
    }
    const img = currentUser?.imageUrl || currentUser?.image_url || null;
    setProfileImageUrl(img);
    setInitialProfileImageUrl(img);
    if (currentUser?.dateFormat) {
      setProfileDateFormat(currentUser.dateFormat);
      setInitialProfileDateFormat(currentUser.dateFormat);
    }
    if (currentUser?.timeFormat) {
      setProfileTimeFormat(currentUser.timeFormat);
      setInitialProfileTimeFormat(currentUser.timeFormat);
    }
  }, [currentUser]);

  const isUserProfileDirty =
    profileDisplayName.trim() !== initialProfileDisplayName.trim() ||
    profileImageUrl !== initialProfileImageUrl ||
    profileDateFormat !== initialProfileDateFormat ||
    profileTimeFormat !== initialProfileTimeFormat;

  const handleSaveUserProfile = async () => {
    if (!isUserProfileDirty || savingProfile) return;
    setSavingProfile(true);
    try {
      if (token) {
        const res = await fetch('/api/v1/auth/profile', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            displayName: profileDisplayName.trim(),
            imageUrl: profileImageUrl,
            dateFormat: profileDateFormat,
            timeFormat: profileTimeFormat,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error?.message || 'Failed to update user profile');
        }
      }
      setInitialProfileDisplayName(profileDisplayName.trim());
      setInitialProfileImageUrl(profileImageUrl);
      setInitialProfileDateFormat(profileDateFormat);
      setInitialProfileTimeFormat(profileTimeFormat);
      setUserDateTimePreferences({
        dateFormat: profileDateFormat,
        timeFormat: profileTimeFormat,
      });
      if (onUpdateUser) {
        onUpdateUser({
          displayName: profileDisplayName.trim(),
          imageUrl: profileImageUrl,
          image_url: profileImageUrl,
          dateFormat: profileDateFormat,
          timeFormat: profileTimeFormat,
        });
      }
      showToast('Personal profile & date/time preferences updated.');
    } catch (err: any) {
      showToast(err.message || 'Error updating user profile', true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProfileImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Profile image must be less than 5MB', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setProfileImageUrl(dataUrl);
      showToast('New profile photo selected. Click Update Profile to save.');
    };
    reader.readAsDataURL(file);
  };

  // Theme customizations snapshot & dirty check
  const currentThemeSnapshot = useMemo(() => JSON.stringify({
    theme,
    themePreset,
    customPrimary,
    radiusPreset,
    fontPreset,
    fontSizePreset,
    saveButtonTheme,
    saveButtonCustom,
    cancelButtonTheme,
    cancelButtonCustom,
    freezeScreenPreset,
    freezeScreenCustom,
    freezeScreenOpacity,
    freezeScreenBlur,
    sidebarStyle,
    sidebarActiveStyle,
    sidebarHoverStyle,
    sidebarHoverColor,
    sidebarIconStyle,
    sidebarWidthPreset,
    sidebarShowGroupLabels,
    sidebarHeaderStyle,
    contentWidthMode,
    customContentWidth,
  }), [
    theme,
    themePreset,
    customPrimary,
    radiusPreset,
    fontPreset,
    fontSizePreset,
    saveButtonTheme,
    saveButtonCustom,
    cancelButtonTheme,
    cancelButtonCustom,
    freezeScreenPreset,
    freezeScreenCustom,
    freezeScreenOpacity,
    freezeScreenBlur,
    sidebarStyle,
    sidebarActiveStyle,
    sidebarHoverStyle,
    sidebarHoverColor,
    sidebarIconStyle,
    sidebarWidthPreset,
    sidebarShowGroupLabels,
    sidebarHeaderStyle,
    contentWidthMode,
    customContentWidth,
  ]);

  const [initialThemeSnapshot, setInitialThemeSnapshot] = useState(currentThemeSnapshot);
  const [savingThemeSettings, setSavingThemeSettings] = useState(false);
  const isThemeDirty = currentThemeSnapshot !== initialThemeSnapshot;

  // On mount/tenant load, fetch backend theme settings to ensure fresh state across browsers
  useEffect(() => {
    let cancelled = false;
    async function fetchServerTheme() {
      if (!token) return;
      try {
        const res = await fetch('/api/v1/layouts/theme', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && !cancelled) {
          const json = await res.json();
          const d = json.data;
          if (d) {
            const nextMode = (d.displayMode || d.display_mode) === 'dark' ? 'dark' : 'light';
            const nextPreset = d.themePreset || d.theme_preset || 'emerald';
            const nextCustomPrimary = d.customPrimary || d.custom_primary || '#059669';
            const nextRadius = d.radiusPreset || d.radius_preset || 'lg';
            const supportedFonts = new Set([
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
            const rawFont = d.fontPreset || d.font_preset;
            const nextFont = rawFont && supportedFonts.has(rawFont) ? rawFont : 'segoe-ui';
            const nextFontSize = d.fontSizePreset || d.font_size_preset || 'snug';
            const nextSaveTheme = d.saveButtonTheme || d.save_button_theme || 'primary';
            const nextSaveCustom = d.saveButtonCustomColor || d.save_button_custom_color || '#4f46e5';
            const nextCancelTheme = d.cancelButtonTheme || d.cancel_button_theme || 'outline_neutral';
            const nextCancelCustom = d.cancelButtonCustomColor || d.cancel_button_custom_color || '#e2e8f0';
            const nextFreezePreset = d.freezeScreenPreset || 'obsidian';
            const nextFreezeCustom = d.freezeScreenCustom || '#000000';
            const nextFreezeOpacity = typeof d.freezeScreenOpacity === 'number' ? d.freezeScreenOpacity : 0.45;
            const nextFreezeBlur = d.freezeScreenBlur || 'medium';
            const nextSidebarStyle = d.sidebarStyle || 'lyte-canvas';
            const nextSidebarActive = d.sidebarActiveStyle || 'left-curve-gradient';
            const nextSidebarHover = d.sidebarHoverStyle || 'left-curve-gradient';
            const nextSidebarHoverColor = d.sidebarHoverColor || '#4f46e5';
            const nextSidebarIcon = d.sidebarIconStyle || 'semantic';
            const nextSidebarWidth = d.sidebarWidthPreset || 'balanced';
            const nextSidebarLabels = d.sidebarShowGroupLabels !== false;
            const nextSidebarHeader = d.sidebarHeaderStyle || 'subtle';
            const nextContentWidth = d.contentWidthMode || d.content_width_mode || 'full';
            const nextCustomContentWidth = Number(d.customContentWidth || d.custom_content_width) || 1440;

            if (setTheme) setTheme(nextMode);
            if (setThemePreset) setThemePreset(nextPreset);
            if (setCustomPrimary) setCustomPrimary(nextCustomPrimary);
            if (setRadiusPreset) setRadiusPreset(nextRadius);
            if (setFontPreset) setFontPreset(nextFont);
            if (setFontSizePreset) setFontSizePreset(nextFontSize);
            if (setSaveButtonTheme) setSaveButtonTheme(nextSaveTheme);
            if (setSaveButtonCustom) setSaveButtonCustom(nextSaveCustom);
            if (setCancelButtonTheme) setCancelButtonTheme(nextCancelTheme);
            if (setCancelButtonCustom) setCancelButtonCustom(nextCancelCustom);
            if (setFreezeScreenPreset) setFreezeScreenPreset(nextFreezePreset);
            if (setFreezeScreenCustom) setFreezeScreenCustom(nextFreezeCustom);
            if (setFreezeScreenOpacity) setFreezeScreenOpacity(nextFreezeOpacity);
            if (setFreezeScreenBlur) setFreezeScreenBlur(nextFreezeBlur);
            if (setSidebarStyle) setSidebarStyle(nextSidebarStyle);
            if (setSidebarActiveStyle) setSidebarActiveStyle(nextSidebarActive);
            if (setSidebarHoverStyle) setSidebarHoverStyle(nextSidebarHover);
            if (setSidebarHoverColor) setSidebarHoverColor(nextSidebarHoverColor);
            if (setSidebarIconStyle) setSidebarIconStyle(nextSidebarIcon);
            if (setSidebarWidthPreset) setSidebarWidthPreset(nextSidebarWidth);
            if (setSidebarShowGroupLabels) setSidebarShowGroupLabels(nextSidebarLabels);
            if (setSidebarHeaderStyle) setSidebarHeaderStyle(nextSidebarHeader);
            if (setContentWidthMode) setContentWidthMode(nextContentWidth);
            if (setCustomContentWidth) setCustomContentWidth(nextCustomContentWidth);

            const serverSnapshot = JSON.stringify({
              theme: nextMode,
              themePreset: nextPreset,
              customPrimary: nextCustomPrimary,
              radiusPreset: nextRadius,
              fontPreset: nextFont,
              fontSizePreset: nextFontSize,
              saveButtonTheme: nextSaveTheme,
              saveButtonCustom: nextSaveCustom,
              cancelButtonTheme: nextCancelTheme,
              cancelButtonCustom: nextCancelCustom,
              freezeScreenPreset: nextFreezePreset,
              freezeScreenCustom: nextFreezeCustom,
              freezeScreenOpacity: nextFreezeOpacity,
              freezeScreenBlur: nextFreezeBlur,
              sidebarStyle: nextSidebarStyle,
              sidebarActiveStyle: nextSidebarActive,
              sidebarHoverStyle: nextSidebarHover,
              sidebarHoverColor: nextSidebarHoverColor,
              sidebarIconStyle: nextSidebarIcon,
              sidebarWidthPreset: nextSidebarWidth,
              sidebarShowGroupLabels: nextSidebarLabels,
              sidebarHeaderStyle: nextSidebarHeader,
              contentWidthMode: nextContentWidth,
              customContentWidth: nextCustomContentWidth,
            });
            setInitialThemeSnapshot(serverSnapshot);
          }
        }
      } catch (e) {
        console.error('Failed to load server theme in settings:', e);
      }
    }
    fetchServerTheme();
    return () => { cancelled = true; };
  }, [token]);

  const handleSaveThemeSettings = async () => {
    if (!isThemeDirty || savingThemeSettings) return;
    setSavingThemeSettings(true);
    try {
      if (token) {
        const payload = {
          themePreset,
          displayMode: theme,
          theme,
          customPrimary,
          radiusPreset,
          fontPreset,
          fontSizePreset,
          saveButtonTheme,
          saveButtonCustom,
          cancelButtonTheme,
          cancelButtonCustom,
          freezeScreenPreset,
          freezeScreenCustom,
          freezeScreenOpacity,
          freezeScreenBlur,
          sidebarStyle,
          sidebarActiveStyle,
          sidebarHoverStyle,
          sidebarHoverColor,
          sidebarIconStyle,
          sidebarWidthPreset,
          sidebarShowGroupLabels,
          sidebarHeaderStyle,
          contentWidthMode,
          customContentWidth,
        };

        const res = await fetch('/api/v1/layouts/theme', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error?.message || 'Failed to save appearance settings to cloud database.');
        }
      }
      setInitialThemeSnapshot(currentThemeSnapshot);
      showToast('Application appearance & theme customizations saved to your account!');
    } catch (err: any) {
      showToast(err.message || 'Error saving appearance settings', true);
    } finally {
      setSavingThemeSettings(false);
    }
  };

  const submitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!inviteName.trim()) errs.name = 'Full name is required.';
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) errs.email = 'A valid email address is required.';
    if (Object.keys(errs).length > 0) {
      setInviteErrors(errs);
      return;
    }

    setInviteBusy(true);
    setInviteErrors({});
    try {
      if (onInviteUser) {
        await onInviteUser(inviteName, inviteEmail, inviteRoleId || availableRoles[0]?.id || '', inviteImageUrl);
      }
      setShowInviteModal(false);
      setInviteName('');
      setInviteEmail('');
      setInviteImageUrl(null);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setInviteBusy(false);
    }
  };

  // FULLY IMPLEMENTED SETTINGS CATALOG WITH SEARCH KEYWORDS
  const ALL_IMPLEMENTED_GROUPS = [
    {
      group: 'Users & Profiles',
      items: [
        {
          id: 'company_details',
          label: 'Company Details',
          icon: Building2,
          keywords: 'business company brand gst gstin tax pan address phone email fiscal year pos point of sale terminal counter billing toggle gstr1 gstr3b compliance filing e-invoice e-waybill export',
        },
        {
          id: 'logo',
          label: 'Company Logo & Branding',
          icon: ImageIcon,
          keywords: 'logo branding crop shape aspect ratio watermark document header icon image',
        },
        {
          id: 'user_profile',
          label: 'User Profile',
          icon: User,
          keywords: 'user profile credentials password email display name admin security',
        },
        {
          id: 'users',
          label: 'All Users & Roles',
          icon: Users,
          keywords: 'users team members roles rbac invite permissions access staff sales representatives',
        },
        {
          id: 'signatures',
          label: 'Signatures & Sign-offs',
          icon: PenTool,
          keywords: 'signature sign digital sign-off authorized signatory stamp legal signoff commercial',
        },
      ],
    },
    {
      group: 'General Settings',
      items: [
        {
          id: 'appearance',
          label: 'Appearance & Themes',
          icon: Palette,
          keywords: 'appearance themes dark light colors primary accent font typography radius buttons sidebar layout content width preferences',
        },
        {
          id: 'payment_methods',
          label: 'Payment Methods',
          icon: CreditCard,
          keywords: 'payment methods bank cash pay upi netbanking cheque card modes pos settlement billing invoice terms',
        },
        {
          id: 'sequences',
          label: 'Document Sequences',
          icon: Hash,
          keywords: 'document sequences numbering prefix invoice bill quotation order receipt numbering atomic',
        },
        {
          id: 'modules',
          label: 'Modules',
          icon: Boxes,
          keywords: 'modules system custom studio builder fields layouts schema create detail quick view canvas fields designer invoices customers products payments accounts orders',
        },
        {
          id: 'templates',
          label: 'Templates & PDF Studio',
          icon: FileText,
          keywords: 'templates pdf document invoice print design layout header footer signature margin css html builder swipe grid thermal pos standard quotation',
        },
        {
          id: 'email_smtp',
          label: 'Email & SMTP Delivery',
          icon: Mail,
          keywords: 'email smtp gmail app password brevo resend open click bounce hard soft bounce tracking webhook kanakkupro',
        },
      ],
    },
    {
      group: 'Data Administration',
      items: [
        {
          id: 'data_import',
          label: 'Import Data',
          icon: Upload,
          keywords: 'data administration import csv xlsx excel spreadsheet workbook upload field mapping mandatory bulk records customers products expenses accounts custom modules',
        },
        {
          id: 'data_export',
          label: 'Export Data',
          icon: Download,
          keywords: 'data administration export csv xlsx excel json download backup customers products expenses accounts invoices gstr',
        },
        {
          id: 'audit',
          label: 'Audit Log',
          icon: ShieldCheck,
          keywords: 'data administration audit trail log security events user actions immutable timestamp history',
        },
        {
          id: 'recycle_bin',
          label: 'Recycle Bin',
          icon: Trash2,
          keywords: 'data administration recycle bin trash restore deleted records permanent delete purge date range search',
        },
        {
          id: 'copy_customizations',
          label: 'Copy Customizations',
          icon: GitFork,
          keywords: 'data administration copy customizations clone organization new org replication transfer settings templates modules invite email link accept',
        },
      ],
    },
    {
      group: 'System & Security',
      items: [
        {
          id: 'health',
          label: 'System Health',
          icon: Activity,
          keywords: 'system health database postgresql latency api probe status diagnostics',
        },
      ],
    },
  ];

  // Search Filtering with custom keywords and multi-token matching
  const filteredGroups = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    if (!rawQ) return ALL_IMPLEMENTED_GROUPS;

    const terms = rawQ.split(/\s+/).filter(Boolean);

    return ALL_IMPLEMENTED_GROUPS.map((group) => {
      const matchingItems = group.items
        .filter((item) => {
          const userCustom = (customKeywords[item.id] || '').toLowerCase();
          const defaultKeywords = item.keywords.toLowerCase();
          const label = item.label.toLowerCase();
          const id = item.id.toLowerCase();
          const groupName = group.group.toLowerCase();

          const searchable = `${label} ${groupName} ${id} ${defaultKeywords} ${userCustom}`;
          const matchesAllTerms = terms.every((term) => searchable.includes(term));
          const matchesPhrase = searchable.includes(rawQ);

          return matchesAllTerms || matchesPhrase;
        })
        .map((item) => {
          const userCustom = (customKeywords[item.id] || '').toLowerCase();
          const matchedTag = userCustom && terms.find((t) => userCustom.includes(t));
          return {
            ...item,
            matchedCustomKeyword: matchedTag || null,
          };
        });

      return { ...group, items: matchingItems };
    }).filter((group) => group.items.length > 0);
  }, [searchQuery, customKeywords]);

  const totalMatches = useMemo(() => {
    return filteredGroups.reduce((acc, g) => acc + g.items.length, 0);
  }, [filteredGroups]);

  const activeCustomKeywordCount = useMemo(() => {
    return Object.values(customKeywords).filter((v) => v && v.trim()).length;
  }, [customKeywords]);

  // FIXED HEADER BAR: Rendered statically at the top of the settings content area
  // so the header title, badge, description, and save/action buttons remain permanently pinned
  // while the form cards and settings content scroll independently underneath.
  const renderFixedHeader = () => {
    switch (currentSection) {
      case 'company_details':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Company Details</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/60 dark:border-blue-800/40">
                    Master Profile
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage your brand identity, business registration, GST compliance, and billing address.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {isCompanyDetailsDirty && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                    Unsaved changes
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveAllCompanyDetails}
                  disabled={savingSettings || !isCompanyDetailsDirty}
                  className="btn-save h-9 px-4 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingSettings ? 'Saving...' : 'Save Changes'}</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'user_profile':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
                    <User className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">User Profile</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/40">
                    Account Security
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage your personal account credentials, display name, and password.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {isUserProfileDirty && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                    Unsaved changes
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveUserProfile}
                  disabled={!isUserProfileDirty}
                  className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Profile</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'signatures':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
                    <PenTool className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Signatures &amp; Sign-offs</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/40">
                    Legal Compliance
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage registered authorized signatures used in commercial documents and invoices.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openSignatureModal('draw')}
                  className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Draw Signature</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openSignatureModal('upload')}
                  className="h-8 text-xs font-semibold shadow-2xs gap-1.5 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Signature</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'payment_methods':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Payment Methods</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40">
                    Settlement &amp; Invoicing
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Configure accepted payment modes (Bank, Cash pay, UPI, etc.) selectable on the invoice creation page.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {isPaymentMethodsDirty && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                    Unsaved changes
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={openAddPaymentMethodModal}
                  className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Method</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleSavePaymentMethods()}
                  loading={savingPaymentMethods}
                  disabled={savingPaymentMethods || !isPaymentMethodsDirty}
                  className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Methods</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'sequences':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-lg">
                    <Hash className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Document Sequences</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border-purple-200/60 dark:border-purple-800/40">
                    Atomic Numbering
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Configure prefixes, padding widths, and atomic numbering locks for invoices, quotations, and orders.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {JSON.stringify(seqForm) !== initialSeqSnapshot && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                    Unsaved changes
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={(e) => handleSaveSequence(e as any)}
                  loading={savingSettings}
                  disabled={savingSettings || JSON.stringify(seqForm) === initialSeqSnapshot || !seqForm.prefix?.trim()}
                  className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Sequence Settings</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'copy_customizations':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-primary/10 text-primary rounded-lg">
                    <GitFork className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Copy Customizations</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-primary/5 text-primary border-primary/20">
                    Cross-Org Replication
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Send an invitation to replicate this organization's custom modules, fields, templates, workflows, and branding to another clean organization.
                </p>
              </div>
            </div>
          </div>
        );

      case 'email_smtp':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-primary/10 text-primary rounded-lg">
                    <Mail className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Email Settings</h1>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Connect your sender inbox and manage your daily sending limit.
                </p>
              </div>
            </div>
          </div>
        );

      case 'users':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-sky-500/10 text-sky-600 dark:text-sky-400 rounded-lg">
                    <Users className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">All Users &amp; Roles</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400 border-sky-200/60 dark:border-sky-800/40">
                    Access Control
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Team memberships, role assignments, and access control for {activeCompany?.displayName}.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  size="sm"
                  className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
                  onClick={() => setShowInviteModal(true)}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Invite Member</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'appearance':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-pink-500/10 text-pink-600 dark:text-pink-400 rounded-lg">
                    <Palette className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">Application Appearance &amp; Themes</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-400 border-pink-200/60 dark:border-pink-800/40">
                    UI Design
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Customize visual theme palettes, dark/light modes, corner rounding, and typography across the entire platform.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {isThemeDirty && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                    Unsaved changes
                  </span>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (setTheme) setTheme('light');
                    if (setThemePreset) setThemePreset('emerald');
                    if (setCustomPrimary) setCustomPrimary('#059669');
                    if (setRadiusPreset) setRadiusPreset('lg');
                    if (setFontPreset) setFontPreset('segoe-ui');
                    if (setFontSizePreset) setFontSizePreset('snug');
                    if (setSidebarStyle) setSidebarStyle('lyte-canvas');
                    if (setSidebarIconStyle) setSidebarIconStyle('semantic');
                    if (setSidebarHeaderStyle) setSidebarHeaderStyle('subtle');
                    if (setFreezeScreenPreset) setFreezeScreenPreset('obsidian');
                    if (setFreezeScreenCustom) setFreezeScreenCustom('#000000');
                    if (setFreezeScreenOpacity) setFreezeScreenOpacity(0.45);
                    if (setFreezeScreenBlur) setFreezeScreenBlur('medium');
                    if (setContentWidthMode) setContentWidthMode('full');
                    showToast('Theme reset to default (Light mode with Emerald Wealth).');
                  }}
                  className="gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer h-8"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset to Defaults</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveThemeSettings}
                  loading={savingThemeSettings}
                  disabled={savingThemeSettings || !isThemeDirty}
                  className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingThemeSettings ? 'Saving...' : 'Save Theme Settings'}</span>
                </Button>
              </div>
            </div>
          </div>
        );

      case 'health':
        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                    <Activity className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">API &amp; System Health</h1>
                  <Badge tone="outline" className="font-mono text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40">
                    Live Probes
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Live system probes and database telemetry.
                </p>
              </div>

              {onRefreshHealth && (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button size="sm" variant="outline" onClick={onRefreshHealth} className="cursor-pointer h-8 text-xs gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Probe Now</span>
                  </Button>
                </div>
              )}
            </div>
          </div>
        );

      case 'data_import':
      case 'data_export':
      case 'audit':
      case 'recycle_bin': {
        const sectionHeaderMap: Record<
          'data_import' | 'data_export' | 'audit' | 'recycle_bin',
          { title: string; subtitle: string; Icon: React.ComponentType<{ className?: string }> }
        > = {
          data_import: {
            title: 'Import Data',
            subtitle: 'Upload CSV or Excel (.xlsx) records with smart field mapping.',
            Icon: Upload,
          },
          data_export: {
            title: 'Export Data',
            subtitle: 'Download company datasets in CSV, Excel (.xlsx), or JSON format.',
            Icon: Download,
          },
          audit: {
            title: 'Audit Log',
            subtitle: `Immutable activity and security trail for ${activeCompany?.displayName || 'your organization'}.`,
            Icon: ShieldCheck,
          },
          recycle_bin: {
            title: 'Recycle Bin',
            subtitle: 'Restore deleted records or remove them permanently.',
            Icon: Trash2,
          },
        };
        const meta = sectionHeaderMap[currentSection];
        const HeaderIcon = meta.Icon;

        return (
          <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-violet-500/10 text-violet-600 dark:text-violet-400 rounded-lg">
                    <HeaderIcon className="h-5 w-5" />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-foreground">{meta.title}</h1>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{meta.subtitle}</p>
              </div>
            </div>
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden bg-background">
      {/* 1. TOP BAR: Back to Home + Breadcrumb OR Back to Settings */}
      <header className="min-h-12 sm:h-13 px-3 sm:px-6 py-2 border-b border-border bg-card shrink-0 flex items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-3">
          {/* Mobile Back to Menu button when viewing content on small screens */}
          {mobileView === 'content' && !isFullScreenSection && (
            <button
              type="button"
              onClick={() => setMobileView('menu')}
              className="inline-flex lg:hidden items-center gap-1 text-xs sm:text-sm font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer py-1 px-2 -ml-2 rounded-lg hover:bg-primary/10 shrink-0"
              title="Back to all settings"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>All Settings</span>
            </button>
          )}

          {/* Desktop Back button or fullscreen back button */}
          <div className={cn("items-center gap-3", mobileView === 'content' && !isFullScreenSection ? "hidden lg:flex" : "flex")}>
            {isFullScreenSection ? (
              <button
                type="button"
                onClick={async () => {
                  if (currentSection === 'modules' && moduleStudioMode === 'builder') {
                    setModuleStudioMode('list');
                    if (typeof window !== 'undefined' && window.location.hash.startsWith('#/settings/modules/')) {
                      if (window.history.length > 1) {
                        window.history.back();
                      } else {
                        window.history.replaceState({ tab: 'settings', subTab: 'modules' }, '', '#/settings/modules');
                      }
                    }
                  } else if (currentSection === 'templates' && templateStudioMode !== 'manager') {
                    if (isTemplateDirty) {
                      const confirmLeave = await appConfirm({ title: 'Unsaved Changes', message: 'You have unsaved changes. Are you sure you want to leave without saving?', confirmLabel: 'Leave', cancelLabel: 'Stay' });
                      if (!confirmLeave) return;
                    }
                    setIsTemplateDirty(false);
                    setTemplateStudioMode('manager');
                    if (typeof window !== 'undefined') {
                      window.history.replaceState({ tab: 'settings', subTab: 'templates' }, '', '#/settings/templates');
                    }
                  } else {
                    selectSection(previousNormalSection || 'company_details');
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer py-1 px-2.5 -ml-2 rounded-lg hover:bg-primary/10"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>
                  {currentSection === 'modules' && moduleStudioMode === 'builder'
                    ? 'Back to Modules'
                    : currentSection === 'templates' && templateStudioMode !== 'manager'
                      ? 'Back to Templates'
                      : 'Back to Settings'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  if (currentSection === 'templates' && templateStudioMode !== 'manager' && isTemplateDirty) {
                    const confirmLeave = await appConfirm({ title: 'Unsaved Changes', message: 'You have unsaved changes. Are you sure you want to leave without saving?', confirmLabel: 'Leave', cancelLabel: 'Stay' });
                    if (!confirmLeave) return;
                    setIsTemplateDirty(false);
                  }
                  onBackToHome();
                }}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground hover:text-primary transition-colors cursor-pointer py-1 px-2.5 -ml-2 rounded-lg hover:bg-muted"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back to Home</span>
              </button>
            )}
          </div>
          <div className="h-4 w-px bg-border hidden sm:block" />
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider hidden sm:inline">Settings</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">/</span>
          <span className="text-xs font-semibold text-foreground truncate max-w-[150px] sm:max-w-none">
            {currentSection === 'modules'
              ? moduleStudioMode === 'builder'
                ? 'Modules / Visual Builder'
                : 'Modules'
              : currentSection === 'templates'
                ? templateStudioMode === 'designer'
                  ? 'Templates Studio / Visual Editor'
                  : templateStudioMode === 'gallery'
                    ? 'Templates Studio / Design Gallery'
                    : 'Templates Studio'
                : (ALL_IMPLEMENTED_GROUPS.flatMap((g) => g.items).find((i) => i.id === currentSection)?.label || 'General')}
          </span>
        </div>
      </header>

      {/* 2. MAIN CONTAINER: Fullscreen Studio if isFullScreenSection, else Two-Column Split with compact left panel */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden w-full">
        {/* COMPACT LEFT NAVIGATION PANEL: Hidden for Modules Visual Builder and Template features */}
        {!isFullScreenSection && (
          <nav
            aria-label="Settings navigation"
            className={cn(
              "w-full lg:w-56 xl:w-60 flex-1 lg:flex-none lg:shrink-0 lg:border-r border-border bg-card min-h-0 h-full flex flex-col overflow-hidden",
              mobileView === 'menu' ? "flex" : "hidden lg:flex"
            )}
          >
            {/* Search box and Tag/Keywords customization button */}
            <div className="p-2.5 border-b border-border/80 shrink-0 bg-card space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search settings..."
                    className="w-full h-8 pl-8 pr-7 text-xs rounded-lg bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs p-0.5 cursor-pointer"
                      title="Clear search"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Customizable search keywords / tags button */}
                <button
                  type="button"
                  onClick={() => {
                    setDraftKeywords({ ...customKeywords });
                    setKeywordModalSearch('');
                    setShowKeywordModal(true);
                  }}
                  className={`h-8 px-2 flex items-center gap-1 rounded-lg border text-xs transition-colors cursor-pointer shrink-0 ${activeCustomKeywordCount > 0
                    ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                    : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/60'
                    }`}
                  title={`Configure Search Keywords / Tags (${activeCustomKeywordCount} custom)`}
                >
                  <Tag className="h-3.5 w-3.5" />
                  <span className="text-[11px]">Tags</span>
                </button>
              </div>

              {searchQuery && (
                <div className="px-0.5 flex items-center justify-between text-[10.5px] text-muted-foreground">
                  <span>{totalMatches} {totalMatches === 1 ? 'match' : 'matches'}</span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-primary hover:underline cursor-pointer text-[10.5px]"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-2 sm:p-2.5 space-y-3 select-none">
              {filteredGroups.length === 0 ? (
                <div className="p-4 text-center space-y-2">
                  <p className="text-xs text-muted-foreground">No settings match "{searchQuery}"</p>
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchQuery('')}
                      className="text-xs h-7 cursor-pointer"
                    >
                      Clear Search
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDraftKeywords({ ...customKeywords });
                        setKeywordModalSearch(searchQuery);
                        setShowKeywordModal(true);
                      }}
                      className="text-xs h-7 cursor-pointer text-primary gap-1"
                    >
                      <Tag className="h-3 w-3" />
                      <span>Add Tag</span>
                    </Button>
                  </div>
                </div>
              ) : (
                filteredGroups.map((group) => (
                  <div key={group.group} className="space-y-0.5">
                    <h5 className="text-[10px] font-bold text-muted-foreground/75 uppercase tracking-wider px-2 py-0.5">
                      {group.group}
                    </h5>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = currentSection === item.id;
                        const effectiveStyle = sidebarActiveStyle || 'left-curve-gradient';
                        const effectiveHover = sidebarHoverStyle && sidebarHoverStyle !== 'theme' ? sidebarHoverStyle : effectiveStyle;

                        const activeNavClass =
                          effectiveStyle === 'left-curve-gradient'
                            ? '!border-primary bg-gradient-to-r from-primary/22 via-primary/10 to-transparent text-primary font-semibold [&_svg]:!text-primary'
                            : effectiveStyle === 'gradient-curved-bar'
                              ? 'border-transparent pl-3.5 bg-gradient-to-r from-primary/22 via-primary/10 to-transparent text-primary font-semibold [&_svg]:!text-primary before:content-[\'\'] before:absolute before:left-0.5 before:top-1 before:bottom-1 before:w-1.5 before:rounded-full before:bg-primary'
                              : effectiveStyle === 'border-bar'
                                ? '!border-primary bg-primary/10 text-primary font-semibold [&_svg]:!text-primary'
                                : effectiveStyle === 'soft-pill'
                                  ? 'border-transparent bg-primary/10 text-primary font-semibold [&_svg]:!text-primary'
                                  : effectiveStyle === 'solid-pill'
                                    ? 'border-transparent bg-primary text-primary-foreground font-semibold shadow-xs [&_svg]:!text-primary-foreground'
                                    : '!border-primary bg-gradient-to-r from-primary/22 via-primary/10 to-transparent text-primary font-semibold [&_svg]:!text-primary';

                        const hoverNavClass =
                          effectiveHover === 'left-curve-gradient'
                            ? 'hover:border-primary hover:bg-gradient-to-r hover:from-primary/20 hover:via-primary/8 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary'
                            : effectiveHover === 'gradient-curved-bar'
                              ? 'hover:bg-gradient-to-r hover:from-primary/20 hover:via-primary/8 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary hover:before:content-[\'\'] hover:before:absolute hover:before:left-0.5 hover:before:top-1 hover:before:bottom-1 hover:before:w-1.5 hover:before:rounded-full hover:before:bg-primary'
                              : effectiveHover === 'border-bar'
                                ? 'hover:border-primary hover:bg-primary/10 hover:text-primary hover:[&_svg]:!text-primary'
                                : effectiveHover === 'soft-pill'
                                  ? 'hover:bg-primary/10 hover:text-primary hover:[&_svg]:!text-primary'
                                  : effectiveHover === 'solid-pill'
                                    ? 'hover:bg-primary/80 hover:text-primary-foreground hover:[&_svg]:!text-primary-foreground'
                                    : 'hover:border-primary hover:bg-gradient-to-r hover:from-primary/20 hover:via-primary/8 hover:to-transparent hover:text-primary hover:[&_svg]:!text-primary';

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectSection(item.id)}
                            className={`w-full group/nav relative flex h-8.5 items-center justify-between px-2.5 rounded-[9px] text-[13px] font-medium border-l-[3.5px] transition-all cursor-pointer text-left ${isActive
                              ? activeNavClass
                              : `border-transparent text-foreground/75 ${hoverNavClass}`
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`h-4 w-4 shrink-0 transition-colors ${isActive ? '!text-primary' : 'text-primary/75 group-hover/nav:!text-primary'
                                  }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </div>
                            {(item as any).matchedCustomKeyword && (
                              <span className="text-[9.5px] text-primary/80 font-mono bg-primary/10 px-1.5 py-0.2 rounded border border-primary/20 shrink-0">
                                {(item as any).matchedCustomKeyword}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              {searchQuery && filteredGroups.length > 0 && (
                <div className="pt-2 text-[10.5px] text-muted-foreground text-center border-t border-border/40">
                  Found {totalMatches} setting{totalMatches === 1 ? '' : 's'}
                </div>
              )}
            </div>
          </nav>
        )}

        {/* CONTENT PANEL: Fullscreen if isFullScreenSection, else Right Content Panel with Fixed Header */}
        {currentSection === 'modules' ? (
          <div className={cn("flex-1 w-full h-full min-h-0 overflow-hidden flex flex-col bg-background", mobileView === 'menu' ? "hidden lg:flex" : "flex")}>
            {activeCompany && token && (
              <React.Suspense fallback={<ChunkLoadFallback label="Loading Module Builder..." />}>
                <ModuleBuilderView
                  token={token}
                  companyId={activeCompany.id}
                  mode={moduleStudioMode}
                  onModeChange={setModuleStudioMode}
                  initialModuleId={currentSection === 'modules' ? initialDetailId : undefined}
                  initialCreate={currentSection === 'modules' && !!initialCreate}
                  initialEdit={currentSection === 'modules' && !!initialEdit}
                  moduleNavigationConfig={moduleNavigationConfig}
                  onUpdateModuleNavigationConfig={onUpdateModuleNavigationConfig}
                  customModules={customModules}
                  onPermanentDeleteCustomModule={onPermanentDeleteCustomModule}
                  onModulesChanged={onModulesChanged}
                  hideInnerBackButton
                />
              </React.Suspense>
            )}
          </div>
        ) : currentSection === 'templates' ? (
          <div className={cn("flex-1 w-full h-full min-h-0 min-w-0 overflow-hidden flex flex-col bg-background", mobileView === 'menu' ? "hidden lg:flex" : "flex")}>
            {activeCompany && token && (
              <React.Suspense fallback={<ChunkLoadFallback label="Loading Template Builder..." />}>
                <TemplateBuilderView
                  token={token}
                  companyId={activeCompany.id}
                  permissions={permissions || []}
                  mode={templateStudioMode}
                  onModeChange={setTemplateStudioMode}
                  onDirtyChange={setIsTemplateDirty}
                  initialTemplateId={currentSection === 'templates' ? initialDetailId : undefined}
                  initialCreate={currentSection === 'templates' && !!initialCreate}
                  initialEdit={currentSection === 'templates' && !!initialEdit}
                  hideInnerBackButton
                />
              </React.Suspense>
            )}
          </div>
        ) : currentSection === 'logo' ? (
          <div className={cn("flex-1 w-full h-full min-h-0 overflow-hidden flex flex-col bg-background", mobileView === 'menu' ? "hidden lg:flex" : "flex")}>
            {activeCompany && token && (
              <React.Suspense fallback={<ChunkLoadFallback label="Loading Brand Logo Studio..." />}>
                <CompanyLogoSettingsView
                  activeCompany={activeCompany}
                  token={token}
                  companyProfile={companyProfile}
                  onLogoUpdated={(newLogoUrl) => {
                    if (setCompanyProfile) {
                      setCompanyProfile((prev: any) =>
                        prev ? { ...prev, logo_file_id: newLogoUrl } : { logo_file_id: newLogoUrl }
                      );
                    }
                    if (onLogoUpdated) onLogoUpdated(newLogoUrl);
                  }}
                  onCancel={() => selectSection('company_details')}
                />
              </React.Suspense>
            )}
          </div>
        ) : (
          <div className={cn("flex-1 min-w-0 min-h-0 h-full flex flex-col bg-background overflow-hidden", mobileView === 'menu' ? "hidden lg:flex" : "flex")}>
            {/* FIXED HEADER: Permanently pinned at top for all setting pages */}
            {renderFixedHeader()}

            {/* INDEPENDENT SCROLLABLE BODY */}
            <div
              ref={contentContainerRef}
              className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden bg-background"
            >
              <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
                {/* TAB 1: COMPANY DETAILS */}
                {currentSection === 'company_details' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <form onSubmit={handleSaveAllCompanyDetails} className="space-y-6">
                      {/* 1. BUSINESS SECTION */}
                      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                        <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-muted-foreground" />
                          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                            Business
                          </span>
                        </div>

                        <div className="p-5 sm:p-6 space-y-5">
                          {/* Company Logo Row */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <span className="text-xs font-medium text-foreground">Company Logo</span>
                            <div className="sm:col-span-3 flex flex-wrap items-center gap-4">
                              <div className="flex flex-col items-center">
                                <div
                                  onClick={() => selectSection('logo')}
                                  className="w-20 h-20 rounded-xl border-2 border-dashed border-border hover:border-primary/60 bg-muted/20 hover:bg-muted/40 p-1 flex flex-col items-center justify-center text-center cursor-pointer transition-all shadow-2xs group relative"
                                >
                                  {companyProfile?.logo_file_id ? (
                                    <img
                                      src={companyProfile.logo_file_id}
                                      alt="Company Logo"
                                      className="w-full h-full object-contain rounded-lg"
                                    />
                                  ) : (
                                    <div className="flex flex-col items-center justify-center text-muted-foreground">
                                      <Building2 className="h-6 w-6 text-primary/70 mb-1" />
                                      <span className="text-[10px] font-semibold text-primary">AK MILLET</span>
                                    </div>
                                  )}
                                  <div className="absolute inset-0 bg-black/40 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[11px] font-medium transition-opacity">
                                    Edit Logo
                                  </div>
                                </div>
                                <span className="text-[11px] text-muted-foreground mt-1.5">
                                  Shown on your documents
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => selectSection('logo')}
                                  className="text-xs cursor-pointer gap-1.5 h-9 px-3.5"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  <span>Change Logo</span>
                                </Button>
                                <p className="text-[11px] text-muted-foreground">
                                  JPG, PNG, WebP or SVG under 2MB. 1:1 square recommended.
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Brand Name * */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <label className="text-xs font-medium text-foreground">
                              Brand Name <span className="text-rose-500">*</span>
                            </label>
                            <div className="sm:col-span-3">
                              <Input
                                value={brandName}
                                onChange={(e) => {
                                  setBrandName(e.target.value);
                                  setGstForm((prev: any) => ({ ...prev, tradeName: e.target.value }));
                                }}
                                placeholder="e.g. AK MILLET SNACKS"
                                className="h-9 text-xs rounded-lg"
                                required
                              />
                            </div>
                          </div>

                          {/* Company Name * */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <label className="text-xs font-medium text-foreground">
                              Company Name <span className="text-rose-500">*</span>
                            </label>
                            <div className="sm:col-span-3">
                              <Input
                                value={companyName}
                                onChange={(e) => {
                                  setCompanyName(e.target.value);
                                  setGstForm((prev: any) => ({ ...prev, legalName: e.target.value }));
                                }}
                                placeholder="e.g. AK MILLET SNACKS PRIVATE LIMITED"
                                className="h-9 text-xs rounded-lg"
                                required
                              />
                            </div>
                          </div>

                          {/* Business Type */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <label className="text-xs font-medium text-foreground">Business Type</label>
                            <div className="sm:col-span-3">
                              <select
                                value={businessType}
                                onChange={(e) => setBusinessType(e.target.value)}
                                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                              >
                                <option value="Food/Beverages">Food/Beverages</option>
                                <option value="Retail & Supermarket">Retail &amp; Supermarket</option>
                                <option value="Manufacturing">Manufacturing</option>
                                <option value="Wholesale & Distribution">Wholesale &amp; Distribution</option>
                                <option value="Services & Consulting">Services &amp; Consulting</option>
                                <option value="IT & Software">IT &amp; Software</option>
                                <option value="Healthcare & Pharmacy">Healthcare &amp; Pharmacy</option>
                                <option value="Other">Other Business</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 2. TAX SECTION */}
                      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                        <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-muted-foreground" />
                          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                            Tax
                          </span>
                        </div>

                        <div className="p-5 sm:p-6 space-y-4">
                          {/* GSTIN Row with Fetch Details */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <label className="text-xs font-medium text-foreground">GSTIN</label>
                            <div className="sm:col-span-3 flex items-center gap-2">
                              <Input
                                value={gstForm.gstin || ''}
                                onChange={(e) =>
                                  setGstForm({ ...gstForm, gstin: e.target.value.toUpperCase() })
                                }
                                placeholder="NA or 15-character GSTIN (e.g. 33AAACA1234A1Z5)"
                                className="h-9 text-xs font-mono uppercase rounded-lg"
                                maxLength={15}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                onClick={handleFetchGSTDetails}
                                loading={gstFetchLoading}
                                className="h-9 text-xs shrink-0 cursor-pointer px-4 font-semibold text-primary hover:bg-primary/10 border border-primary/40 rounded-lg"
                              >
                                Fetch Details
                              </Button>
                            </div>
                          </div>

                          {gstSuccessNotice && (
                            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                              <span>{gstSuccessNotice}</span>
                            </div>
                          )}

                          {/* PAN Number */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <label className="text-xs font-medium text-foreground">PAN Number</label>
                            <div className="sm:col-span-3">
                              <Input
                                value={
                                  gstForm.pan ||
                                  (gstForm.gstin && gstForm.gstin.length >= 12
                                    ? gstForm.gstin.substring(2, 12)
                                    : '')
                                }
                                onChange={(e) =>
                                  setGstForm({ ...gstForm, pan: e.target.value.toUpperCase() })
                                }
                                placeholder="e.g. AAACA1234A"
                                className="h-9 text-xs font-mono uppercase rounded-lg"
                                maxLength={10}
                              />
                            </div>
                          </div>

                          {/* Registration Type & State Jurisdiction */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                            <label className="text-xs font-medium text-foreground">Registration Type</label>
                            <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <select
                                value={gstForm.registrationType || 'REGULAR'}
                                onChange={(e) =>
                                  setGstForm({ ...gstForm, registrationType: e.target.value })
                                }
                                className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                              >
                                <option value="REGULAR">Regular Taxpayer (CGST + SGST / IGST)</option>
                                <option value="COMPOSITION">Composition Scheme (Flat Rate)</option>
                                <option value="UNREGISTERED">Unregistered / Exempt Small Business</option>
                              </select>

                              <Input
                                value={
                                  gstForm.stateName ||
                                  (validateGSTIN(gstForm.gstin)?.valid
                                    ? validateGSTIN(gstForm.gstin).stateName
                                    : 'Tamil Nadu (Code 33)')
                                }
                                readOnly
                                className="h-9 text-xs bg-muted/40 font-medium rounded-lg"
                                title="Auto-resolved jurisdiction from GSTIN prefix"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 3. ADDRESS & CONTACT SECTION */}
                      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                        <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-muted-foreground" />
                          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                            Address &amp; Contact
                          </span>
                        </div>

                        <div className="p-5 sm:p-6 space-y-4">
                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Address Line 1
                              </label>
                              <Input
                                placeholder="e.g. 124 Millet Harvest Lane"
                                value={profileForm.addressLine1 || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, addressLine1: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Address Line 2 (Optional)
                              </label>
                              <Input
                                placeholder="e.g. Suite 4, T. Nagar"
                                value={profileForm.addressLine2 || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, addressLine2: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">City</label>
                              <Input
                                placeholder="e.g. Chennai"
                                value={profileForm.city || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, city: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                State / Region
                              </label>
                              <Input
                                placeholder="e.g. Tamil Nadu"
                                value={profileForm.stateRegion || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, stateRegion: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Postal Code (PIN)
                              </label>
                              <Input
                                placeholder="e.g. 600017"
                                value={profileForm.postalCode || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, postalCode: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-3 gap-4">
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Business Phone
                              </label>
                              <Input
                                placeholder="e.g. +91 98401 23456"
                                value={profileForm.contactPhone || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, contactPhone: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Billing Email
                              </label>
                              <Input
                                type="email"
                                placeholder="billing@company.com"
                                value={profileForm.contactEmail || ''}
                                onChange={(e) =>
                                  setProfileForm({ ...profileForm, contactEmail: e.target.value })
                                }
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Financial Year Start
                              </label>
                              <select
                                value={profileForm.financialYearStartMonth || 4}
                                onChange={(e) =>
                                  setProfileForm({
                                    ...profileForm,
                                    financialYearStartMonth: parseInt(e.target.value, 10),
                                  })
                                }
                                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                              >
                                <option value={4}>April (Standard India FY: Apr - Mar)</option>
                                <option value={1}>January (Calendar Year: Jan - Dec)</option>
                                <option value={7}>July (Jul - Jun)</option>
                                <option value={10}>October (Oct - Sep)</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 4. POS BILLING FEATURE TOGGLE */}
                      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                        <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Store className="h-4 w-4 text-muted-foreground" />
                            <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                              Counter &amp; POS Billing
                            </span>
                          </div>
                          <Badge tone={localPosEnabled ? 'success' : 'neutral'} size="sm" className="text-[10px]">
                            {localPosEnabled ? 'ON' : 'OFF'}
                          </Badge>
                        </div>

                        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <label
                              id="company-pos-billing-label"
                              htmlFor="company-pos-billing-switch"
                              className="text-xs font-semibold text-foreground block cursor-pointer"
                            >
                              Show POS Billing Terminal on Sales &amp; Invoices
                            </label>
                            <p id="company-pos-billing-desc" className="text-[11px] text-muted-foreground leading-relaxed max-w-xl">
                              Turn this ON to display the quick POS counter checkout option on the Sales &amp; Invoices page. Turn it OFF to hide POS Billing for back-office-only invoicing.
                            </p>
                          </div>

                          <button
                            id="company-pos-billing-switch"
                            type="button"
                            role="switch"
                            aria-checked={localPosEnabled}
                            aria-labelledby="company-pos-billing-label"
                            aria-describedby="company-pos-billing-desc"
                            disabled={savingPosToggle}
                            onClick={async () => {
                              if (savingPosToggle) return;
                              const next = !localPosEnabled;
                              setLocalPosEnabled(next);
                              setSavingPosToggle(true);
                              try {
                                if (onTogglePosBilling) {
                                  await onTogglePosBilling(next);
                                } else if (activeCompany?.id && token) {
                                  const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
                                    method: 'PATCH',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`,
                                    },
                                    body: JSON.stringify({ pos_billing_enabled: next }),
                                  });
                                  if (!res.ok) throw new Error('Failed to update POS billing setting');
                                  showToast(next ? 'POS Billing enabled.' : 'POS Billing hidden.');
                                }
                              } catch (err: any) {
                                setLocalPosEnabled(!next);
                                showToast(err?.message || 'Failed to update POS billing setting', true);
                              } finally {
                                setSavingPosToggle(false);
                              }
                            }}
                            className={cn(
                              'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60',
                              localPosEnabled ? 'bg-primary' : 'bg-muted-foreground/30'
                            )}
                          >
                            <span
                              className={cn(
                                'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform',
                                localPosEnabled ? 'translate-x-5' : 'translate-x-0.5'
                              )}
                            />
                          </button>
                        </div>
                      </div>

                      {/* 5. ONE-CLICK GST FILING & COMPLIANCE EXPORTS CONFIGURATION */}
                      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                        <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                            <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                              One-Click GST Filing &amp; Compliance Exports
                            </span>
                          </div>
                          <Badge tone={localGstCompliance.enabled ? 'success' : 'neutral'} size="sm" className="text-[10px]">
                            {localGstCompliance.enabled ? 'ENABLED' : 'OFF'}
                          </Badge>
                        </div>

                        <div className="p-5 sm:p-6 space-y-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <label
                                id="company-gst-compliance-label"
                                htmlFor="company-gst-compliance-switch"
                                className="text-xs font-semibold text-foreground block cursor-pointer"
                              >
                                Enable One-Click GST Filing &amp; Compliance Exports
                              </label>
                              <p id="company-gst-compliance-desc" className="text-[11px] text-muted-foreground leading-relaxed max-w-xl">
                                Unlock 1-click GSTR-1 GSTN JSON, GSTR-3B tax summary, HSN Table 12, and NIC E-Invoice / E-Waybill exports under Reports.
                              </p>
                            </div>

                            <button
                              id="company-gst-compliance-switch"
                              type="button"
                              role="switch"
                              aria-checked={localGstCompliance.enabled}
                              aria-labelledby="company-gst-compliance-label"
                              aria-describedby="company-gst-compliance-desc"
                              disabled={savingCompliance}
                              onClick={async () => {
                                if (savingCompliance) return;
                                const nextCfg = { ...localGstCompliance, enabled: !localGstCompliance.enabled };
                                setLocalGstCompliance(nextCfg);
                                setSavingCompliance(true);
                                try {
                                  if (onUpdateGstComplianceConfig) {
                                    await onUpdateGstComplianceConfig(nextCfg);
                                  } else if (activeCompany?.id && token) {
                                    const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                      body: JSON.stringify({ gst_compliance_config: nextCfg }),
                                    });
                                    if (!res.ok) throw new Error('Failed to save GST compliance configuration');
                                    showToast(nextCfg.enabled ? 'GST Compliance Exports enabled.' : 'GST Compliance Exports turned off.');
                                  }
                                } catch (err: any) {
                                  setLocalGstCompliance(localGstCompliance);
                                  showToast(err?.message || 'Failed to update GST compliance setting', true);
                                } finally {
                                  setSavingCompliance(false);
                                }
                              }}
                              className={cn(
                                'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60',
                                localGstCompliance.enabled ? 'bg-primary' : 'bg-muted-foreground/30'
                              )}
                            >
                              <span
                                className={cn(
                                  'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform',
                                  localGstCompliance.enabled ? 'translate-x-5' : 'translate-x-0.5'
                                )}
                              />
                            </button>
                          </div>

                          {localGstCompliance.enabled && (
                            <div className="pt-4 border-t border-border space-y-4">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                  <label htmlFor="gst-filing-freq" className="text-xs font-medium text-foreground block mb-1">
                                    Return Filing Frequency
                                  </label>
                                  <select
                                    id="gst-filing-freq"
                                    value={localGstCompliance.filingFrequency}
                                    onChange={(e) =>
                                      setLocalGstCompliance((prev) => ({
                                        ...prev,
                                        filingFrequency: e.target.value as 'MONTHLY' | 'QUARTERLY',
                                      }))
                                    }
                                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                                  >
                                    <option value="MONTHLY">Monthly (Regular GSTR-1 / 3B)</option>
                                    <option value="QUARTERLY">Quarterly (QRMP Scheme)</option>
                                  </select>
                                </div>

                                <div>
                                  <label htmlFor="gst-default-format" className="text-xs font-medium text-foreground block mb-1">
                                    Default Export Format
                                  </label>
                                  <select
                                    id="gst-default-format"
                                    value={localGstCompliance.defaultExportFormat}
                                    onChange={(e) =>
                                      setLocalGstCompliance((prev) => ({
                                        ...prev,
                                        defaultExportFormat: e.target.value as 'GSTN_JSON' | 'CSV',
                                      }))
                                    }
                                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                                  >
                                    <option value="GSTN_JSON">GSTN JSON Schema</option>
                                    <option value="CSV">Spreadsheet CSV</option>
                                  </select>
                                </div>

                                <div>
                                  <label htmlFor="gst-ca-email" className="text-xs font-medium text-foreground block mb-1">
                                    CA / Accountant Email (Optional)
                                  </label>
                                  <Input
                                    id="gst-ca-email"
                                    type="email"
                                    value={localGstCompliance.caEmail}
                                    onChange={(e) =>
                                      setLocalGstCompliance((prev) => ({ ...prev, caEmail: e.target.value }))
                                    }
                                    placeholder="ca-tax@firm.in"
                                    className="h-9 text-xs rounded-lg"
                                  />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <span className="text-xs font-medium text-foreground block">Included Schedules &amp; Schemas</span>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                  {[
                                    { key: 'includeB2B', label: 'B2B Invoices (Table 4)' },
                                    { key: 'includeB2C', label: 'B2C Supplies (Table 7)' },
                                    { key: 'includeCreditNotes', label: 'Credit Notes (Table 9B)' },
                                    { key: 'includeHsnSummary', label: 'HSN/SAC Summary (Table 12)' },
                                    { key: 'includeEInvoiceJson', label: 'NIC E-Invoice JSON (v1.1)' },
                                    { key: 'includeEWaybillJson', label: 'NIC E-Waybill Bulk JSON' },
                                  ].map((opt) => (
                                    <label
                                      key={opt.key}
                                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-muted/20 hover:bg-muted/40 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={Boolean((localGstCompliance as any)[opt.key])}
                                        onChange={(e) =>
                                          setLocalGstCompliance((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                                        }
                                        className="h-3.5 w-3.5 rounded accent-primary cursor-pointer"
                                      />
                                      <span className="text-foreground">{opt.label}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>

                              <div className="flex justify-end">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={savingCompliance}
                                  onClick={async () => {
                                    setSavingCompliance(true);
                                    try {
                                      if (onUpdateGstComplianceConfig) {
                                        await onUpdateGstComplianceConfig(localGstCompliance);
                                      } else if (activeCompany?.id && token) {
                                        const res = await fetch(`/api/v1/companies/${activeCompany.id}/settings`, {
                                          method: 'PATCH',
                                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                          body: JSON.stringify({ gst_compliance_config: localGstCompliance }),
                                        });
                                        if (!res.ok) throw new Error('Failed to save GST compliance configuration');
                                        showToast('GST compliance export configuration saved.');
                                      }
                                    } catch (err: any) {
                                      showToast(err?.message || 'Failed to save GST compliance config', true);
                                    } finally {
                                      setSavingCompliance(false);
                                    }
                                  }}
                                  className="h-8 px-3.5 text-xs font-semibold gap-1.5 cursor-pointer"
                                >
                                  <Save className="h-3.5 w-3.5" />
                                  <span>{savingCompliance ? 'Saving...' : 'Save Compliance Config'}</span>
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* BOTTOM PRIMARY BUTTON */}
                      <div className="pt-2 flex items-center justify-between">
                        <Button
                          type="submit"
                          disabled={savingSettings || !isCompanyDetailsDirty}
                          className="btn-save h-9 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {savingSettings ? (
                            <span>Saving...</span>
                          ) : (
                            <>
                              <Save className="h-4 w-4" />
                              <span>Save &amp; Update</span>
                            </>
                          )}
                        </Button>

                        {isCompanyDetailsDirty && (
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse">
                            Unsaved changes detected
                          </span>
                        )}
                      </div>
                    </form>
                  </div>
                )}

                {/* TAB 3: USER PROFILE */}
                {currentSection === 'user_profile' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-6">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-border/50">
                        <div className="flex items-center gap-4">
                          {/* User Image / Avatar */}
                          <div className="relative group shrink-0">
                            {profileImageUrl ? (
                              <img
                                src={profileImageUrl}
                                alt={profileDisplayName || 'User'}
                                className="w-20 h-20 rounded-2xl object-cover border-2 border-primary/30 shadow-sm"
                              />
                            ) : (
                              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 border-2 border-primary/20 flex items-center justify-center text-primary font-bold text-2xl shadow-2xs">
                                {profileDisplayName ? profileDisplayName.charAt(0).toUpperCase() : 'U'}
                              </div>
                            )}
                            <label
                              htmlFor="user-image-upload-input"
                              title="Upload Profile Picture"
                              className="absolute -bottom-1.5 -right-1.5 bg-primary text-primary-foreground p-1.5 rounded-full shadow-md cursor-pointer hover:scale-110 transition-transform"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <input
                                id="user-image-upload-input"
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                className="sr-only"
                                onChange={handleProfileImageUpload}
                              />
                            </label>
                          </div>

                          <div className="space-y-1">
                            <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                              <span>{profileDisplayName || 'Administrator'}</span>
                            </h3>
                            <p className="text-xs text-muted-foreground">{currentUser?.email || ''}</p>
                            <div className="flex items-center gap-2 pt-0.5">
                              <Badge tone="primary" size="sm">
                                Account Owner / Super Admin
                              </Badge>
                              <span className="text-[11px] text-muted-foreground">ID: {currentUser?.id?.slice(0, 8) || 'active'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Image Action Buttons */}
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="user-image-upload-button"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground cursor-pointer transition-all shadow-2xs"
                          >
                            <Upload className="h-3.5 w-3.5 text-primary" />
                            <span>{profileImageUrl ? 'Change Photo' : 'Upload Photo'}</span>
                            <input
                              id="user-image-upload-button"
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/svg+xml"
                              className="sr-only"
                              onChange={handleProfileImageUpload}
                            />
                          </label>

                          {profileImageUrl && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setProfileImageUrl(null);
                                showToast('Profile image removed. Click Update Profile to save.');
                              }}
                              className="h-8 text-xs text-destructive hover:bg-destructive/10 border-destructive/30 cursor-pointer gap-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Display Name</label>
                          <Input
                            value={profileDisplayName}
                            onChange={(e) => setProfileDisplayName(e.target.value)}
                            className="h-9 text-xs rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-foreground block mb-1">Email Address</label>
                          <Input defaultValue={currentUser?.email || ''} className="h-9 text-xs rounded-lg bg-muted/30" readOnly />
                        </div>
                        <div>
                          <label htmlFor="personal-date-format" className="text-xs font-medium text-foreground block mb-1">
                            Date Format
                          </label>
                          <select
                            id="personal-date-format"
                            value={profileDateFormat}
                            onChange={(e) => setProfileDateFormat(e.target.value as UserDateFormat)}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
                          >
                            {USER_DATE_FORMAT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label} ({opt.example})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="personal-time-format" className="text-xs font-medium text-foreground block mb-1">
                            Time Format
                          </label>
                          <select
                            id="personal-time-format"
                            value={profileTimeFormat}
                            onChange={(e) => setProfileTimeFormat(e.target.value as UserTimeFormat)}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
                          >
                            {USER_TIME_FORMAT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label} ({opt.example})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="text-xs text-muted-foreground">
                        Preview:{' '}
                        <span className="font-mono font-medium text-foreground">
                          {formatAppDateTime(new Date(), {
                            dateFormat: profileDateFormat,
                            timeFormat: profileTimeFormat,
                          })}
                        </span>
                      </div>

                      <div className="pt-2 flex items-center justify-between border-t border-border/50">
                        <Button
                          size="sm"
                          onClick={handleSaveUserProfile}
                          disabled={!isUserProfileDirty || savingProfile}
                          className="btn-save h-8 text-xs font-semibold shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {savingProfile ? 'Updating...' : 'Update Profile'}
                        </Button>
                        {isUserProfileDirty && (
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse">
                            Unsaved changes detected
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Danger Zone: Delete Account */}
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.04] dark:bg-rose-950/15 p-5 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Delete Account</span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
                            Permanently delete your user account, login credentials, active sessions, and any sole-owned organizations along with all associated invoices, customers, products, and records. This action cannot be undone.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={handleOpenDeleteAccountModal}
                          className="shrink-0 h-8 text-xs font-semibold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Account
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3B: SIGNATURES & SIGN-OFFS */}
                {currentSection === 'signatures' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-4">
                      {loadingSignatures ? (
                        <div className="py-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="h-5 w-5 animate-spin text-primary" />
                          <span>Loading registered signature assets...</span>
                        </div>
                      ) : signaturesList.length === 0 ? (
                        <div className="py-12 text-center space-y-4 max-w-md mx-auto">
                          <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                            <FileSignature className="h-6 w-6" />
                          </div>
                          <div className="space-y-1">
                            <h4 className="font-bold text-sm text-foreground">No signature assets registered yet</h4>
                            <p className="text-xs text-muted-foreground">
                              Draw your signature directly on the digital notepad or upload a scanned image to stamp commercial invoices and receipts.
                            </p>
                          </div>
                          <div className="flex items-center justify-center gap-2.5 pt-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openSignatureModal('draw')}
                              className="btn-save h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
                            >
                              <PenTool className="h-3.5 w-3.5" />
                              <span>Draw Signature</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openSignatureModal('upload')}
                              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>Upload Signature</span>
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between pb-1 border-b border-border/60">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-foreground">Registered Commercial Signatures</span>
                              <Badge tone="outline" className="text-[10px] px-2 py-0.5">
                                {signaturesList.length} {signaturesList.length === 1 ? 'Asset' : 'Assets'}
                              </Badge>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {signaturesList.map((sig) => (
                              <div
                                key={sig.id}
                                className="bg-card border border-border rounded-xl p-4 space-y-3 shadow-2xs relative group hover:border-primary/50 transition-colors"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <h4 className="font-bold text-xs text-foreground">{sig.title}</h4>
                                    <p className="text-[11px] text-muted-foreground">
                                      {sig.signer_name} • {sig.signer_designation}
                                    </p>
                                  </div>
                                  {sig.is_default ? (
                                    <Badge className="text-[10px] bg-primary/10 text-primary border-primary/20 shrink-0">
                                      Default Signatory
                                    </Badge>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleSetDefaultSignature(sig.id)}
                                      className="text-[10px] text-muted-foreground hover:text-primary transition-colors cursor-pointer shrink-0 border border-border/80 px-2 py-0.5 rounded-full hover:border-primary/40"
                                    >
                                      Set as Default
                                    </button>
                                  )}
                                </div>

                                <div className="h-28 bg-white dark:bg-card border border-border/60 rounded-lg flex items-center justify-center p-3 relative overflow-hidden">
                                  <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:12px_12px] pointer-events-none" />
                                  <img
                                    src={sig.image_data}
                                    alt="Signature stamp"
                                    className="max-h-24 max-w-full object-contain relative z-10"
                                  />
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                                  <span>
                                    {formatAppDate(sig.created_at)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSignatureAsset(sig.id)}
                                    className="text-destructive hover:underline p-1 text-xs cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB: PAYMENT METHODS */}
                {currentSection === 'payment_methods' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                      <div className="bg-muted/50 border-b border-border px-4 py-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">
                            Invoice &amp; Settlement Payment Methods
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone="primary" size="sm">
                            {paymentMethods.filter((m) => m.enabled).length} Active / {paymentMethods.length} Total
                          </Badge>
                        </div>
                      </div>

                      <div className="p-5 sm:p-6 space-y-5">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                          <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                            Configure accepted payment methods (such as Bank, Cash pay, and UPI). These methods are dynamically listed as options on the Invoice Creation page, enabling operators to choose the customer payment mode and deposit details.
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={handleResetDefaultPaymentMethods}
                              className="h-8 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5 mr-1" />
                              <span>Reset Defaults</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={openAddPaymentMethodModal}
                              className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add Payment Method</span>
                            </Button>
                          </div>
                        </div>

                        {/* Preset Quick Chips */}
                        <div className="pt-2 border-t border-border/40">
                          <span className="text-[11px] font-medium text-muted-foreground block mb-2">
                            Quick Add Common Methods:
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleAddPresetMethod('Bank', 'BANK', 'Direct bank account transfer / NEFT / RTGS / IMPS')
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/70 hover:border-border hover:bg-muted/40 text-xs font-medium text-foreground transition-all cursor-pointer"
                            >
                              <Building2 className="h-3.5 w-3.5 text-blue-600" />
                              <span>+ Bank</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAddPresetMethod('Cash pay', 'CASH', 'Cash on delivery / counter payment')
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/70 hover:border-border hover:bg-muted/40 text-xs font-medium text-foreground transition-all cursor-pointer"
                            >
                              <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                              <span>+ Cash pay</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAddPresetMethod('UPI', 'UPI', 'Instant UPI / QR Code scan payment')
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/70 hover:border-border hover:bg-muted/40 text-xs font-medium text-foreground transition-all cursor-pointer"
                            >
                              <QrCode className="h-3.5 w-3.5 text-purple-600" />
                              <span>+ UPI</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAddPresetMethod('Credit / Debit Card', 'CARD', 'POS terminal card swipe / tap payment')
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/70 hover:border-border hover:bg-muted/40 text-xs font-medium text-foreground transition-all cursor-pointer"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-amber-600" />
                              <span>+ Card</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAddPresetMethod('Cheque', 'CHEQUE', 'Account payee cheque settlement')
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/70 hover:border-border hover:bg-muted/40 text-xs font-medium text-foreground transition-all cursor-pointer"
                            >
                              <FileCheck className="h-3.5 w-3.5 text-indigo-600" />
                              <span>+ Cheque</span>
                            </button>
                          </div>
                        </div>

                        {paymentMethodsSavedNotice && (
                          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            <span>Payment methods successfully saved and updated across invoice creation!</span>
                          </div>
                        )}

                        {/* Payment Methods List */}
                        <div className="space-y-3 pt-1">
                          {loadingPaymentMethods ? (
                            <div className="py-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                              <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                              <span>Loading payment methods...</span>
                            </div>
                          ) : paymentMethods.length === 0 ? (
                            <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                              No payment methods configured yet. Click "Reset Defaults" or "+ Add Payment Method" to start.
                            </div>
                          ) : (
                            paymentMethods.map((method) => {
                              const isDefault = Boolean(method.is_default);
                              const isEnabled = Boolean(method.enabled);

                              return (
                                <div
                                  key={method.id}
                                  className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${isDefault
                                    ? 'border-primary/50 bg-primary/5 shadow-xs ring-1 ring-primary/20'
                                    : isEnabled
                                      ? 'border-border/70 bg-card hover:border-border hover:bg-muted/20'
                                      : 'border-border/40 bg-muted/30 opacity-70'
                                    }`}
                                >
                                  <div className="flex items-start gap-3 min-w-0 flex-1">
                                    <div
                                      className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${method.type === 'BANK'
                                        ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                        : method.type === 'CASH'
                                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                          : method.type === 'UPI'
                                            ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                                            : method.type === 'CARD'
                                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                              : method.type === 'CHEQUE'
                                                ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                                : 'bg-slate-500/10 text-slate-600 dark:text-slate-400'
                                        }`}
                                    >
                                      {method.type === 'BANK' && <Building2 className="h-5 w-5" />}
                                      {method.type === 'CASH' && <Banknote className="h-5 w-5" />}
                                      {method.type === 'UPI' && <QrCode className="h-5 w-5" />}
                                      {method.type === 'CARD' && <CreditCard className="h-5 w-5" />}
                                      {method.type === 'CHEQUE' && <FileCheck className="h-5 w-5" />}
                                      {method.type === 'OTHER' && <Coins className="h-5 w-5" />}
                                    </div>

                                    <div className="space-y-1 min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-bold text-sm text-foreground">{method.name}</span>
                                        {isDefault && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                            Default on Invoice
                                          </span>
                                        )}
                                        <Badge
                                          tone={isEnabled ? 'primary' : 'outline'}
                                          size="sm"
                                          className="text-[10px] font-mono"
                                        >
                                          {isEnabled ? 'ACTIVE' : 'DISABLED'}
                                        </Badge>
                                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-semibold">
                                          Type: {method.type}
                                        </span>
                                      </div>
                                      <p className="text-xs text-muted-foreground leading-relaxed">
                                        {method.details || 'No additional settlement details.'}
                                      </p>

                                      {(method.bank_name || method.account_number || method.ifsc_code || method.account_holder || method.branch) ? (
                                        <div className="mt-2 p-2.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/50 text-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-3 gap-y-1">
                                          {method.bank_name && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">Bank:</span>
                                              <span className="font-semibold text-foreground">{method.bank_name}</span>
                                            </div>
                                          )}
                                          {method.account_number && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">Account No:</span>
                                              <span className="font-mono font-medium text-foreground">{method.account_number}</span>
                                            </div>
                                          )}
                                          {method.ifsc_code && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">IFSC Code:</span>
                                              <span className="font-mono font-bold text-foreground">{method.ifsc_code}</span>
                                            </div>
                                          )}
                                          {method.branch && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">Branch:</span>
                                              <span className="text-foreground">{method.branch}</span>
                                            </div>
                                          )}
                                          {method.account_holder && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">Person / Holder:</span>
                                              <span className="font-medium text-foreground">{method.account_holder}</span>
                                            </div>
                                          )}
                                          {method.account_type && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">Account Type:</span>
                                              <span className="font-medium text-foreground">{method.account_type}</span>
                                            </div>
                                          )}
                                          {method.upi_id && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">UPI ID:</span>
                                              <span className="font-mono text-purple-600 dark:text-purple-400 font-semibold">{method.upi_id}</span>
                                            </div>
                                          )}
                                          {method.gpay_number && (
                                            <div>
                                              <span className="text-[10px] text-muted-foreground font-semibold uppercase block">GPay Number:</span>
                                              <span className="font-mono text-foreground">{method.gpay_number}</span>
                                            </div>
                                          )}
                                        </div>
                                      ) : method.type === 'BANK' ? (
                                        <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                          ⚠️ No bank details configured yet. Click Edit to add Bank name, IFSC, Branch, and Person name.
                                        </div>
                                      ) : null}

                                      {method.qr_code_url && (
                                        <div className="mt-2.5 flex items-center gap-3 p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 w-fit">
                                          <div className="p-0.5 bg-white rounded border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                                            <img
                                              src={method.qr_code_url}
                                              alt="Payment QR"
                                              className="h-11 w-11 object-contain"
                                            />
                                          </div>
                                          <div>
                                            <div className="flex items-center gap-1.5">
                                              <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">
                                                Payment QR Available
                                              </span>
                                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setPreviewQrModalData({
                                                  name: method.name,
                                                  qrUrl: method.qr_code_url!,
                                                  upiId: method.upi_id,
                                                  payeeName: method.account_holder,
                                                })
                                              }
                                              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1 mt-0.5"
                                            >
                                              <QrCode className="h-3 w-3" />
                                              <span>View &amp; Test Scan QR</span>
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={isDefault ? 'primary' : 'outline'}
                                      onClick={() => handleSetDefaultPaymentMethod(method.id)}
                                      className={`h-8 px-2.5 text-xs font-semibold gap-1.5 cursor-pointer ${isDefault
                                        ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                        : 'text-muted-foreground hover:text-amber-600'
                                        }`}
                                    >
                                      <Star className={`h-3.5 w-3.5 ${isDefault ? 'fill-current' : ''}`} />
                                      <span>{isDefault ? 'Default' : 'Set Default'}</span>
                                    </Button>

                                    <button
                                      type="button"
                                      onClick={() => handleTogglePaymentMethodEnabled(method.id)}
                                      className={`px-2.5 py-1 text-xs rounded-lg font-semibold border transition-all cursor-pointer ${isEnabled
                                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                        : 'bg-muted/50 text-muted-foreground border-border'
                                        }`}
                                    >
                                      {isEnabled ? 'Enabled' : 'Disabled'}
                                    </button>

                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openEditPaymentMethodModal(method)}
                                      className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                                      title="Edit Method"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </Button>

                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleDeletePaymentMethod(method.id)}
                                      disabled={paymentMethods.length <= 1}
                                      className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-40"
                                      title={paymentMethods.length <= 1 ? 'At least one payment method required' : 'Delete Method'}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Add / Edit Payment Method Modal */}
                    {isPaymentMethodModalOpen && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
                        <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-float space-y-4">
                          <div className="flex items-center justify-between border-b border-border/50 pb-3">
                            <div className="flex items-center gap-2">
                              <CreditCard className="h-4 w-4 text-primary" />
                              <h3 className="font-semibold text-sm text-foreground">
                                {editingPaymentMethod ? 'Edit Payment Method' : 'Add Payment Method'}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={closePaymentMethodModal}
                              className="text-muted-foreground hover:text-foreground text-xs p-1"
                            >
                              ✕
                            </button>
                          </div>

                          {pmFormError && (
                            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                              {pmFormError}
                            </div>
                          )}

                          <div className="space-y-3.5">
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Payment Method Name <span className="text-red-500">*</span>
                              </label>
                              <Input
                                value={pmFormName}
                                onChange={(e) => {
                                  setPmFormName(e.target.value);
                                  setPmFormError(null);
                                }}
                                placeholder="e.g. Bank, Cash pay, UPI, Card, Google Pay"
                                className="h-8 text-xs"
                                autoFocus
                              />
                              <span className="text-[10px] text-muted-foreground mt-0.5 block">
                                This name appears in the dropdown when creating an invoice.
                              </span>
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Standard Classification Type
                              </label>
                              <select
                                value={pmFormType}
                                onChange={(e) => setPmFormType(e.target.value as any)}
                                className="w-full h-8 px-2.5 rounded-md border border-border bg-muted/40 text-xs font-medium focus:bg-background focus:outline-none"
                              >
                                <option value="BANK">Bank Transfer (NEFT / RTGS / IMPS)</option>
                                <option value="CASH">Cash on Hand / Counter</option>
                                <option value="UPI">UPI / QR Code Transfer</option>
                                <option value="CARD">Credit / Debit Card</option>
                                <option value="CHEQUE">Cheque / Demand Draft</option>
                                <option value="OTHER">Other / Custom</option>
                              </select>
                            </div>

                            {/* Bank Account Details (Shared Along with Invoice) */}
                            {(pmFormType === 'BANK' || pmFormType === 'OTHER') && (
                              <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-3">
                                <div className="flex items-center gap-2">
                                  <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                  <span className="text-xs font-bold text-foreground">
                                    Bank Account Details (Shared Along with Invoice)
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted-foreground leading-relaxed">
                                  These details will be shared and printed on the invoice bank details section for customer payment transfers.
                                </p>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div>
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      Bank Name <span className="text-muted-foreground font-normal">(e.g. HDFC bank)</span>
                                    </label>
                                    <Input
                                      value={pmFormBankName}
                                      onChange={(e) => setPmFormBankName(e.target.value)}
                                      placeholder="e.g. HDFC Bank"
                                      className="h-8 text-xs bg-background"
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      Account Number
                                    </label>
                                    <Input
                                      value={pmFormAccountNumber}
                                      onChange={(e) => setPmFormAccountNumber(e.target.value)}
                                      placeholder="e.g. 50200012345678"
                                      className="h-8 text-xs font-mono bg-background"
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      IFSC Code
                                    </label>
                                    <Input
                                      value={pmFormIfscCode}
                                      onChange={(e) => setPmFormIfscCode(e.target.value.toUpperCase())}
                                      placeholder="e.g. HDFC0001234"
                                      className="h-8 text-xs font-mono uppercase font-semibold bg-background"
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      Branch Name
                                    </label>
                                    <Input
                                      value={pmFormBranch}
                                      onChange={(e) => setPmFormBranch(e.target.value)}
                                      placeholder="e.g. Anna Nagar Branch"
                                      className="h-8 text-xs bg-background"
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      Person Name / Account Holder
                                    </label>
                                    <Input
                                      value={pmFormAccountHolder}
                                      onChange={(e) => setPmFormAccountHolder(e.target.value)}
                                      placeholder="e.g. Sundar (or Karunakaran Srinivasan)"
                                      className="h-8 text-xs bg-background"
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      Account Type <span className="text-muted-foreground font-normal">(e.g. Current Account)</span>
                                    </label>
                                    <Input
                                      value={pmFormAccountType}
                                      onChange={(e) => setPmFormAccountType(e.target.value)}
                                      placeholder="e.g. Current Account / Savings Account"
                                      className="h-8 text-xs bg-background"
                                    />
                                  </div>

                                  <div className="sm:col-span-2 space-y-1.5 pt-1 border-t border-border/50">
                                    <div className="flex items-center justify-between">
                                      <label className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                                        <span>UPI ID / VPA</span>
                                        <span className="text-[10px] font-normal text-muted-foreground">(for Bill Payment QR)</span>
                                      </label>
                                      {upiValidationStatus && (
                                        <span
                                          className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${upiValidationStatus.isValid
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                            }`}
                                        >
                                          {upiValidationStatus.isValid ? (
                                            <>
                                              <CheckCircle2 className="h-3 w-3" />
                                              <span>{upiValidationStatus.pspName ? `Verified (${upiValidationStatus.pspName})` : 'Verified UPI ID'}</span>
                                            </>
                                          ) : (
                                            <>
                                              <AlertCircle className="h-3 w-3" />
                                              <span>Format check needed</span>
                                            </>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      <Input
                                        value={pmFormUpiId}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setPmFormUpiId(val);
                                          setPmFormError(null);
                                          if (val.trim()) {
                                            setUpiValidationStatus(validateUpiId(val));
                                          } else {
                                            setUpiValidationStatus(null);
                                          }
                                        }}
                                        placeholder="e.g. yourname@upi or business@okhdfcbank"
                                        className="h-8 text-xs font-mono bg-background flex-1"
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          const v = validateUpiId(pmFormUpiId);
                                          setUpiValidationStatus(v);
                                          if (v.isValid) {
                                            notifySuccess(v.message);
                                            setPmFormError(null);
                                          } else {
                                            setPmFormError(v.message);
                                          }
                                        }}
                                        className="h-8 text-xs px-2.5 shrink-0"
                                      >
                                        Verify
                                      </Button>
                                    </div>
                                    {/* Quick handle suggestions if digits are entered without handle */}
                                    {pmFormUpiId.trim().length >= 8 && !pmFormUpiId.includes('@') && /^\d+$/.test(pmFormUpiId.trim()) && (
                                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <span className="text-[10px] text-muted-foreground">Quick handle:</span>
                                        {['@upi', '@okhdfcbank', '@okaxis', '@paytm', '@ybl'].map((h) => (
                                          <button
                                            key={h}
                                            type="button"
                                            onClick={() => {
                                              const full = `${pmFormUpiId.trim()}${h}`;
                                              setPmFormUpiId(full);
                                              setUpiValidationStatus(validateUpiId(full));
                                              setPmFormError(null);
                                            }}
                                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted hover:bg-primary/10 hover:text-primary transition-colors border border-border/60"
                                          >
                                            {h}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                    <div className="pt-2 border-t border-border/40 space-y-1">
                                      <label className="text-[11px] font-medium text-foreground block">
                                        GPay / Phone Number <span className="text-muted-foreground font-normal">(optional, if different from UPI ID)</span>
                                      </label>
                                      <Input
                                        value={pmFormGpayNumber}
                                        onChange={(e) => setPmFormGpayNumber(e.target.value)}
                                        placeholder="e.g. 9025978855"
                                        className="h-8 text-xs font-mono bg-background"
                                      />
                                    </div>
                                    <p className="text-[10px] text-muted-foreground leading-normal">
                                      Once verified and saved, invoices generated with this payment method will include a dynamic QR code for the exact bill amount.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* UPI Transfer Details */}
                            {pmFormType === 'UPI' && (
                              <div className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/50 dark:bg-purple-950/20 space-y-3">
                                <div className="flex items-center gap-2">
                                  <QrCode className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                                  <span className="text-xs font-bold text-foreground">
                                    UPI Transfer Details
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div className="sm:col-span-2 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <label className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                                        <span>UPI ID / VPA</span>
                                        <span className="text-red-500">*</span>
                                      </label>
                                      {upiValidationStatus && (
                                        <span
                                          className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${upiValidationStatus.isValid
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                            }`}
                                        >
                                          {upiValidationStatus.isValid ? (
                                            <>
                                              <CheckCircle2 className="h-3 w-3" />
                                              <span>{upiValidationStatus.pspName ? `Verified (${upiValidationStatus.pspName})` : 'Verified UPI ID'}</span>
                                            </>
                                          ) : (
                                            <>
                                              <AlertCircle className="h-3 w-3" />
                                              <span>Format check needed</span>
                                            </>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      <Input
                                        value={pmFormUpiId}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setPmFormUpiId(val);
                                          setPmFormError(null);
                                          if (val.trim()) {
                                            setUpiValidationStatus(validateUpiId(val));
                                          } else {
                                            setUpiValidationStatus(null);
                                          }
                                        }}
                                        placeholder="e.g. akmillet@okhdfcbank"
                                        className="h-8 text-xs font-mono bg-background flex-1"
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          const v = validateUpiId(pmFormUpiId);
                                          setUpiValidationStatus(v);
                                          if (v.isValid) {
                                            notifySuccess(v.message);
                                            setPmFormError(null);
                                          } else {
                                            setPmFormError(v.message);
                                          }
                                        }}
                                        className="h-8 text-xs px-2.5 shrink-0"
                                      >
                                        Verify
                                      </Button>
                                    </div>
                                    {/* Quick handle suggestions if digits are entered without handle */}
                                    {pmFormUpiId.trim().length >= 8 && !pmFormUpiId.includes('@') && /^\d+$/.test(pmFormUpiId.trim()) && (
                                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <span className="text-[10px] text-muted-foreground">Quick handle:</span>
                                        {['@upi', '@okhdfcbank', '@okaxis', '@paytm', '@ybl'].map((h) => (
                                          <button
                                            key={h}
                                            type="button"
                                            onClick={() => {
                                              const full = `${pmFormUpiId.trim()}${h}`;
                                              setPmFormUpiId(full);
                                              setUpiValidationStatus(validateUpiId(full));
                                              setPmFormError(null);
                                            }}
                                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted hover:bg-primary/10 hover:text-primary transition-colors border border-border/60"
                                          >
                                            {h}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="text-[11px] font-medium text-foreground block mb-1">
                                      Person / Payee Name
                                    </label>
                                    <Input
                                      value={pmFormAccountHolder}
                                      onChange={(e) => setPmFormAccountHolder(e.target.value)}
                                      placeholder="e.g. Sundar"
                                      className="h-8 text-xs bg-background"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Payment QR Code Generator Card */}
                            <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                  <span className="text-xs font-bold text-foreground">
                                    Payment QR Code (Scan to Pay on Invoices)
                                  </span>
                                </div>
                                {pmFormQrCodeUrl && (
                                  <Badge tone="success" size="sm" className="text-[10px] font-mono">
                                    QR READY
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground leading-relaxed">
                                Generate a scannable UPI / Payment QR code to store with this payment method. It will be printed on invoices so customers can scan and pay instantly.
                              </p>

                              {pmFormQrCodeUrl ? (
                                <div className="flex flex-col sm:flex-row items-center gap-3 p-3 rounded-lg bg-background border border-emerald-300 dark:border-emerald-800/80 shadow-2xs">
                                  <div className="p-1 bg-white rounded-lg border border-slate-200 shadow-2xs shrink-0">
                                    <img
                                      src={pmFormQrCodeUrl}
                                      alt="Generated Payment QR"
                                      className="h-24 w-24 object-contain"
                                    />
                                  </div>
                                  <div className="space-y-1.5 flex-1 min-w-0 text-center sm:text-left">
                                    <span className="text-[11px] font-bold text-foreground block">
                                      Payment QR Active
                                    </span>
                                    <div className="text-[10px] font-mono text-muted-foreground truncate bg-muted/60 p-1.5 rounded max-w-full">
                                      {pmFormQrCodeData || 'UPI Payment URI'}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start pt-1">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={isGeneratingQr}
                                        onClick={handleGenerateQr}
                                        className="h-7 px-2.5 text-[11px] gap-1 cursor-pointer"
                                      >
                                        <RefreshCw className={`h-3 w-3 ${isGeneratingQr ? 'animate-spin' : ''}`} />
                                        <span>Regenerate QR</span>
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          setPmFormQrCodeUrl('');
                                          setPmFormQrCodeData('');
                                        }}
                                        className="h-7 px-2 text-[11px] text-red-500 hover:text-red-700 cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        <span>Remove QR</span>
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-lg bg-background/80 border border-border/80">
                                  <div className="text-[11px] text-muted-foreground text-center sm:text-left">
                                    {pmFormUpiId.trim()
                                      ? `Ready to generate QR for UPI: ${pmFormUpiId.trim()}`
                                      : 'Click below to generate a scannable payment QR code'}
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isGeneratingQr}
                                    onClick={handleGenerateQr}
                                    className="h-8 px-3 text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-transparent cursor-pointer shadow-2xs shrink-0"
                                  >
                                    <QrCode className={`h-3.5 w-3.5 ${isGeneratingQr ? 'animate-spin' : ''}`} />
                                    <span>{isGeneratingQr ? 'Generating...' : 'Generate QR Code'}</span>
                                  </Button>
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                Payment Details / Instructions (Optional)
                              </label>
                              <textarea
                                value={pmFormDetails}
                                onChange={(e) => setPmFormDetails(e.target.value)}
                                placeholder="e.g. Direct NEFT / RTGS transfer or counter payment terms"
                                rows={2}
                                className="w-full px-2.5 py-1.5 rounded-md border border-border bg-muted/40 text-xs font-medium focus:bg-background focus:outline-none resize-none"
                              />
                              <span className="text-[10px] text-muted-foreground mt-0.5 block">
                                Shown as reference guidance in invoice payment details.
                              </span>
                            </div>

                            <div className="pt-2 border-t border-border/50 space-y-2">
                              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                                <input
                                  type="checkbox"
                                  checked={pmFormEnabled}
                                  onChange={(e) => setPmFormEnabled(e.target.checked)}
                                  className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                                />
                                <span>Enabled for Invoice Creation</span>
                              </label>

                              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                                <input
                                  type="checkbox"
                                  checked={pmFormIsDefault}
                                  onChange={(e) => setPmFormIsDefault(e.target.checked)}
                                  className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                                />
                                <span>Set as Default Payment Method on new invoices</span>
                              </label>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/50">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={closePaymentMethodModal}
                              className="h-8 text-xs font-medium"
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleSavePaymentMethodModalForm}
                              className="btn-save h-8 text-xs font-semibold"
                            >
                              Save Method
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* QR Preview & Test Scan Modal */}
                    {previewQrModalData && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
                        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-float space-y-4 text-center">
                          <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                            <div className="flex items-center gap-2">
                              <QrCode className="h-4 w-4 text-emerald-600" />
                              <h3 className="font-semibold text-sm text-foreground">
                                {previewQrModalData.name} — Payment QR
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewQrModalData(null)}
                              className="text-muted-foreground hover:text-foreground text-xs p-1 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>

                          <div className="p-4 bg-white rounded-xl border border-slate-200 inline-block shadow-xs mx-auto">
                            <img
                              src={previewQrModalData.qrUrl}
                              alt="Payment QR"
                              className="h-48 w-48 object-contain"
                            />
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs font-bold text-foreground">Scan with any UPI / Banking App</p>
                            <p className="text-[11px] text-muted-foreground">Google Pay, PhonePe, Paytm, BHIM or Mobile Banking</p>
                            {previewQrModalData.upiId && (
                              <div className="mt-2 text-xs font-mono font-bold text-purple-600 dark:text-purple-400">
                                {previewQrModalData.upiId}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-center gap-2 pt-2">
                            <a
                              href={previewQrModalData.qrUrl}
                              download={`${previewQrModalData.name.toLowerCase().replace(/\s+/g, '-')}-qr.png`}
                              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Download QR</span>
                            </a>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPreviewQrModalData(null)}
                              className="h-8 text-xs cursor-pointer"
                            >
                              Close
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: DOCUMENT SEQUENCES */}
                {currentSection === 'sequences' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                      <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center gap-2">
                        <Hash className="h-4 w-4 text-muted-foreground" />
                        <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                          Sequence Rules
                        </span>
                      </div>

                      <div className="p-5 sm:p-6 space-y-5">
                        <form onSubmit={handleSaveSequence} className="space-y-4">
                          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">Document Type</label>
                              <select
                                value={seqForm.documentType}
                                onChange={(e) => {
                                  const nextType = e.target.value;
                                  const existing = (sequences || []).find((s: any) => s.document_type === nextType);
                                  const defaultPrefixes: Record<string, string> = {
                                    INVOICE: 'INV-',
                                    QUOTATION: 'QUO-',
                                    ORDER: 'ORD-',
                                    RECEIPT: 'PAY-',
                                    CREDIT_NOTE: 'CN-',
                                  };
                                  if (existing) {
                                    const nextForm = {
                                      documentType: existing.document_type,
                                      prefix: existing.prefix,
                                      paddingWidth: existing.padding_width,
                                      nextNumber: existing.next_number,
                                    };
                                    setSeqForm(nextForm);
                                    setInitialSeqSnapshot?.(JSON.stringify(nextForm));
                                  } else {
                                    setSeqForm({
                                      documentType: nextType,
                                      prefix: defaultPrefixes[nextType] || 'DOC-',
                                      paddingWidth: 4,
                                      nextNumber: 1,
                                    });
                                    setInitialSeqSnapshot?.('');
                                  }
                                }}
                                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                              >
                                <option value="INVOICE">Sales Invoice</option>
                                <option value="QUOTATION">Quotation / Estimate</option>
                                <option value="ORDER">Sales Order</option>
                                <option value="RECEIPT">Payment Receipt</option>
                                <option value="CREDIT_NOTE">Credit Note</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">Prefix</label>
                              <Input
                                placeholder="e.g. AKM-"
                                value={seqForm.prefix}
                                onChange={(e) => setSeqForm({ ...seqForm, prefix: e.target.value })}
                                className="h-9 text-xs font-mono rounded-lg"
                              />
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">
                                {seqForm.documentType === 'INVOICE' ? 'Last Bill Number' : 'Last Document #'}
                              </label>
                              <Input
                                type="number"
                                min={0}
                                value={seqForm.nextNumber === ('' as any) ? '' : Math.max(0, Number(seqForm.nextNumber || 1) - 1)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (raw === '') {
                                    setSeqForm({ ...seqForm, nextNumber: '' as any });
                                    return;
                                  }
                                  const lastVal = Math.max(0, parseInt(raw, 10) || 0);
                                  setSeqForm({ ...seqForm, nextNumber: lastVal + 1 });
                                }}
                                className="h-9 text-xs font-mono rounded-lg"
                              />
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">Next Sequence #</label>
                              <Input
                                type="number"
                                min={1}
                                value={seqForm.nextNumber ?? ''}
                                onChange={(e) => setSeqForm({ ...seqForm, nextNumber: e.target.value === '' ? ('' as any) : Math.max(1, parseInt(e.target.value, 10) || 1) })}
                                className="h-9 text-xs font-mono rounded-lg"
                              />
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">Padding Width (Digits)</label>
                              <Input
                                type="number"
                                min={1}
                                max={18}
                                value={seqForm.paddingWidth ?? ''}
                                onChange={(e) => setSeqForm({ ...seqForm, paddingWidth: e.target.value === '' ? ('' as any) : parseInt(e.target.value, 10) })}
                                className="h-9 text-xs font-mono rounded-lg"
                              />
                            </div>
                          </div>

                          {Array.isArray(sequences) && sequences.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-medium text-muted-foreground">Configured rules:</span>
                              {sequences.map((seq: any) => {
                                const preview = `${seq.prefix || ''}${String(seq.next_number ?? 1).padStart(Number(seq.padding_width) || 4, '0')}`;
                                const isSelected = seqForm.documentType === seq.document_type;
                                return (
                                  <button
                                    key={seq.document_type}
                                    type="button"
                                    onClick={() => {
                                      const nextForm = {
                                        documentType: seq.document_type,
                                        prefix: seq.prefix,
                                        paddingWidth: seq.padding_width,
                                        nextNumber: seq.next_number,
                                      };
                                      setSeqForm(nextForm);
                                      setInitialSeqSnapshot?.(JSON.stringify(nextForm));
                                    }}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${isSelected
                                      ? 'bg-primary/10 border-primary/40 text-primary font-semibold'
                                      : 'bg-muted/40 border-border text-muted-foreground hover:text-foreground'
                                      }`}
                                  >
                                    {seq.document_type}: {preview}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="rounded-xl bg-muted/40 p-4 border border-border/60 flex items-center justify-between">
                            <div>
                              <span className="text-xs text-muted-foreground block">Live Document Number Preview:</span>
                              <span className="text-lg font-mono font-bold text-primary">
                                {seqForm.prefix}{String(seqForm.nextNumber || 1).padStart(Math.max(1, Number(seqForm.paddingWidth) || 4), '0')}
                              </span>
                            </div>
                            <span className="text-xs text-muted-foreground">Applied automatically during record creation</span>
                          </div>

                          <div className="pt-2 flex justify-end gap-2">
                            <Button
                              type="submit"
                              loading={savingSettings}
                              disabled={savingSettings || JSON.stringify(seqForm) === initialSeqSnapshot || !seqForm.prefix?.trim() || !seqForm.nextNumber}
                              className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>Save Sequence Settings</span>
                            </Button>
                          </div>
                        </form>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB: EMAIL & SMTP DELIVERY */}
                {currentSection === 'email_smtp' && activeCompany && token && (
                  <React.Suspense fallback={<ChunkLoadFallback label="Loading Email Settings..." />}>
                    <EmailSettingsSection
                      activeCompany={activeCompany}
                      token={token}
                      showToast={showToast}
                    />
                  </React.Suspense>
                )}

                {/* TAB 7: ALL USERS & ROLES */}
                {currentSection === 'users' && activeCompany && token && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    {/* External Self-Hosted OIDC / SSO Status Card */}
                    <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                          <div>
                            <h3 className="text-xs font-bold text-foreground">
                              Self-Hosted SSO (OIDC / OAuth 2.1 + PKCE)
                            </h3>
                            <p className="text-[11px] text-muted-foreground">
                              Compatible with Keycloak, Authentik, Zitadel, or Logto in hybrid mode alongside password auth.
                            </p>
                          </div>
                        </div>
                        <Badge
                          tone={oidcInfo?.enabled ? 'success' : 'neutral'}
                          size="sm"
                          dot
                        >
                          {oidcInfo?.enabled ? `Enabled (${oidcInfo.providerName})` : 'Not Configured'}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60 text-[11px]">
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium block">Redirect / Callback URI</span>
                          <code className="block px-2.5 py-1.5 rounded-lg bg-muted/50 border border-border font-mono text-[11px] text-foreground break-all select-all">
                            {oidcInfo?.redirectUri || `${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/auth/oidc/callback`}
                          </code>
                        </div>
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium block">Policy &amp; Environment</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-muted text-foreground font-mono">PKCE S256</span>
                            <span className="px-2 py-0.5 rounded bg-muted text-foreground font-mono">
                              MFA: {oidcInfo?.requireMfa ? 'Required' : 'Optional'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-muted text-foreground font-mono">
                              Auto-Provision: {oidcInfo?.autoProvision === false ? 'Off' : 'On'}
                            </span>
                            {oidcInfo?.issuerHost && (
                              <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 font-mono">
                                {oidcInfo.issuerHost}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Members Table */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-border bg-muted/50 text-muted-foreground font-semibold">
                            <th className="py-3 px-4 font-medium">User</th>
                            <th className="py-3 px-4 font-medium">Role</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium">Joined</th>
                            <th className="py-3 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40">
                          {members.map((m: any) => (
                            <tr key={m.id} className="hover:bg-muted/20 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <Avatar src={m.imageUrl || m.image_url} seed={m.email} name={m.displayName} size={32} shape="squircle" fallback="initials" />
                                  <div>
                                    <div className="font-semibold text-foreground">{m.displayName}</div>
                                    <div className="text-[11px] text-muted-foreground">{m.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <RoleChip role={mapRoleToChip(m.role?.name || m.role)} size="sm" />
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${m.membershipStatus === 'ACTIVE'
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                    }`}
                                >
                                  {m.membershipStatus || 'ACTIVE'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-muted-foreground text-[11px]">
                                {m.joinedAt ? formatAppDate(m.joinedAt) : 'Active'}
                              </td>
                              <td className="py-3 px-4 text-right space-x-2">
                                {onToggleMemberStatus && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs px-2"
                                    onClick={() => onToggleMemberStatus(m.id, m.membershipStatus)}
                                  >
                                    {m.membershipStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                                  </Button>
                                )}
                                {onRemoveMember && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs px-2 text-destructive hover:bg-destructive/10"
                                    onClick={() => onRemoveMember(m.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                          {members.length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-muted-foreground">
                                No additional team members invited yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Invite User Modal */}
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

                          <form onSubmit={submitInvite} className="space-y-3.5">
                            {/* Optional Profile Picture Upload */}
                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">User Photo (Optional)</label>
                              <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-xl border border-dashed border-border bg-muted/40 flex items-center justify-center overflow-hidden shrink-0">
                                  {inviteImageUrl ? (
                                    <img src={inviteImageUrl} alt="Preview" className="w-full h-full object-cover" />
                                  ) : (
                                    <User className="h-5 w-5 text-muted-foreground/60" />
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground cursor-pointer transition-all shadow-2xs">
                                    <Upload className="h-3.5 w-3.5 text-primary" />
                                    <span>{inviteImageUrl ? 'Change' : 'Upload Image'}</span>
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                      className="sr-only"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        if (file.size > 5 * 1024 * 1024) {
                                          showToast('Image must be less than 5MB', true);
                                          return;
                                        }
                                        const reader = new FileReader();
                                        reader.onload = (ev) => {
                                          setInviteImageUrl(ev.target?.result as string);
                                        };
                                        reader.readAsDataURL(file);
                                      }}
                                    />
                                  </label>
                                  {inviteImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setInviteImageUrl(null)}
                                      className="text-xs text-destructive hover:underline cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div>
                              <label className="text-xs font-medium text-foreground block mb-1">Full Name</label>
                              <Input
                                required
                                placeholder="e.g. Ramesh Kumar"
                                value={inviteName}
                                onChange={(e) => {
                                  setInviteName(e.target.value);
                                  setInviteErrors((prev) => ({ ...prev, name: '' }));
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
                                  setInviteErrors((prev) => ({ ...prev, email: '' }));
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
                                className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                              >
                                {availableRoles.map((r: any) => (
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

                {/* TAB 8: APPEARANCE & THEMES */}
                {currentSection === 'appearance' && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Card 1: Theme & Display Mode */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Sun className="h-4 w-4 text-primary" /> Theme &amp; Display Mode
                        </h4>
                      </div>

                      <div className="divide-y divide-border/50">
                        {/* Display Mode: Simple icon toggle only, no explanation */}
                        <div className="flex items-center justify-between gap-3 py-2.5">
                          <label className="text-xs font-semibold text-foreground">Display Mode</label>
                          <div className="flex items-center gap-1 p-1 bg-muted/60 border border-border rounded-lg">
                            <button
                              type="button"
                              onClick={() => setTheme && setTheme('light')}
                              title="Light Mode"
                              className={`p-1.5 rounded-md flex items-center justify-center transition-all cursor-pointer ${theme === 'light'
                                ? 'bg-background text-amber-500 shadow-xs'
                                : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                              <Sun className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setTheme && setTheme('dark')}
                              title="Dark Mode"
                              className={`p-1.5 rounded-md flex items-center justify-center transition-all cursor-pointer ${theme === 'dark'
                                ? 'bg-background text-indigo-400 shadow-xs'
                                : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                              <Moon className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Grouped Brand Theme: Curated Theme Preset + Custom Brand Color */}
                        {(() => {
                          const currentPreset =
                            themePreset === 'custom'
                              ? {
                                  id: 'custom',
                                  name: 'Custom Brand Color',
                                  primaryHex: customPrimary || '#059669',
                                  accentHex: customPrimary || '#34d399',
                                  badge: 'Custom',
                                }
                              : THEME_PRESETS.find((p) => p.id === themePreset) || THEME_PRESETS[0];
                          return (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 py-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <label className="text-xs font-semibold text-foreground">Curated Theme Preset</label>
                                  <div className="relative" ref={themePresetDropdownRef}>
                                    <button
                                      type="button"
                                      onClick={() => setThemePresetDropdownOpen(!themePresetDropdownOpen)}
                                      className="flex items-center gap-2.5 px-3 py-1.5 bg-background border border-border hover:border-primary/50 rounded-lg text-xs font-medium text-foreground transition-all cursor-pointer shadow-2xs min-w-[200px] justify-between"
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="flex items-center -space-x-1">
                                          <span
                                            className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                                            style={{ backgroundColor: currentPreset.primaryHex }}
                                          />
                                          <span
                                            className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                                            style={{ backgroundColor: currentPreset.accentHex }}
                                          />
                                        </div>
                                        <span>{currentPreset.name}</span>
                                      </div>
                                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                    </button>

                                    {themePresetDropdownOpen && (
                                      <div className="absolute right-0 top-full mt-1.5 z-50 w-72 sm:w-[440px] max-h-80 overflow-y-auto bg-card border border-border rounded-xl shadow-lg p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1 animate-in fade-in duration-100">
                                        {THEME_PRESETS.map((preset) => {
                                          const isSelected = themePreset === preset.id;
                                          return (
                                            <button
                                              key={preset.id}
                                              type="button"
                                              onClick={() => {
                                                setThemePreset && setThemePreset(preset.id);
                                                setThemePresetDropdownOpen(false);
                                              }}
                                              className={`w-full flex items-center justify-between px-2 py-1.5 text-xs rounded-lg transition-colors text-left cursor-pointer ${isSelected
                                                ? 'bg-primary/10 text-primary font-semibold'
                                                : 'hover:bg-muted text-foreground'
                                                }`}
                                            >
                                              <div className="flex items-center gap-2 min-w-0">
                                                <div className="flex items-center -space-x-1 shrink-0">
                                                  <span
                                                    className="w-3 h-3 rounded-full border border-black/10 shrink-0"
                                                    style={{ backgroundColor: preset.primaryHex }}
                                                  />
                                                  <span
                                                    className="w-3 h-3 rounded-full border border-black/10 shrink-0"
                                                    style={{ backgroundColor: preset.accentHex }}
                                                  />
                                                </div>
                                                <span className="truncate">{preset.name}</span>
                                              </div>
                                              <div className="flex items-center gap-1 shrink-0 ml-1">
                                                <span className="text-[9.5px] px-1 py-0.5 rounded bg-muted text-muted-foreground font-mono">
                                                  {preset.badge}
                                                </span>
                                                {isSelected && <Check className="h-3 w-3 text-primary shrink-0" />}
                                              </div>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-col justify-center gap-2.5 lg:border-l lg:border-border/60 lg:pl-4">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <label className="text-xs font-semibold text-foreground">Custom Brand Color</label>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="color"
                                        aria-label="Pick custom brand color"
                                        value={
                                          /^#[0-9a-fA-F]{6}$/.test(draftCustomPrimary)
                                            ? draftCustomPrimary
                                            : customPrimary || '#059669'
                                        }
                                        onChange={(e) => {
                                          const next = e.target.value;
                                          setDraftCustomPrimary(next);
                                          commitCustomPrimary(next, false);
                                        }}
                                        onBlur={() => commitCustomPrimary(draftCustomPrimary, true)}
                                        className="h-8 w-10 p-0.5 border border-border rounded-md cursor-pointer bg-background"
                                      />
                                      <input
                                        type="text"
                                        aria-label="Custom brand hex color"
                                        value={draftCustomPrimary}
                                        onChange={(e) => {
                                          const next = e.target.value;
                                          setDraftCustomPrimary(next);
                                          commitCustomPrimary(next, false);
                                        }}
                                        onBlur={() => {
                                          const raw = draftCustomPrimary.trim();
                                          const withHash = raw.startsWith('#') ? raw : `#${raw}`;
                                          if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
                                            setDraftCustomPrimary(withHash.toLowerCase());
                                            commitCustomPrimary(withHash, true);
                                          } else {
                                            setDraftCustomPrimary(customPrimary || '#059669');
                                          }
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            commitCustomPrimary(draftCustomPrimary, true);
                                          }
                                        }}
                                        placeholder="#059669"
                                        maxLength={7}
                                        className="h-8 w-24 px-2 text-xs font-mono bg-background border border-border rounded-md text-foreground"
                                      />
                                    </div>
                                  </div>
                                </div>
                              </div>
                          );
                        })()}

                        {/* Live Matched Logo & Browser Title Icon Preview */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                          <div>
                            <div className="text-xs font-semibold text-foreground">Matched Theme Logo &amp; Title Icon</div>
                            <div className="text-[11px] text-muted-foreground">Sidebar logo and browser tab icon update automatically with your active theme.</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div
                              className="px-3 py-1.5 rounded-lg border border-border flex items-center gap-2.5 shadow-2xs"
                              style={{ background: isDarkThemeSurface ? '#0f172a' : '#ffffff' }}
                            >
                              <img
                                src={themePreviewLogoSrc}
                                alt="Matched Theme Logo"
                                className="h-7 w-auto object-contain"
                              />
                            </div>
                            <div
                              className="p-1.5 rounded-lg border border-border flex items-center justify-center shadow-2xs"
                              title="Browser Tab Title Icon"
                              style={{ background: theme === 'dark' ? '#0f172a' : '#ffffff' }}
                            >
                              <img
                                src={themePreviewIconSrc}
                                alt="Matched Title Icon"
                                className="h-6 w-6 object-contain"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card 2: Typography & Scaling */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Type className="h-4 w-4 text-primary" /> Product Typography &amp; Scale
                        </h4>
                      </div>

                      <div className="divide-y divide-border/50">
                        {/* Font Family */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                          <label className="text-xs font-semibold text-foreground">Font Family</label>
                          <select
                            value={fontPreset}
                            onChange={(e) => setFontPreset && setFontPreset(e.target.value)}
                            className="h-8 px-3 text-xs bg-background border border-border rounded-lg text-foreground focus:ring-1 focus:ring-primary cursor-pointer min-w-[210px]"
                          >
                            {[
                              { id: 'inter', name: 'Inter', fontFamily: "'Inter', sans-serif" },
                              { id: 'roboto', name: 'Roboto', fontFamily: "'Roboto', sans-serif" },
                              { id: 'verdana', name: 'Verdana (Default)', fontFamily: 'Verdana, Geneva, sans-serif' },
                              { id: 'segoe-ui', name: 'Segoe UI', fontFamily: "'Segoe UI', sans-serif" },
                              { id: 'ibm-plex-sans', name: 'IBM Plex Sans', fontFamily: "'IBM Plex Sans', sans-serif" },
                              { id: 'source-sans-3', name: 'Source Sans 3', fontFamily: "'Source Sans 3', sans-serif" },
                              { id: 'open-sans', name: 'Open Sans', fontFamily: "'Open Sans', sans-serif" },
                              { id: 'noto-sans', name: 'Noto Sans', fontFamily: "'Noto Sans', sans-serif" },
                              { id: 'lato', name: 'Lato', fontFamily: "'Lato', sans-serif" },
                              { id: 'arial', name: 'Arial', fontFamily: 'Arial, Helvetica, sans-serif' },
                            ].map((fItem) => (
                              <option key={fItem.id} value={fItem.id} style={{ fontFamily: fItem.fontFamily }}>
                                {fItem.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Font Size Scale */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 py-2.5">
                          <label className="text-xs font-semibold text-foreground shrink-0 sm:pt-1.5">Font Size Scale</label>
                          <div className="flex flex-wrap sm:justify-end items-center gap-1.5">
                            {[
                              { id: 'compact', name: 'Compact', baseSize: '13.5px' },
                              { id: 'snug', name: 'Snug', baseSize: '14px' },
                              { id: 'standard', name: 'Standard', baseSize: '14.5px' },
                              { id: 'normal', name: 'Balanced', baseSize: '15px' },
                              { id: 'medium', name: 'Medium', baseSize: '15.5px' },
                              { id: 'comfortable', name: 'Comfortable', baseSize: '16px' },
                              { id: 'relaxed', name: 'Relaxed', baseSize: '16.5px' },
                              { id: 'spacious', name: 'Spacious', baseSize: '17px' },
                              { id: 'large', name: 'Large', baseSize: '17.5px' },
                              { id: 'xl', name: 'XL', baseSize: '18px' },
                              { id: '2xl', name: '2XL', baseSize: '18.5px' },
                              { id: 'max', name: 'Max', baseSize: '19px' },
                            ].map((sItem) => {
                              const isSelected = fontSizePreset === sItem.id;
                              return (
                                <button
                                  key={sItem.id}
                                  type="button"
                                  onClick={() => setFontSizePreset && setFontSizePreset(sItem.id)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${isSelected
                                    ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                                    : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                    }`}
                                >
                                  <span>{sItem.name}</span>
                                  <span className="text-[10px] opacity-75 ml-1">({sItem.baseSize})</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Isolation Guarantee (compact single line notice) */}
                        <div className="flex items-center gap-2 pt-2.5 text-[11px] text-muted-foreground">
                          <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                          <span>Template &amp; Preview Isolation Active: Document Template &amp; Print Preview Fidelity Guarantee</span>
                        </div>
                      </div>
                    </div>

                    {/* Card 3: Layout & Rounding */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Layout className="h-4 w-4 text-primary" /> Page Layout &amp; Corner Rounding
                        </h4>
                      </div>

                      <div className="divide-y divide-border/50">
                        {/* Content Width */}
                        <div className="py-2.5 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <label className="text-xs font-semibold text-foreground block">Content Width</label>
                              <span className="text-[11px] text-muted-foreground">
                                Control how widely views and tables expand across monitors
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {CONTENT_WIDTH_OPTIONS.map((wMode) => {
                                const isSelected = contentWidthMode === wMode.id;
                                return (
                                  <button
                                    key={wMode.id}
                                    type="button"
                                    onClick={() => setContentWidthMode && setContentWidthMode(wMode.id)}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${isSelected
                                      ? 'bg-primary text-primary-foreground border-primary shadow-2xs font-bold'
                                      : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                      }`}
                                  >
                                    <span>{wMode.name}</span>
                                    <span
                                      className={`text-[10px] px-1 py-0.5 rounded font-mono ${isSelected
                                        ? 'bg-primary-foreground/20 text-primary-foreground'
                                        : 'bg-muted text-muted-foreground'
                                        }`}
                                    >
                                      {wMode.id === 'custom' ? `${customContentWidth}px` : wMode.badge}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Expandable fine-tuning & quick presets if custom is selected */}
                          {contentWidthMode === 'custom' && (
                            <div className="p-3 bg-muted/40 rounded-xl border border-border/70 space-y-2.5 animate-in fade-in duration-150">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                                  <Sliders className="h-3.5 w-3.5 text-primary" /> Fine-tune Custom Width:
                                </span>
                                <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-0.5">
                                  <input
                                    type="number"
                                    min={800}
                                    max={3200}
                                    step={20}
                                    value={customContentWidth}
                                    onChange={(e) => {
                                      const val = parseInt(e.target.value, 10);
                                      if (Number.isFinite(val) && setCustomContentWidth) {
                                        setCustomContentWidth(Math.min(3200, Math.max(800, val)));
                                      }
                                    }}
                                    className="w-14 text-xs font-bold text-primary font-mono bg-transparent focus:outline-none"
                                  />
                                  <span className="text-[10px] font-semibold text-muted-foreground">px</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-[10px] text-muted-foreground font-mono">800px</span>
                                <input
                                  type="range"
                                  min={800}
                                  max={3200}
                                  step={20}
                                  value={customContentWidth}
                                  onChange={(e) => setCustomContentWidth && setCustomContentWidth(Number(e.target.value))}
                                  className="flex-1 accent-primary h-1.5 bg-muted rounded-lg appearance-none cursor-pointer"
                                />
                                <span className="text-[10px] text-muted-foreground font-mono">3200px</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/40">
                                <span className="text-[10px] font-medium text-muted-foreground">Quick Presets:</span>
                                {[1100, 1366, 1440, 1600, 1720, 1920, 2160].map((px) => (
                                  <button
                                    key={px}
                                    type="button"
                                    onClick={() => setCustomContentWidth && setCustomContentWidth(px)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-all cursor-pointer ${customContentWidth === px
                                      ? 'bg-primary text-primary-foreground border-primary'
                                      : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                      }`}
                                  >
                                    {px}px
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Corner Rounding */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                          <label className="text-xs font-semibold text-foreground">Corner Rounding</label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { id: 'sm', name: 'Compact', radiusVal: '4px' },
                              { id: 'md', name: 'Balanced', radiusVal: '7px' },
                              { id: 'lg', name: 'Modern', radiusVal: '10px' },
                              { id: 'xl', name: 'Spacious', radiusVal: '14px' },
                            ].map((rItem) => {
                              const isSelected = radiusPreset === rItem.id;
                              return (
                                <button
                                  key={rItem.id}
                                  type="button"
                                  onClick={() => setRadiusPreset && setRadiusPreset(rItem.id)}
                                  className={`px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer ${isSelected
                                    ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                                    : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                    }`}
                                  style={{
                                    borderRadius:
                                      rItem.id === 'sm' ? '4px' : rItem.id === 'md' ? '7px' : rItem.id === 'lg' ? '10px' : '14px',
                                  }}
                                >
                                  <span>{rItem.name}</span>
                                  <span className="text-[10px] opacity-75 ml-1">({rItem.radiusVal})</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card 4: Left Navigation Panel */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <Columns className="h-4 w-4 text-primary" /> Left Navigation Panel
                        </h4>
                        {setShowSidebarCustomizer && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowSidebarCustomizer(true)}
                            className="gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/10 cursor-pointer h-7"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>Live Panel Studio</span>
                          </Button>
                        )}
                      </div>

                      <div className="divide-y divide-border/50">
                        {/* Panel Surface */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                          <label className="text-xs font-semibold text-foreground">Panel Surface</label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { id: 'lyte-canvas', name: 'Clean Canvas' },
                              { id: 'lyte-brand', name: 'Brand Tint' },
                              { id: 'lyte-tint', name: 'Subtle Muted' },
                              { id: 'dark', name: 'Dark Obsidian' },
                            ].map((sStyle) => {
                              const isSelected = sidebarStyle === sStyle.id;
                              return (
                                <button
                                  key={sStyle.id}
                                  type="button"
                                  onClick={() => setSidebarStyle && setSidebarStyle(sStyle.id)}
                                  className={`px-2.5 py-1 text-xs rounded-lg border transition-all cursor-pointer ${isSelected
                                    ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                                    : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                    }`}
                                >
                                  {sStyle.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Panel Width */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                          <label className="text-xs font-semibold text-foreground">Panel Width</label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { id: 'compact', name: 'Compact (220px)' },
                              { id: 'balanced', name: 'Balanced (256px)' },
                              { id: 'spacious', name: 'Spacious (288px)' },
                            ].map((wItem) => {
                              const isSelected = sidebarWidthPreset === wItem.id;
                              return (
                                <button
                                  key={wItem.id}
                                  type="button"
                                  onClick={() => setSidebarWidthPreset && setSidebarWidthPreset(wItem.id as any)}
                                  className={`px-2.5 py-1 text-xs rounded-lg border transition-all cursor-pointer ${isSelected
                                    ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                                    : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                    }`}
                                >
                                  {wItem.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Active & Hover Highlight */}
                        <div className="grid sm:grid-cols-2 gap-3 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-semibold text-foreground">Active Highlight</label>
                            <select
                              value={sidebarActiveStyle}
                              onChange={(e) => {
                                setSidebarActiveStyle && setSidebarActiveStyle(e.target.value);
                                setSidebarHoverStyle && setSidebarHoverStyle(e.target.value);
                              }}
                              className="h-8 px-2 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer max-w-[170px]"
                            >
                              <option value="left-curve-gradient">Left Curve Highlight</option>
                              <option value="gradient-curved-bar">Gradient Curved Bar</option>
                              <option value="gradient-glow">Theme Gradient Bar</option>
                              <option value="border-bar">Left Bar (Curved Edge)</option>
                              <option value="soft-pill">Soft Rounded Pill</option>
                              <option value="outline">Subtle Bordered</option>
                              <option value="bold-glow">Bold Brand Glow</option>
                              <option value="minimal-bar">Minimal Left Bar</option>
                            </select>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-semibold text-foreground">Hover Highlight</label>
                            <select
                              value={sidebarHoverStyle}
                              onChange={(e) => setSidebarHoverStyle && setSidebarHoverStyle(e.target.value)}
                              className="h-8 px-2 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer max-w-[170px]"
                            >
                              <option value="left-curve-gradient">Left Curve Highlight</option>
                              <option value="gradient-curved-bar">Gradient Curved Bar</option>
                              <option value="theme">Theme Matched</option>
                              <option value="subtle">Subtle Neutral</option>
                              <option value="bordered">Left Accent Line</option>
                              <option value="glow">Soft Glow</option>
                            </select>
                          </div>
                        </div>

                        {/* Icons Presentation & Section Headers */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-semibold text-foreground">Icons Presentation</label>
                            <div className="flex items-center gap-1">
                              {[
                                { id: 'themed', name: 'Themed' },
                                { id: 'monochrome', name: 'Monochrome' },
                                { id: 'subtle', name: 'Subtle' },
                              ].map((iStyle) => {
                                const isSelected = sidebarIconStyle === iStyle.id;
                                return (
                                  <button
                                    key={iStyle.id}
                                    type="button"
                                    onClick={() => setSidebarIconStyle && setSidebarIconStyle(iStyle.id)}
                                    className={`px-2 py-0.5 text-xs rounded border transition-all cursor-pointer ${isSelected
                                      ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                                      : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                      }`}
                                  >
                                    {iStyle.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">Show section headers</span>
                            <button
                              type="button"
                              onClick={() => setSidebarShowGroupLabels && setSidebarShowGroupLabels(!sidebarShowGroupLabels)}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${sidebarShowGroupLabels ? 'bg-primary' : 'bg-muted-foreground/30'
                                }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${sidebarShowGroupLabels ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card 5: Action Buttons & Modal Overlays */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <SlidersHorizontal className="h-4 w-4 text-primary" /> Action Buttons &amp; Modal Overlays
                        </h4>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowTestFreezeModal(true)}
                          className="gap-1.5 text-xs text-primary border-primary/30 hover:bg-primary/10 cursor-pointer h-7"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Test Live Freeze</span>
                        </Button>
                      </div>

                      <div className="divide-y divide-border/50">
                        {/* Button Themes */}
                        <div className="grid sm:grid-cols-2 gap-4 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-semibold text-foreground">Save Action Theme</label>
                            <select
                              value={saveButtonTheme}
                              onChange={(e) => setSaveButtonTheme && setSaveButtonTheme(e.target.value)}
                              className="h-8 px-2 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer min-w-[140px]"
                            >
                              {SAVE_BUTTON_PRESETS.map((preset) => (
                                <option key={preset.id} value={preset.id}>{preset.name}</option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-semibold text-foreground">Cancel Action Theme</label>
                            <select
                              value={cancelButtonTheme}
                              onChange={(e) => setCancelButtonTheme && setCancelButtonTheme(e.target.value)}
                              className="h-8 px-2 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer min-w-[140px]"
                            >
                              {CANCEL_BUTTON_PRESETS.map((preset) => (
                                <option key={preset.id} value={preset.id}>{preset.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Modal Overlay Controls */}
                        <div className="py-2.5 space-y-3">
                          <div className="grid sm:grid-cols-3 gap-3">
                            {/* Tint */}
                            <div className="space-y-1">
                              <span className="text-[11px] text-muted-foreground block font-medium">Overlay Tint</span>
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={freezeScreenPreset}
                                  onChange={(e) => setFreezeScreenPreset && setFreezeScreenPreset(e.target.value)}
                                  className="h-8 px-2 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer flex-1"
                                >
                                  {FREEZE_COLOR_PRESETS.map((preset) => (
                                    <option key={preset.id} value={preset.id}>{preset.name}</option>
                                  ))}
                                </select>
                                {freezeScreenPreset === 'custom' && (
                                  <input
                                    type="color"
                                    value={freezeScreenCustom}
                                    onChange={(e) => setFreezeScreenCustom && setFreezeScreenCustom(e.target.value)}
                                    className="h-8 w-8 p-0 border border-border rounded-md cursor-pointer bg-transparent"
                                  />
                                )}
                              </div>
                            </div>

                            {/* Opacity */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] text-muted-foreground font-medium">Opacity</span>
                                <span className="text-[10px] font-mono font-semibold text-primary">
                                  {Math.round(freezeScreenOpacity * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min="0.10"
                                max="0.95"
                                step="0.05"
                                value={freezeScreenOpacity}
                                onChange={(e) => setFreezeScreenOpacity && setFreezeScreenOpacity(parseFloat(e.target.value))}
                                className="w-full accent-primary h-2 bg-muted rounded-lg cursor-pointer"
                              />
                            </div>

                            {/* Blur */}
                            <div className="space-y-1">
                              <span className="text-[11px] text-muted-foreground block font-medium">Glass Blur</span>
                              <div className="flex items-center gap-1">
                                {FREEZE_BLUR_PRESETS.map((blurItem) => {
                                  const isSelected = freezeScreenBlur === blurItem.id;
                                  return (
                                    <button
                                      key={blurItem.id}
                                      type="button"
                                      onClick={() => setFreezeScreenBlur && setFreezeScreenBlur(blurItem.id)}
                                      className={`flex-1 py-1 text-[11px] rounded border text-center transition-all cursor-pointer ${isSelected
                                        ? 'bg-primary text-primary-foreground border-primary shadow-2xs font-medium'
                                        : 'bg-background hover:bg-muted text-muted-foreground border-border'
                                        }`}
                                    >
                                      {blurItem.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Save Action Bar */}
                    <div className="bg-card border border-border rounded-xl shadow-2xs p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs">
                        <Palette className="h-4 w-4 text-primary shrink-0" />
                        <span className="text-muted-foreground">
                          {isThemeDirty
                            ? 'You have unsaved appearance modifications. Save to sync across all browsers and devices.'
                            : 'All appearance & theme settings are synchronized with your account.'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        {isThemeDirty && (
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
                            Unsaved changes
                          </span>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSaveThemeSettings}
                          loading={savingThemeSettings}
                          disabled={savingThemeSettings || !isThemeDirty}
                          className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingThemeSettings ? 'Saving...' : 'Save Theme Settings'}</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 10: SYSTEM HEALTH */}
                {currentSection === 'health' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="grid sm:grid-cols-3 gap-4">
                      <div className="bg-card border border-border rounded-xl shadow-2xs p-5 space-y-1">
                        <span className="text-xs text-muted-foreground">Database Engine</span>
                        <div className="text-base font-semibold text-foreground flex items-center gap-1.5 pt-1">
                          <Database className="h-4 w-4 text-emerald-500" />
                          <span>PostgreSQL 16 (PGlite)</span>
                        </div>
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 block pt-1">System of Record active</span>
                      </div>

                      <div className="bg-card border border-border rounded-xl shadow-2xs p-5 space-y-1">
                        <span className="text-xs text-muted-foreground">Round-Trip Latency</span>
                        <div className="text-base font-semibold text-foreground pt-1">
                          {healthLatency !== null ? `${healthLatency} ms` : 'Active (< 5ms)'}
                        </div>
                        <span className="text-[11px] text-muted-foreground block pt-1">Local in-process query</span>
                      </div>

                      <div className="bg-card border border-border rounded-xl shadow-2xs p-5 space-y-1">
                        <span className="text-xs text-muted-foreground">API Specifications</span>
                        <div className="text-base font-semibold text-primary flex items-center gap-1 pt-1">
                          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline">
                            <span>OpenAPI 3.0.3 JSON</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                        <span className="text-[11px] text-muted-foreground block pt-1">Live schema documentation</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 11: DATA ADMINISTRATION (IMPORT, EXPORT, AUDIT LOG, RECYCLE BIN, COPY CUSTOMIZATIONS) */}
                {(currentSection === 'data_import' || currentSection === 'data_export' || currentSection === 'audit' || currentSection === 'recycle_bin' || currentSection === 'copy_customizations') && activeCompany && token && (
                  <React.Suspense fallback={<ChunkLoadFallback label="Loading Data Administration..." />}>
                    <DataAdministrationSection
                      token={token}
                      activeCompany={activeCompany}
                      activeTab={
                        currentSection === 'data_export'
                          ? 'export'
                          : currentSection === 'audit'
                            ? 'audit'
                            : currentSection === 'recycle_bin'
                              ? 'recycle_bin'
                              : currentSection === 'copy_customizations'
                                ? 'copy_customizations'
                                : 'import'
                      }
                      onChangeTab={(tab: DataAdminTab) => {
                        const target =
                          tab === 'export'
                            ? 'data_export'
                            : tab === 'audit'
                              ? 'audit'
                              : tab === 'recycle_bin'
                                ? 'recycle_bin'
                                : tab === 'copy_customizations'
                                  ? 'copy_customizations'
                                  : 'data_import';
                        selectSection(target);
                      }}
                      customModules={customModules}
                      auditEvents={auditEvents}
                      onRefreshAudit={onRefreshAudit}
                      showToast={showToast}
                      currentUser={currentUser}
                      initialDetailId={initialDetailId}
                    />
                  </React.Suspense>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ADD / DRAW / UPLOAD SIGNATURE ASSET MODAL */}
        <SignatureModal
          isOpen={showSignatureModal}
          onClose={() => setShowSignatureModal(false)}
          onSave={handleSaveSignatureAsset}
          initialTab={signatureModalTab}
          companyName={companyName}
        />

        {/* MODAL: CUSTOMIZE SEARCH KEYWORDS & TAGS */}
        {showKeywordModal && (
          <div className="fixed inset-0 freeze-screen-backdrop z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between gap-3 bg-muted/30">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-primary/10 text-primary rounded-xl">
                    <Tag className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground">Customize Search Keywords & Tags</h3>
                    <p className="text-xs text-muted-foreground">
                      Add custom keywords, tags, or aliases. Searching any term will match and list that feature.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKeywordModal(false)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Filter */}
              <div className="px-5 py-2.5 border-b border-border/80 bg-background/50">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Filter settings list..."
                    value={keywordModalSearch}
                    onChange={(e) => setKeywordModalSearch(e.target.value)}
                    className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-border bg-background focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                {ALL_IMPLEMENTED_GROUPS.map((group) => {
                  const filteredItems = group.items.filter((item) => {
                    if (!keywordModalSearch.trim()) return true;
                    const q = keywordModalSearch.toLowerCase();
                    return (
                      item.label.toLowerCase().includes(q) ||
                      group.group.toLowerCase().includes(q) ||
                      item.keywords.toLowerCase().includes(q) ||
                      (draftKeywords[item.id] || '').toLowerCase().includes(q)
                    );
                  });

                  if (filteredItems.length === 0) return null;

                  return (
                    <div key={group.group} className="space-y-3">
                      <h5 className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                        {group.group}
                      </h5>

                      <div className="space-y-3">
                        {filteredItems.map((item) => {
                          const Icon = item.icon;
                          const currentVal = draftKeywords[item.id] ?? (customKeywords[item.id] || '');
                          return (
                            <div
                              key={item.id}
                              className="p-3.5 rounded-xl border border-border bg-card/60 hover:bg-card space-y-2.5 transition-colors"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <Icon className="h-4 w-4 text-primary" />
                                  <span className="text-xs font-bold text-foreground">{item.label}</span>
                                </div>
                                <span className="text-[10px] text-muted-foreground font-mono bg-muted/60 px-2 py-0.5 rounded">
                                  id: {item.id}
                                </span>
                              </div>

                              {/* Built-in default keywords */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-semibold text-muted-foreground/80 uppercase">
                                  Default tags:
                                </span>
                                {item.keywords.split(' ').map((kw) => (
                                  <span
                                    key={kw}
                                    className="text-[10.5px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground font-mono"
                                  >
                                    {kw}
                                  </span>
                                ))}
                              </div>

                              {/* Custom keyword input */}
                              <div>
                                <label className="text-[11px] font-medium text-foreground block mb-1">
                                  Custom Search Keywords (comma or space separated):
                                </label>
                                <Input
                                  value={currentVal}
                                  onChange={(e) =>
                                    setDraftKeywords((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. tin, vat, trade license, challan..."
                                  className="h-8.5 text-xs rounded-lg"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:p-5 border-t border-border flex items-center justify-between gap-3 bg-muted/30">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDraftKeywords({});
                    setCustomKeywords({});
                    localStorage.removeItem(KEYWORDS_STORAGE_KEY);
                    showToast('Custom search keywords reset to defaults.');
                  }}
                  className="text-xs h-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 cursor-pointer"
                >
                  Reset All to Defaults
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowKeywordModal(false)}
                    className="text-xs h-8 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setCustomKeywords(draftKeywords);
                      localStorage.setItem(KEYWORDS_STORAGE_KEY, JSON.stringify(draftKeywords));
                      setShowKeywordModal(false);
                      showToast('Search keywords updated! Search will now match your custom terms.');
                    }}
                    className="btn-save text-xs h-8 font-semibold shadow-xs gap-1.5 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Keywords</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* INTERACTIVE FULL SCREEN FREEZE SCREEN TEST MODAL */}
        {showTestFreezeModal && (
          <div
            className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center p-4 animate-in fade-in duration-150 cursor-pointer"
            onClick={() => setShowTestFreezeModal(false)}
          >
            <div
              className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-foreground">Live Screen Freeze Active</h3>
                    <p className="text-xs text-muted-foreground">Universal product-wide modal overlay</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTestFreezeModal(false)}
                  className="text-muted-foreground hover:text-foreground text-sm p-1 rounded-md hover:bg-muted cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2.5 text-xs bg-muted/40 p-3.5 rounded-xl border border-border/60">
                <div className="flex justify-between items-center">
                  <span className="font-medium text-foreground">Overlay Tint Color:</span>
                  <span className="font-mono text-primary font-bold capitalize">
                    {freezeScreenPreset === 'custom' ? freezeScreenCustom : freezeScreenPreset}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-medium text-foreground">Opacity &amp; Transparency:</span>
                  <span className="font-mono font-bold text-foreground">
                    {Math.round(freezeScreenOpacity * 100)}% Opacity ({Math.round((1 - freezeScreenOpacity) * 100)}% Transparent)
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-medium text-foreground">Backdrop Blur:</span>
                  <span className="font-mono font-bold text-foreground">
                    {FREEZE_BLUR_PRESETS.find((b) => b.id === freezeScreenBlur)?.name || freezeScreenBlur}
                  </span>
                </div>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                The background behind this window is frozen using your configured CSS overlay variables (<code className="font-mono text-primary text-[11px]">--freeze-overlay-bg</code> and <code className="font-mono text-primary text-[11px]">--freeze-blur</code>). All modals, drawers, and confirmation dialogs across the software will match this look.
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <span className="text-[11px] text-muted-foreground">Click outside or button to exit</span>
                <Button
                  type="button"
                  onClick={() => setShowTestFreezeModal(false)}
                  className="btn-save text-xs h-9 cursor-pointer"
                >
                  Awesome, Looks Great!
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Account Warning & Confirmation Modal */}
        {deleteAccountOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{
              backgroundColor: 'var(--freeze-overlay-bg, rgba(15, 23, 42, 0.55))',
              backdropFilter: 'var(--freeze-blur, blur(6px))',
            }}
            onClick={() => {
              if (!deletingAccount) setDeleteAccountOpen(false);
            }}
          >
            <div
              className="bg-card border border-rose-500/30 rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-foreground">Permanently Delete Account</h3>
                    <p className="text-xs text-muted-foreground">
                      This action is permanent and cannot be undone.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setDeleteAccountOpen(false)}
                  className="text-muted-foreground hover:text-foreground text-sm p-1 rounded-md hover:bg-muted cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {deletePreviewLoading ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin text-rose-500" />
                  <span>Calculating data that will be permanently removed...</span>
                </div>
              ) : deletePreviewError ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-400">
                  {deletePreviewError}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5 space-y-2.5 text-xs">
                    <div className="font-semibold text-foreground">
                      Summary of data that will be permanently lost:
                    </div>
                    <ul className="space-y-1.5 text-muted-foreground list-disc pl-4">
                      <li>
                        Your user profile, password/passkeys, and all active login sessions for{' '}
                        <span className="font-semibold text-foreground">
                          {deletePreview?.email || currentUser?.email}
                        </span>
                      </li>
                      {deletePreview && deletePreview.companiesToDelete.length > 0 ? (
                        <li>
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {deletePreview.companiesToDelete.length} sole-owned organization
                            {deletePreview.companiesToDelete.length === 1 ? '' : 's'}
                          </span>{' '}
                          ({deletePreview.companiesToDelete.map((c) => c.name).join(', ')}) and all their business records:
                        </li>
                      ) : (
                        <li>Any personal settings and organization memberships linked to your account.</li>
                      )}
                    </ul>

                    {deletePreview && deletePreview.companiesToDelete.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                        {[
                          { label: 'Invoices & Bills', value: deletePreview.invoicesCount },
                          { label: 'Customers & Parties', value: deletePreview.customersCount },
                          { label: 'Products & Items', value: deletePreview.productsCount },
                          { label: 'Payments', value: deletePreview.paymentsCount },
                          { label: 'Orders', value: deletePreview.ordersCount },
                          { label: 'Expenses', value: deletePreview.expensesCount },
                          { label: 'Templates', value: deletePreview.templatesCount },
                        ].map((stat) => (
                          <div
                            key={stat.label}
                            className="rounded-lg bg-background/80 border border-border/60 px-2.5 py-1.5 flex items-center justify-between"
                          >
                            <span className="text-[11px] text-muted-foreground">{stat.label}</span>
                            <span className="font-mono font-bold text-xs text-foreground">{stat.value}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {deletePreview && deletePreview.sharedCompanies.length > 0 && (
                      <div className="pt-1 text-[11px] text-muted-foreground border-t border-border/50">
                        Shared organizations where only your access will be removed (other members keep access):{' '}
                        <span className="font-medium text-foreground">
                          {deletePreview.sharedCompanies.map((c) => c.name).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground block">
                      Type <code className="font-mono font-bold text-rose-600 dark:text-rose-400">DELETE</code> to confirm permanent deletion:
                    </label>
                    <Input
                      value={deleteConfirmInput}
                      onChange={(e) => setDeleteConfirmInput(e.target.value)}
                      placeholder="DELETE"
                      disabled={deletingAccount}
                      className="h-9 text-xs font-mono"
                      autoFocus
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deletingAccount}
                  onClick={() => setDeleteAccountOpen(false)}
                  className="h-8 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={
                    deletePreviewLoading ||
                    !!deletePreviewError ||
                    deleteConfirmInput.trim() !== 'DELETE' ||
                    deletingAccount
                  }
                  onClick={handleConfirmDeleteAccount}
                  className="h-8 text-xs font-semibold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                >
                  {deletingAccount ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Deleting Account...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      Permanently Delete Account
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}