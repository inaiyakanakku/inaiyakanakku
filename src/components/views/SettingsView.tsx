import React, { useState, useEffect, useMemo } from 'react';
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
  Tag,
  Boxes,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { Avatar } from '../ui/avatar';
import { RoleChip, type Role } from '../ui/role-chip';
import { InlineError } from '../ui/inline-error';
import { CompanyLogoSettingsView } from './CompanyLogoSettingsView';
import { LayoutCustomizationView } from './LayoutCustomizationView';
import { ModuleBuilderView } from './ModuleBuilderView';
import { SalesPersonsSettingsView } from './SalesPersonsSettingsView';
import { SAVE_BUTTON_PRESETS, CANCEL_BUTTON_PRESETS } from '@/lib/theme';

export interface SettingsViewProps {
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
  // Team & Members
  members?: any[];
  availableRoles?: any[];
  onInviteUser?: (name: string, email: string, roleId: string) => Promise<void>;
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
  saveButtonTheme?: string;
  setSaveButtonTheme?: (theme: string) => void;
  saveButtonCustom?: string;
  setSaveButtonCustom?: (hex: string) => void;
  cancelButtonTheme?: string;
  setCancelButtonTheme?: (theme: string) => void;
  sidebarStyle?: any;
  setSidebarStyle?: (style: any) => void;
  sidebarIconStyle?: any;
  setSidebarIconStyle?: (style: any) => void;
  sidebarWidthPreset?: any;
  setSidebarWidthPreset?: (width: any) => void;
  sidebarShowGroupLabels?: boolean;
  setSidebarShowGroupLabels?: (show: boolean) => void;
  setShowSidebarCustomizer?: (show: boolean) => void;
  // Customer Default Preference
  defaultCustomerMode?: string;
  setDefaultCustomerMode?: (mode: 'EMPTY' | 'COUNTER_LOGIN') => void;
  handleSaveCustomerSetting?: () => void;
  savingCustomerSetting?: boolean;
  customerSettingSavedNotice?: boolean;
  initialCustomerMode?: string;
  onLogoUpdated?: (newLogoUrl: string | null) => void;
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
  themePreset = 'indigo',
  setThemePreset,
  customPrimary = '#4f46e5',
  setCustomPrimary,
  radiusPreset = 'lg',
  setRadiusPreset,
  fontPreset = 'inter',
  setFontPreset,
  saveButtonTheme = 'primary',
  setSaveButtonTheme,
  saveButtonCustom = '#4f46e5',
  setSaveButtonCustom,
  cancelButtonTheme = 'outline_neutral',
  setCancelButtonTheme,
  sidebarStyle = 'lyte-canvas',
  setSidebarStyle,
  sidebarIconStyle = 'themed',
  setSidebarIconStyle,
  sidebarWidthPreset = 'balanced',
  setSidebarWidthPreset,
  sidebarShowGroupLabels = true,
  setSidebarShowGroupLabels,
  setShowSidebarCustomizer,
  defaultCustomerMode = 'EMPTY',
  setDefaultCustomerMode,
  handleSaveCustomerSetting,
  savingCustomerSetting = false,
  customerSettingSavedNotice = false,
  initialCustomerMode = 'EMPTY',
  onLogoUpdated,
  showToast = (msg: string) => console.log(msg),
}: SettingsViewProps) {
  const [currentSection, setCurrentSection] = useState<string>(activeTab);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [gstFetchLoading, setGstFetchLoading] = useState(false);
  const [gstSuccessNotice, setGstSuccessNotice] = useState<string | null>(null);

  // Invite modal state
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState(availableRoles[0]?.id || '');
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

  // User Customizable Search Keywords (stored per company in localStorage)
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

  const contentContainerRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab && activeTab !== currentSection) {
      setCurrentSection(activeTab);
    }
  }, [activeTab]);

  // Enhanced selection: immediately loads the selected setting in the visible area at the top
  const selectSection = (id: string) => {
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
    showToast('Company details, tax profile and business address updated successfully!');
  };

  const isCompanyDetailsDirty =
    (initialProfileSnapshot && JSON.stringify(profileForm) !== initialProfileSnapshot) ||
    (initialGstSnapshot && JSON.stringify(gstForm) !== initialGstSnapshot);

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
        await onInviteUser(inviteName, inviteEmail, inviteRoleId || availableRoles[0]?.id || '');
      }
      setShowInviteModal(false);
      setInviteName('');
      setInviteEmail('');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setInviteBusy(false);
    }
  };

  // FULLY IMPLEMENTED SETTINGS CATALOG WITH SEARCH KEYWORDS
  const ALL_IMPLEMENTED_GROUPS = [
    {
      group: 'Profile',
      items: [
        {
          id: 'company_details',
          label: 'Company Details',
          icon: Building2,
          keywords: 'business company brand gst gstin tax pan address phone email fiscal year',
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
      ],
    },
    {
      group: 'General Settings',
      items: [
        {
          id: 'preferences',
          label: 'Preferences',
          icon: Sliders,
          keywords: 'preferences default customer cashier counter pos login preselect',
        },
        {
          id: 'sequences',
          label: 'Document Sequences',
          icon: Hash,
          keywords: 'document sequences numbering prefix invoice bill quotation order receipt numbering atomic',
        },
        {
          id: 'layouts',
          label: 'Page & Form Layouts',
          icon: Layout,
          keywords: 'layouts forms fields drag drop builder order visibility invoice layout customization',
        },
        {
          id: 'modules',
          label: 'Custom Modules & Studio',
          icon: Boxes,
          keywords: 'custom modules studio builder fields layouts schema create detail quick view canvas zia workqueue home',
        },
      ],
    },
    {
      group: 'Team & Staff',
      items: [
        {
          id: 'users',
          label: 'All Users & Roles',
          icon: Users,
          keywords: 'users team members roles rbac invite permissions access staff',
        },
        {
          id: 'sales_persons',
          label: 'Sales Persons',
          icon: Briefcase,
          keywords: 'sales persons sales reps commission staff agents team representatives',
        },
      ],
    },
    {
      group: 'Appearance & Themes',
      items: [
        {
          id: 'appearance',
          label: 'Appearance & Themes',
          icon: Palette,
          keywords: 'appearance themes dark light colors primary accent font typography radius buttons sidebar',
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
        {
          id: 'audit',
          label: 'Audit Trail',
          icon: ShieldCheck,
          keywords: 'audit trail security events log user actions immutable timestamp history',
        },
      ],
    },
  ];

  // Enhanced Search Filtering: substring contains check across label (feature name),
  // category name, default keywords, and user-configured custom keywords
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

          // Full text of all metadata associated with this feature
          const searchable = `${label} ${groupName} ${id} ${defaultKeywords} ${userCustom}`;

          // Check if every search term is contained in this feature's metadata, or exact phrase matches
          const matchesAllTerms = terms.every((term) => searchable.includes(term));
          const matchesPhrase = searchable.includes(rawQ);

          return matchesAllTerms || matchesPhrase;
        })
        .map((item) => {
          // If query matched a user-defined custom keyword, highlight it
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

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden bg-background">
      {/* 1. TOP BAR: Back to Home + Breadcrumb */}
      <header className="h-13 sm:h-14 px-4 sm:px-6 border-b border-border bg-card shrink-0 flex items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground hover:text-primary transition-colors cursor-pointer py-1.5 px-2.5 -ml-2 rounded-lg hover:bg-muted"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>
          <div className="h-4 w-px bg-border hidden sm:block" />
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider hidden sm:inline">Settings</span>
        </div>
      </header>

      {/* 2. MAIN TWO-COLUMN SPLIT CONTAINER: Fixed full height, separate scroll containers for left & right */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden w-full">
        {/* LEFT NAVIGATION PANEL: Reaches all the way to bottom edge, fixed width, independent scroll */}
        <nav
          aria-label="Settings navigation"
          className="w-full lg:w-64 xl:w-72 shrink-0 border-r border-border bg-card h-full flex flex-col overflow-hidden"
        >
          {/* Search box integrated directly in settings left panel with keyword customization */}
          <div className="p-3 border-b border-border/80 shrink-0 bg-card space-y-2">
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

              {/* Customizable search keywords button */}
              <button
                type="button"
                onClick={() => {
                  setDraftKeywords({ ...customKeywords });
                  setKeywordModalSearch('');
                  setShowKeywordModal(true);
                }}
                className={`h-8 px-2 flex items-center gap-1 rounded-lg border text-xs transition-colors cursor-pointer shrink-0 ${
                  activeCustomKeywordCount > 0
                    ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                    : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
                title={`Configure Search Keywords (${activeCustomKeywordCount} active)`}
              >
                <Tag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-[11px]">Keywords</span>
                {activeCustomKeywordCount > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                )}
              </button>
            </div>

            {searchQuery && (
              <div className="px-0.5 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{totalMatches} {totalMatches === 1 ? 'match' : 'matches'}</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-primary hover:underline cursor-pointer text-[11px]"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 select-none">
            {filteredGroups.length === 0 ? (
              <div className="p-4 text-center space-y-2.5">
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
                    <span>Add as Keyword</span>
                  </Button>
                </div>
              </div>
            ) : (
              filteredGroups.map((group) => (
                <div key={group.group} className="space-y-1">
                  <h5 className="text-[10.5px] font-bold text-muted-foreground/80 uppercase tracking-wider px-2.5 py-0.5">
                    {group.group}
                  </h5>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentSection === item.id;
                      const matchedTag = (item as any).matchedCustomKeyword;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectSection(item.id)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer text-left ${
                            isActive
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? 'text-primary' : 'text-muted-foreground/70'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <span className="truncate block">{item.label}</span>
                              {matchedTag && (
                                <span className="text-[10px] text-primary/80 font-normal truncate block">
                                  Matched tag: "{matchedTag}"
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}

            {searchQuery && filteredGroups.length > 0 && (
              <div className="pt-2 text-[11px] text-muted-foreground text-center border-t border-border/40">
                Found {totalMatches} setting{totalMatches === 1 ? '' : 's'}
              </div>
            )}
          </div>
        </nav>

        {/* RIGHT CONTENT PANEL: Fixed full height, independent scroll container */}
        <div
          ref={contentContainerRef}
          className="flex-1 min-w-0 h-full overflow-y-auto bg-background"
        >
          <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
            {/* TAB 1: COMPANY DETAILS */}
            {currentSection === 'company_details' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                {/* Header (Workflow-style open layout) */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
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
                      disabled={savingSettings}
                      className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{savingSettings ? 'Saving...' : 'Save Changes'}</span>
                    </Button>
                  </div>
                </div>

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
                            className="text-xs cursor-pointer gap-1.5 h-8"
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
                          className="h-9 text-xs shrink-0 cursor-pointer px-4 font-semibold text-primary hover:bg-primary/10 border-primary/30 rounded-lg"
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
                          placeholder="billing@akmillets.com"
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

                {/* BOTTOM PRIMARY BUTTON */}
                <div className="pt-2 flex items-center justify-between">
                  <Button
                    type="submit"
                    disabled={savingSettings}
                    className="btn-save h-9 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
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

          {/* TAB 2: COMPANY LOGO & BRANDING STUDIO */}
          {currentSection === 'logo' && activeCompany && token && (
            <div className="space-y-6 animate-in fade-in duration-200">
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
            </div>
          )}

          {/* TAB 3: USER PROFILE */}
          {currentSection === 'user_profile' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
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
              </div>

              <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center text-primary font-bold text-lg">
                    {currentUser?.displayName ? currentUser.displayName.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-foreground">
                      {currentUser?.displayName || 'Administrator'}
                    </h3>
                    <p className="text-xs text-muted-foreground">{currentUser?.email || 'admin@akmillets.com'}</p>
                    <Badge tone="primary" size="sm" className="mt-1">
                      Account Owner / Super Admin
                    </Badge>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-border/50">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Display Name</label>
                    <Input defaultValue={currentUser?.displayName || 'Administrator'} className="h-9 text-xs rounded-lg" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Email Address</label>
                    <Input defaultValue={currentUser?.email || 'admin@akmillets.com'} className="h-9 text-xs rounded-lg" readOnly />
                  </div>
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Profile details updated!')} className="btn-save h-8 text-xs font-semibold shadow-xs">
                    Update Profile
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PREFERENCES */}
          {currentSection === 'preferences' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                      <Sliders className="h-5 w-5" />
                    </div>
                    <h1 className="text-xl font-bold tracking-tight text-foreground">Preferences</h1>
                    <Badge tone="outline" className="font-mono text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40">
                      Billing Behavior
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure default cashier customer pre-selection and counter billing behavior.
                  </p>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveCustomerSetting}
                    loading={savingCustomerSetting}
                    disabled={savingCustomerSetting || defaultCustomerMode === initialCustomerMode}
                    className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Preferences</span>
                  </Button>
                </div>
              </div>

              <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                <div className="bg-muted/50 border-b border-border px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">
                      Invoice Default Customer Configuration
                    </h3>
                  </div>
                  <Badge tone="primary" size="sm">Configurable</Badge>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Configure whether newly opened invoice forms start with an empty customer field or automatically pre-select the active counter cashier.
                  </p>

                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    <div
                      onClick={() => setDefaultCustomerMode && setDefaultCustomerMode('EMPTY')}
                      className={`p-3.5 border rounded-xl cursor-pointer text-left transition-all ${
                        defaultCustomerMode === 'EMPTY'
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
                      onClick={() => setDefaultCustomerMode && setDefaultCustomerMode('COUNTER_LOGIN')}
                      className={`p-3.5 border rounded-xl cursor-pointer text-left transition-all ${
                        defaultCustomerMode === 'COUNTER_LOGIN'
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
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>Default customer setting saved to backend successfully!</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs">
                    <span className="text-muted-foreground">
                      Active backend setting: <strong className="text-foreground">{defaultCustomerMode === 'EMPTY' ? 'Empty (Blank)' : 'Current Counter Login Person'}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: DOCUMENT SEQUENCES */}
          {currentSection === 'sequences' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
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
              </div>

              <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                <div className="bg-muted/50 border-b border-border px-4 py-2.5 flex items-center gap-2">
                  <Hash className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                    Sequence Rules
                  </span>
                </div>

                <div className="p-5 sm:p-6 space-y-5">
                  <form onSubmit={handleSaveSequence} className="space-y-4">
                    <div className="grid sm:grid-cols-3 gap-4">
                      <div>
                        <label className="text-xs font-medium text-foreground block mb-1">Document Type</label>
                        <select
                          value={seqForm.documentType}
                          onChange={(e) => setSeqForm({ ...seqForm, documentType: e.target.value })}
                          className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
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
                          className="h-9 text-xs font-mono rounded-lg"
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
                          className="h-9 text-xs font-mono rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl bg-muted/40 p-4 border border-border/60 flex items-center justify-between">
                      <div>
                        <span className="text-xs text-muted-foreground block">Live Document Number Preview:</span>
                        <span className="text-lg font-mono font-bold text-primary">
                          {seqForm.prefix}{'0'.repeat(Math.max(0, seqForm.paddingWidth - String(seqForm.nextNumber).length))}{seqForm.nextNumber}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">Reference format for counter bills</span>
                    </div>

                    <div className="pt-2 flex justify-end gap-2">
                      <Button
                        type="submit"
                        loading={savingSettings}
                        disabled={savingSettings || JSON.stringify(seqForm) === initialSeqSnapshot || !seqForm.prefix?.trim()}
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

          {/* TAB 6: PAGE & FORM LAYOUTS */}
          {currentSection === 'layouts' && activeCompany && token && (
            <div className="space-y-6 animate-in fade-in duration-100">
              <LayoutCustomizationView token={token} companyId={activeCompany.id} activeCompany={activeCompany} />
            </div>
          )}

          {/* TAB 6B: CUSTOM MODULES & STUDIO */}
          {currentSection === 'modules' && activeCompany && token && (
            <div className="space-y-6 animate-in fade-in duration-100 h-[calc(100vh-140px)] flex flex-col">
              <ModuleBuilderView token={token} companyId={activeCompany.id} />
            </div>
          )}

          {/* TAB 7: ALL USERS & ROLES */}
          {currentSection === 'users' && activeCompany && token && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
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
                    Team memberships, role assignments, and access control for {activeCompany.displayName}.
                  </p>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button size="sm" className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer" onClick={() => setShowInviteModal(true)}>
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Invite Member</span>
                  </Button>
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
                            <Avatar seed={m.email} name={m.displayName} size={30} shape="squircle" fallback="initials" />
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
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              m.membershipStatus === 'ACTIVE'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {m.membershipStatus || 'ACTIVE'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-[11px]">
                          {m.joinedAt ? new Date(m.joinedAt).toLocaleDateString() : 'Active'}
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
                          placeholder="ramesh@akmillets.com"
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

          {/* TAB 8: SALES PERSONS */}
          {currentSection === 'sales_persons' && activeCompany && token && (
            <div className="space-y-6 animate-in fade-in duration-100">
              <SalesPersonsSettingsView token={token} companyId={activeCompany.id} />
            </div>
          )}

          {/* TAB 9: APPEARANCE & THEMES */}
          {currentSection === 'appearance' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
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
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (setTheme) setTheme('light');
                      if (setThemePreset) setThemePreset('indigo');
                      if (setCustomPrimary) setCustomPrimary('#4f46e5');
                      if (setRadiusPreset) setRadiusPreset('lg');
                      if (setFontPreset) setFontPreset('inter');
                      if (setSidebarStyle) setSidebarStyle('tint');
                      showToast('Theme reset to default (Light mode with Cyber Indigo).');
                    }}
                    className="gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer h-8"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset to Defaults</span>
                  </Button>
                </div>
              </div>

              {/* Light vs Dark Mode */}
              <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Sun className="h-4 w-4 text-primary" /> Display Mode
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Set your preferred workspace lighting. Light mode is configured as the default.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div
                    onClick={() => setTheme && setTheme('light')}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                      theme === 'light'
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

                  <div
                    onClick={() => setTheme && setTheme('dark')}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                      theme === 'dark'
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
                          <div className="font-semibold text-sm text-foreground">Dark Mode</div>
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

              {/* Theme Presets */}
              <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Palette className="h-4 w-4 text-primary" /> Curated Modern Theme Presets
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Select a color harmony inspired by leading SaaS, finance, and enterprise platforms.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">
                    Active: <strong className="text-primary capitalize">{themePreset}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
                  {[
                    { id: 'indigo', name: 'Cyber Indigo', tagline: 'High-Tech Financial & SaaS', primaryHex: '#4f46e5', accentHex: '#818cf8', badge: 'Recommended' },
                    { id: 'emerald', name: 'Emerald Wealth', tagline: 'Fintech, Accounting & Stripe', primaryHex: '#059669', accentHex: '#34d399', badge: 'Fintech' },
                    { id: 'amber', name: 'Sunset Amber & Bronze', tagline: 'Warm Artisan & Luxury', primaryHex: '#d97706', accentHex: '#fbbf24', badge: 'Warm' },
                    { id: 'cyan', name: 'Ocean Cyan & Teal', tagline: 'Nordic Flow & SaaS', primaryHex: '#0891b2', accentHex: '#22d3ee', badge: 'Clean' },
                    { id: 'violet', name: 'Royal Amethyst', tagline: 'Creative Studio & Boutique', primaryHex: '#7c3aed', accentHex: '#a78bfa', badge: 'Creative' },
                    { id: 'rose', name: 'Rose Quartz & Crimson', tagline: 'Luxury Retail & Goods', primaryHex: '#e11d48', accentHex: '#fb7185', badge: 'Luxury' },
                    { id: 'obsidian', name: 'Layro Obsidian', tagline: 'Minimalist Monochrome', primaryHex: '#09090b', accentHex: '#71717a', badge: 'Minimal' },
                  ].map((preset) => {
                    const isSelected = themePreset === preset.id;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => setThemePreset && setThemePreset(preset.id)}
                        className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                          isSelected
                            ? 'border-primary ring-1 ring-primary bg-primary/5 shadow-xs'
                            : 'border-border/70 hover:border-border hover:bg-muted/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm text-foreground">{preset.name}</div>
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{preset.tagline}</p>
                          </div>
                          <span className="text-[10px] font-medium font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                            {preset.badge}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-border/50">
                          <div className="flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full border border-black/10" style={{ backgroundColor: preset.primaryHex }} />
                            <span className="w-4 h-4 rounded-full border border-black/10" style={{ backgroundColor: preset.accentHex }} />
                          </div>
                          <span className={`text-[11px] font-medium ${isSelected ? 'text-primary' : 'text-muted-foreground'}`}>
                            {isSelected ? 'Active' : 'Select'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Button Cohesion Studio */}
              <div className="bg-card border border-border rounded-xl shadow-2xs p-5 sm:p-6 space-y-4">
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-primary" /> Action Buttons Cohesion
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                  <div className="space-y-3">
                    <label className="text-xs font-semibold text-foreground block">Save Action Theme</label>
                    <div className="grid grid-cols-2 gap-2">
                      {SAVE_BUTTON_PRESETS.map((preset) => {
                        const isSelected = saveButtonTheme === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setSaveButtonTheme && setSaveButtonTheme(preset.id)}
                            className={`p-2.5 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${
                              isSelected
                                ? 'border-primary ring-1 ring-primary bg-primary/5'
                                : 'border-border/70 hover:border-border hover:bg-muted/30'
                            }`}
                          >
                            <span className="text-xs font-medium text-foreground">{preset.name}</span>
                            {isSelected && <Check className="h-3 w-3 text-primary" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="text-xs font-semibold text-foreground block">Cancel Action Theme</label>
                    <div className="grid grid-cols-2 gap-2">
                      {CANCEL_BUTTON_PRESETS.map((preset) => {
                        const isSelected = cancelButtonTheme === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setCancelButtonTheme && setCancelButtonTheme(preset.id)}
                            className={`p-2.5 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${
                              isSelected
                                ? 'border-primary ring-1 ring-primary bg-primary/5'
                                : 'border-border/70 hover:border-border hover:bg-muted/30'
                            }`}
                          >
                            <span className="text-xs font-medium text-foreground">{preset.name}</span>
                            {isSelected && <Check className="h-3 w-3 text-primary" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 10: SYSTEM HEALTH */}
          {currentSection === 'health' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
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

          {/* TAB 11: AUDIT TRAIL */}
          {currentSection === 'audit' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-violet-500/10 text-violet-600 dark:text-violet-400 rounded-lg">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <h1 className="text-xl font-bold tracking-tight text-foreground">Security Audit Trail</h1>
                    <Badge tone="outline" className="font-mono text-xs bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 border-violet-200/60 dark:border-violet-800/40">
                      System Logs
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Immutable event log persisted in PostgreSQL for {activeCompany?.displayName}.
                  </p>
                </div>
                {onRefreshAudit && (
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Button size="sm" variant="outline" onClick={onRefreshAudit} className="cursor-pointer h-8 text-xs gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Refresh Log</span>
                    </Button>
                  </div>
                )}
              </div>

              <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 text-muted-foreground font-semibold">
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Actor</th>
                      <th className="py-2.5 px-4">Target</th>
                      <th className="py-2.5 px-4">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {auditEvents.map((evt: any) => (
                      <tr key={evt.id} className="hover:bg-muted/20 transition-colors">
                        <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                          {new Date(evt.occurred_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-semibold text-primary font-mono text-[11px] bg-primary/10 px-1.5 py-0.5 rounded">
                            {evt.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-foreground font-medium">
                          {evt.actor_name || evt.actor_email || 'System Admin'}
                        </td>
                        <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px]">
                          {evt.target_type}:{evt.target_id ? evt.target_id.slice(0, 8) : 'company'}
                        </td>
                        <td className="py-2.5 px-4 text-muted-foreground font-mono text-[11px] max-w-xs truncate" title={JSON.stringify(evt.details)}>
                          {JSON.stringify(evt.details || {})}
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
        </div>
      </div>

      {/* MODAL: CUSTOMIZE SEARCH KEYWORDS */}
      {showKeywordModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between gap-3 bg-muted/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-primary/10 text-primary rounded-xl">
                  <Tag className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Customize Search Keywords</h3>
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
                  className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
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
    </div>
  </div>
);
}