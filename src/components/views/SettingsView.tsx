import React, { useState, useEffect } from 'react';
import {
  Building2,
  User,
  Users,
  Sliders,
  Printer,
  Barcode,
  PenTool,
  FileText,
  Bell,
  Palette,
  Layout,
  Landmark,
  Wallet,
  Receipt,
  Sparkles,
  CreditCard,
  FileSpreadsheet,
  Rocket,
  Grid,
  Star,
  Share2,
  Gift,
  Lock,
  ChevronLeft,
  Check,
  CheckCircle2,
  AlertCircle,
  Upload,
  Image as ImageIcon,
  Copy,
  ExternalLink,
  Shield,
  Plus,
  Trash2,
  Smartphone,
  Mail,
  MapPin,
  Search,
  Eye,
  SlidersHorizontal,
  RotateCcw,
  Sun,
  Moon,
  Type,
  Activity,
  Layers,
  Columns,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { CompanyLogoSettingsView } from './CompanyLogoSettingsView';
import { LayoutCustomizationView } from './LayoutCustomizationView';
import { SalesPersonsSettingsView } from './SalesPersonsSettingsView';
import { SAVE_BUTTON_PRESETS, CANCEL_BUTTON_PRESETS } from '@/lib/theme';

export interface SettingsViewProps {
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onBackToHome: () => void;
  onSubscribe?: () => void;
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
  onSubscribe,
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
  const [logoEditorOpen, setLogoEditorOpen] = useState(false);
  const [gstFetchLoading, setGstFetchLoading] = useState(false);
  const [gstSuccessNotice, setGstSuccessNotice] = useState<string | null>(null);

  // Business Type state
  const [businessType, setBusinessType] = useState<string>('Food/Beverages');
  const [brandName, setBrandName] = useState<string>(
    activeCompany?.displayName || gstProfile?.trade_name || 'AK MILLET SNACKS'
  );
  const [companyName, setCompanyName] = useState<string>(
    activeCompany?.legalName || gstProfile?.legal_name || 'AK MILLET SNACKS'
  );

  // Sync section if parent updates activeTab
  useEffect(() => {
    if (activeTab && activeTab !== currentSection) {
      setCurrentSection(activeTab);
    }
  }, [activeTab]);

  const selectSection = (id: string) => {
    setCurrentSection(id);
    if (onTabChange) {
      onTabChange(id);
    }
  };

  // Mock Fetch GST details from live portal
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
      // Auto fill details extracted from GSTIN & official jurisdiction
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

  // Combined dirty check for Company Details
  const isCompanyDetailsDirty =
    (initialProfileSnapshot && JSON.stringify(profileForm) !== initialProfileSnapshot) ||
    (initialGstSnapshot && JSON.stringify(gstForm) !== initialGstSnapshot);

  // Combined Save & Update for Company Details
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

  // Sidebar navigation structure matching the user's screenshot
  const NAV_GROUPS = [
    {
      group: 'Profile',
      items: [
        { id: 'company_details', label: 'Company Details', icon: Building2 },
        { id: 'user_profile', label: 'User Profile', icon: User },
        { id: 'all_users', label: 'All Users / Roles', icon: Users },
      ],
    },
    {
      group: 'General Settings',
      items: [
        { id: 'preferences', label: 'Preferences', icon: Sliders },
        { id: 'thermal_print', label: 'Thermal Print Settings', icon: Printer, locked: true },
        { id: 'barcode', label: 'Barcode Settings', icon: Barcode },
        { id: 'signatures', label: 'Signatures', icon: PenTool },
        { id: 'notes_terms', label: 'Notes & Terms', icon: FileText, locked: true },
        { id: 'auto_reminders', label: 'Auto Reminders', icon: Bell, locked: true },
        { id: 'appearance', label: 'Appearance & Themes', icon: Palette },
        { id: 'layouts', label: 'Page & Form Layouts', icon: Layout },
      ],
    },
    {
      group: 'Banks and Payments',
      items: [
        { id: 'banks', label: 'Banks', icon: Landmark },
        { id: 'wallet', label: 'Kanakku Wallet', icon: Wallet },
        { id: 'billing', label: 'Billing', icon: Receipt },
      ],
    },
    {
      group: 'Integrations & Apps',
      items: [
        { id: 'ai', label: 'KanakkuAI', icon: Sparkles },
        { id: 'payment_gateway', label: 'Payment Gateway', icon: CreditCard, locked: true },
        { id: 'tally', label: 'Tally Integration', icon: FileSpreadsheet, locked: true },
        { id: 'api_webhooks', label: 'API & Webhooks', icon: Rocket },
        { id: 'integrations', label: 'Integrations', icon: Grid },
      ],
    },
    {
      group: 'Others',
      items: [
        { id: 'advanced', label: 'Advanced Features', icon: Star },
        { id: 'social_links', label: 'Social Links', icon: Share2 },
        { id: 'referral', label: 'Referral', icon: Gift },
      ],
    },
  ];

  return (
    <div className="w-full max-w-[1440px] mx-auto min-h-[calc(100vh-80px)] flex flex-col space-y-5 px-3 sm:px-6 py-4 animate-in fade-in duration-150">
      {/* 1. TOP BAR: Back button and Promotion banner */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* < Back to Home */}
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors cursor-pointer py-1.5 px-2 rounded-lg hover:bg-muted/60 w-fit"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </button>

        {/* Promotion Banner */}
        <div className="flex-1 max-w-2xl bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50 dark:from-sky-950/40 dark:via-blue-950/30 dark:to-indigo-950/30 border border-sky-100 dark:border-sky-900/50 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <span className="text-xs sm:text-sm font-medium text-sky-950 dark:text-sky-200">
            Enjoy 15+ Templates, Remove Watermark &amp; more
          </span>
          <button
            type="button"
            onClick={onSubscribe || (() => selectSection('billing'))}
            className="inline-flex items-center gap-1.5 bg-white dark:bg-card text-foreground hover:bg-white/90 border border-sky-200 dark:border-sky-800 text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-2xs hover:shadow-xs transition-all cursor-pointer"
          >
            <span>Subscribe Now</span>
            <span role="img" aria-label="rocket">🚀</span>
          </button>
        </div>
      </div>

      {/* 2. MAIN TWO-COLUMN CONTAINER */}
      <div className="flex flex-col lg:flex-row items-start gap-6 pt-2">
        {/* LEFT NAVIGATION PANEL */}
        <nav
          aria-label="Settings categories"
          className="w-full lg:w-64 shrink-0 bg-card rounded-2xl border border-border/70 p-4 shadow-xs space-y-5 lg:sticky lg:top-4 select-none"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.group} className="space-y-1">
              <h5 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-2 py-1">
                {group.group}
              </h5>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSection(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer text-left ${
                        isActive
                          ? 'bg-muted/80 text-foreground font-semibold shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-primary' : 'text-muted-foreground/70'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {item.locked && (
                        <Lock className="h-3 w-3 text-muted-foreground/60 shrink-0 ml-1.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* RIGHT CONTENT PANEL */}
        <main className="flex-1 min-w-0 w-full space-y-6">
          {/* TAB 1: COMPANY DETAILS (Default Screenshot View) */}
          {currentSection === 'company_details' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Company Details
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage your brand identity, business registration, GST compliance, and billing address.
                </p>
              </div>

              {/* Logo Modal / Inline View */}
              {logoEditorOpen && activeCompany && token && (
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex items-center justify-between pb-4 border-b border-border/60 mb-4">
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-primary" /> Logo &amp; Branding Studio
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setLogoEditorOpen(false)}
                      className="cursor-pointer text-xs"
                    >
                      Done / Close
                    </Button>
                  </div>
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
                    onCancel={() => setLogoEditorOpen(false)}
                  />
                </div>
              )}

              <form onSubmit={handleSaveAllCompanyDetails} className="space-y-6">
                {/* 1. BUSINESS SECTION */}
                <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                  {/* Gray Pill Bar Header */}
                  <div className="bg-muted/60 dark:bg-muted/30 px-4 py-2.5 flex items-center gap-2 border-b border-border/50">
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
                            onClick={() => setLogoEditorOpen(true)}
                            className="w-24 h-24 rounded-2xl border-2 border-dashed border-border hover:border-primary/60 bg-muted/20 hover:bg-muted/40 p-1.5 flex flex-col items-center justify-center text-center cursor-pointer transition-all shadow-2xs group relative"
                          >
                            {companyProfile?.logo_file_id ? (
                              <img
                                src={companyProfile.logo_file_id}
                                alt="Company Logo"
                                className="w-full h-full object-contain rounded-xl"
                              />
                            ) : (
                              <div className="flex flex-col items-center justify-center text-muted-foreground">
                                <Building2 className="h-7 w-7 text-primary/70 mb-1" />
                                <span className="text-[10px] font-semibold text-primary">AK MILLET</span>
                              </div>
                            )}
                            <div className="absolute inset-0 bg-black/40 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[11px] font-medium transition-opacity">
                              Change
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
                            onClick={() => setLogoEditorOpen(true)}
                            className="text-xs cursor-pointer gap-1.5"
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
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
                <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                  {/* Gray Pill Bar Header */}
                  <div className="bg-muted/60 dark:bg-muted/30 px-4 py-2.5 flex items-center gap-2 border-b border-border/50">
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
                          className="h-10 text-xs font-mono uppercase"
                          maxLength={15}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleFetchGSTDetails}
                          loading={gstFetchLoading}
                          className="h-10 text-xs shrink-0 cursor-pointer px-4 font-semibold text-primary hover:bg-primary/10 border-primary/30"
                        >
                          Fetch Details
                        </Button>
                      </div>
                    </div>

                    {gstSuccessNotice && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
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
                          className="h-10 text-xs font-mono uppercase"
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
                          className="h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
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
                          className="h-10 text-xs bg-muted/40 font-medium"
                          title="Auto-resolved jurisdiction from GSTIN prefix"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. ADDRESS & CONTACT SECTION */}
                <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                  {/* Gray Pill Bar Header */}
                  <div className="bg-muted/60 dark:bg-muted/30 px-4 py-2.5 flex items-center gap-2 border-b border-border/50">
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="h-10 text-xs"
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
                          className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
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

                {/* BOTTOM PRIMARY BUTTON (As seen in screenshot) */}
                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer text-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {savingSettings ? (
                      <span>Saving...</span>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Save &amp; Update</span>
                      </>
                    )}
                  </button>

                  {isCompanyDetailsDirty && (
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse">
                      Unsaved changes detected
                    </span>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: USER PROFILE */}
          {currentSection === 'user_profile' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">User Profile</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage your personal account credentials, display name, and password.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center text-primary font-bold text-xl">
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
                    <Input defaultValue={currentUser?.displayName || 'Administrator'} className="h-10 text-xs" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Email Address</label>
                    <Input defaultValue={currentUser?.email || 'admin@akmillets.com'} className="h-10 text-xs" readOnly />
                  </div>
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Profile details updated!')}>
                    Update Profile
                  </Button>
                </div>
              </div>

              {/* Password Section */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <h4 className="text-sm font-semibold text-foreground">Security &amp; Password</h4>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Current Password</label>
                    <Input type="password" placeholder="••••••••" className="h-10 text-xs" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">New Password</label>
                    <Input type="password" placeholder="••••••••" className="h-10 text-xs" />
                  </div>
                </div>
                <div className="pt-2">
                  <Button variant="outline" size="sm" onClick={() => showToast('Password reset link sent to your email.')}>
                    Change Password
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ALL USERS / ROLES */}
          {currentSection === 'all_users' && activeCompany && token && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    All Users &amp; Roles
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Team members, staff permissions, and role assignments for {activeCompany.displayName}.
                  </p>
                </div>
                <Button size="sm" className="gap-1.5 cursor-pointer" onClick={() => showToast('Opening team invitation drawer...')}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Invite New User</span>
                </Button>
              </div>

              {/* Members Table */}
              <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                <div className="p-4 border-b border-border/60 bg-muted/20 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Active Team Members (3)</span>
                  <span className="text-[11px] text-muted-foreground">Standard Multi-User Workspace</span>
                </div>
                <div className="divide-y divide-border/60 text-xs">
                  <div className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-600 font-bold flex items-center justify-center text-xs">
                        👑
                      </div>
                      <div>
                        <span className="font-semibold text-foreground block">admin@akmillets.com</span>
                        <span className="text-muted-foreground text-[11px]">Primary Workspace Owner</span>
                      </div>
                    </div>
                    <Badge tone="success" size="sm">Owner (Full Access)</Badge>
                  </div>
                  <div className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-600 font-bold flex items-center justify-center text-xs">
                        💼
                      </div>
                      <div>
                        <span className="font-semibold text-foreground block">staff@akmillets.com</span>
                        <span className="text-muted-foreground text-[11px]">Counter Sales Staff</span>
                      </div>
                    </div>
                    <Badge tone="primary" size="sm">Cashier / Staff</Badge>
                  </div>
                  <div className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-purple-500/10 text-purple-600 font-bold flex items-center justify-center text-xs">
                        🏢
                      </div>
                      <div>
                        <span className="font-semibold text-foreground block">zenith.admin@zenith.com</span>
                        <span className="text-muted-foreground text-[11px]">Multi-branch Supervisor</span>
                      </div>
                    </div>
                    <Badge tone="outline" size="sm">Branch Manager</Badge>
                  </div>
                </div>
              </div>

              {/* Sales Persons Embedded */}
              <div className="pt-2">
                <SalesPersonsSettingsView token={token} companyId={activeCompany.id} />
              </div>
            </div>
          )}

          {/* TAB 4: PREFERENCES & SEQUENCES */}
          {currentSection === 'preferences' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Preferences</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  General document defaults, invoice cashier settings, and automatic sequence numbering.
                </p>
              </div>

              {/* Default Customer Configuration */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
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
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Default customer setting saved to backend successfully!</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-border/40">
                  <span className="text-xs text-muted-foreground">
                    Active backend setting: <strong className="text-foreground">{defaultCustomerMode === 'EMPTY' ? 'Empty (Blank)' : 'Current Counter Login Person'}</strong>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveCustomerSetting}
                    loading={savingCustomerSetting}
                    disabled={savingCustomerSetting || defaultCustomerMode === initialCustomerMode}
                  >
                    Save Customer Preference
                  </Button>
                </div>
              </div>

              {/* Document Sequence Numbering Form */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
                <div className="border-b border-border/60 pb-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Barcode className="h-4 w-4 text-primary" /> Document Sequences &amp; Atomic Numbering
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
                        className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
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
                        className="h-10 text-xs font-mono"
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
                        className="h-10 text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Live Preview */}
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
                    >
                      Save Sequence Settings
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 5: THERMAL PRINT SETTINGS */}
          {currentSection === 'thermal_print' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                    Thermal Print Settings <Lock className="h-4 w-4 text-amber-500" />
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure ESC/POS thermal printers, receipt roll width (80mm / 58mm), auto-cut and footer messages.
                  </p>
                </div>
                <Badge tone="warning" size="sm">Pro Feature</Badge>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-primary bg-primary/5 cursor-pointer">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-foreground">80mm (3-Inch Standard POS)</span>
                      <Check className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Recommended for retail counters, restaurants, and supermarkets. High detail with GST breakdown.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-border/70 hover:border-border cursor-pointer">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-foreground">58mm (2-Inch Mini Thermal)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Compact roll for handheld Bluetooth POS terminals and mobile delivery drivers.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <label className="text-xs font-medium text-foreground block">Custom Receipt Header</label>
                  <Input defaultValue="AK MILLET SNACKS • FRESH & CRISP" className="h-10 text-xs" />
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-medium text-foreground block">Custom Receipt Footer Message</label>
                  <Input defaultValue="Thank you for choosing millet health! Visit again." className="h-10 text-xs" />
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <Button size="sm" onClick={() => showToast('Printing test thermal receipt on 80mm ESC/POS...')}>
                    <Printer className="h-3.5 w-3.5 mr-1" />
                    <span>Test Print Receipt</span>
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => showToast('Thermal print preferences saved.')}>
                    Save Thermal Settings
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: BARCODE SETTINGS */}
          {currentSection === 'barcode' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Barcode Settings</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Configure barcode symbologies (CODE128, EAN-13, QR Code) and USB/Bluetooth barcode scanner behaviors.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Default Symbology</label>
                    <select className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground cursor-pointer">
                      <option value="CODE128">CODE 128 (Universal Alphanumeric)</option>
                      <option value="EAN13">EAN-13 (Standard Retail)</option>
                      <option value="QR">QR Code (High Density)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Label Sheet Format</label>
                    <select className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground cursor-pointer">
                      <option value="24">24 Labels / A4 Sheet</option>
                      <option value="48">48 Labels / A4 Sheet</option>
                      <option value="ROLL">Continuous Thermal Roll</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Scanner Action</label>
                    <select className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground cursor-pointer">
                      <option value="AUTO_ADD">Auto-add + increment qty on scan</option>
                      <option value="SELECT_ONLY">Highlight row only</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Barcode settings updated!')}>
                    Save Barcode Configuration
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: SIGNATURES */}
          {currentSection === 'signatures' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Signatures</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Upload or draw digital authorized signatures for tax invoices, quotations, and receipts.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Signatory Name</label>
                    <Input defaultValue="Authorized Signatory" className="h-10 text-xs" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Designation</label>
                    <Input defaultValue="Managing Director / Cashier" className="h-10 text-xs" />
                  </div>
                </div>

                <div className="p-6 border-2 border-dashed border-border rounded-xl text-center bg-muted/20">
                  <PenTool className="h-8 w-8 text-primary mx-auto mb-2" />
                  <span className="text-xs font-semibold text-foreground block">
                    Upload or Draw Authorized Signature
                  </span>
                  <span className="text-[11px] text-muted-foreground block mt-0.5">
                    PNG with transparent background under 1MB recommended.
                  </span>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => showToast('Opening digital signature pad...')}>
                      Draw Signature
                    </Button>
                    <Button size="sm" onClick={() => showToast('Browse signature file...')}>
                      Upload PNG
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: NOTES & TERMS */}
          {currentSection === 'notes_terms' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                    Notes &amp; Terms <Lock className="h-4 w-4 text-amber-500" />
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Pre-fill terms, conditions, and payment instructions on invoices and estimates.
                  </p>
                </div>
                <Badge tone="warning" size="sm">Pro Feature</Badge>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div>
                  <label className="text-xs font-medium text-foreground block mb-1">
                    Standard Terms &amp; Conditions (Invoices)
                  </label>
                  <textarea
                    rows={4}
                    defaultValue="1. Goods once sold will not be taken back without original bill.&#10;2. Interest @18% p.a. will be charged for overdue payments after 15 days.&#10;3. Subject to Chennai jurisdiction."
                    className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-foreground block mb-1">
                    Bank Transfer &amp; UPI Instructions
                  </label>
                  <textarea
                    rows={3}
                    defaultValue="Please transfer payment to HDFC Bank A/C: 50200012345678, IFSC: HDFC0001234 or scan our UPI QR code on the bill."
                    className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Default Notes & Terms saved!')}>
                    Save Notes &amp; Terms
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 9: AUTO REMINDERS */}
          {currentSection === 'auto_reminders' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                    Auto Reminders <Lock className="h-4 w-4 text-amber-500" />
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Send automated WhatsApp and SMS alerts for unpaid invoices before and after due date.
                  </p>
                </div>
                <Badge tone="warning" size="sm">Pro Feature</Badge>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between p-3.5 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">3 Days Before Due Date</span>
                    <span className="text-[11px] text-muted-foreground">Gentle reminder via WhatsApp with payment link</span>
                  </div>
                  <Badge tone="success" size="sm">Active</Badge>
                </div>

                <div className="flex items-center justify-between p-3.5 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">On Due Date</span>
                    <span className="text-[11px] text-muted-foreground">Notification that payment is due today</span>
                  </div>
                  <Badge tone="success" size="sm">Active</Badge>
                </div>

                <div className="flex items-center justify-between p-3.5 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">7 Days Overdue</span>
                    <span className="text-[11px] text-muted-foreground">Urgent overdue notice with UPI QR code</span>
                  </div>
                  <Badge tone="success" size="sm">Active</Badge>
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Automated reminder cadence updated!')}>
                    Save Reminder Cadence
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 10: APPEARANCE & THEMES (Full Studio) */}
          {currentSection === 'appearance' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                    <Palette className="h-6 w-6 text-primary" /> Application Appearance &amp; Themes
                  </h1>
                  <p className="text-xs text-muted-foreground mt-1">
                    Customize visual theme palettes, dark/light modes, corner rounding, and typography across the entire platform.
                  </p>
                </div>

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
                  className="gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to Defaults
                </Button>
              </div>

              {/* Light vs Dark Mode */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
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
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary" /> Curated Theme Presets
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
              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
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

          {/* TAB 11: PAGE & FORM LAYOUTS */}
          {currentSection === 'layouts' && activeCompany && token && (
            <div className="space-y-6">
              <LayoutCustomizationView token={token} companyId={activeCompany.id} activeCompany={activeCompany} />
            </div>
          )}

          {/* TAB 12: BANKS */}
          {currentSection === 'banks' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">Banks &amp; Accounts</h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Manage bank accounts, IFSC, branch codes, and UPI IDs for printing on invoices.
                  </p>
                </div>
                <Button size="sm" className="gap-1.5 cursor-pointer" onClick={() => showToast('Opening add bank account drawer...')}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Bank Account</span>
                </Button>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="p-4 border border-primary/40 bg-primary/5 rounded-xl flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">HDFC Bank Limited</span>
                      <Badge tone="success" size="sm">Primary / Default</Badge>
                    </div>
                    <p className="text-xs font-mono text-muted-foreground">A/C: 50200088991122 • IFSC: HDFC0001234 • T. Nagar Branch</p>
                    <p className="text-xs text-primary font-medium">UPI ID: akmillets@hdfcbank</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => showToast('Edit bank account details...')}>
                    Edit Details
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 13: WALLET */}
          {currentSection === 'wallet' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Kanakku Wallet</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage communications balance for WhatsApp billing messages and SMS invoice alerts.
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl border border-border bg-card shadow-xs">
                  <span className="text-xs text-muted-foreground">Available Wallet Balance</span>
                  <div className="text-2xl font-bold text-foreground mt-1">₹1,250.00</div>
                  <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">Active &amp; Ready</span>
                </div>
                <div className="p-5 rounded-2xl border border-border bg-card shadow-xs">
                  <span className="text-xs text-muted-foreground">WhatsApp Messages Left</span>
                  <div className="text-2xl font-bold text-foreground mt-1">1,840 msgs</div>
                  <span className="text-[11px] text-primary font-semibold mt-1 block">Standard Pack</span>
                </div>
                <div className="p-5 rounded-2xl border border-border bg-card shadow-xs">
                  <span className="text-xs text-muted-foreground">Transactional SMS Left</span>
                  <div className="text-2xl font-bold text-foreground mt-1">4,200 SMS</div>
                  <span className="text-[11px] text-muted-foreground mt-1 block">DLT Approved</span>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-sm text-foreground">Recharge Wallet Credits</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">Instant top-up via UPI, NetBanking, or Credit Card.</p>
                </div>
                <Button size="sm" onClick={() => showToast('Opening instant UPI topup modal...')}>
                  Top-up Wallet Now
                </Button>
              </div>
            </div>
          )}

          {/* TAB 14: BILLING & SUBSCRIPTION */}
          {currentSection === 'billing' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Billing &amp; Subscription</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage your active plan, invoices, tax receipts, and payment method.
                </p>
              </div>

              <div className="rounded-2xl border border-primary/40 bg-gradient-to-r from-primary/5 via-sky-50/50 to-indigo-50/50 dark:from-primary/10 dark:via-sky-950/20 dark:to-indigo-950/20 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-lg text-foreground">Pro Business Tier</h3>
                    <Badge tone="success" size="sm">Active Subscription</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Unlimited Invoices, 15+ Premium Templates, Multi-User RBAC, Tally Integration &amp; Priority Support.
                  </p>
                </div>
                <Button size="sm" onClick={() => showToast('Managing subscription plan...')}>
                  Manage Plan &amp; Invoices
                </Button>
              </div>
            </div>
          )}

          {/* TAB 15: AI / KanakkuAI */}
          {currentSection === 'ai' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                  <Sparkles className="h-6 w-6 text-primary" /> KanakkuAI (Gemini Powered)
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Automate invoice scanning from vendor bills, OCR receipt digitization, and intelligent stock predictions.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between p-4 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">Smart Vendor Bill OCR Scanner</span>
                    <span className="text-[11px] text-muted-foreground">Extract line items, tax, and totals directly from photo snapshots</span>
                  </div>
                  <Badge tone="success" size="sm">Enabled</Badge>
                </div>

                <div className="flex items-center justify-between p-4 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">Automated Stock Restock Warnings</span>
                    <span className="text-[11px] text-muted-foreground">Forecast reorder requirements based on historical daily sales</span>
                  </div>
                  <Badge tone="success" size="sm">Enabled</Badge>
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('KanakkuAI preferences saved.')}>
                    Update AI Settings
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 16: PAYMENT GATEWAY */}
          {currentSection === 'payment_gateway' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                    Payment Gateway <Lock className="h-4 w-4 text-amber-500" />
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Collect payments online using Razorpay, Cashfree, or Dynamic UPI QR codes.
                  </p>
                </div>
                <Badge tone="warning" size="sm">Pro Feature</Badge>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Razorpay Key ID</label>
                    <Input placeholder="rzp_live_••••••••••••" className="h-10 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Razorpay Key Secret</label>
                    <Input type="password" placeholder="••••••••••••••••" className="h-10 text-xs font-mono" />
                  </div>
                </div>
                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Payment gateway keys connected successfully!')}>
                    Save Gateway Credentials
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 17: TALLY INTEGRATION */}
          {currentSection === 'tally' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                    Tally Integration <Lock className="h-4 w-4 text-amber-500" />
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Export vouchers and ledgers directly to Tally Prime or Tally ERP 9 via XML or background agent sync.
                  </p>
                </div>
                <Badge tone="warning" size="sm">Pro Feature</Badge>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between p-4 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">Tally Prime XML Export</span>
                    <span className="text-[11px] text-muted-foreground">Download XML compatible with Tally Gateway import</span>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => showToast('Exporting Tally Prime XML for current month...')}>
                    Export XML
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 18: API & WEBHOOKS */}
          {currentSection === 'api_webhooks' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">API &amp; Webhooks</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Connect third-party accounting, logistics, or ERP systems using REST API tokens and Webhooks.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <h4 className="text-sm font-semibold text-foreground">API Secret Key</h4>
                <div className="flex items-center gap-2">
                  <Input value="kp_live_9941a0e7f82c3d4e5f6a7b8c9d0" readOnly className="h-10 text-xs font-mono bg-muted/30" />
                  <Button variant="outline" size="sm" onClick={() => showToast('API Key copied to clipboard!')}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="pt-4 border-t border-border/50">
                  <h4 className="text-sm font-semibold text-foreground mb-2">Webhook Endpoints</h4>
                  <div className="p-3.5 border border-border rounded-xl flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-xs text-foreground block">https://api.akmillets.com/webhooks/billing</span>
                      <span className="text-[11px] text-muted-foreground">Events: invoice.created, payment.received</span>
                    </div>
                    <Badge tone="success" size="sm">Active (200 OK)</Badge>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 19: INTEGRATIONS */}
          {currentSection === 'integrations' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Integrations</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Connect e-commerce platforms, marketplaces, and messaging tools.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  { name: 'Shopify', desc: 'Sync online orders and products automatically', status: 'Available' },
                  { name: 'WooCommerce', desc: 'Import WordPress storefront orders into billing', status: 'Available' },
                  { name: 'IndiaMART', desc: 'Auto-capture buyer inquiries as CRM Leads', status: 'Connected' },
                  { name: 'WhatsApp Business API', desc: 'Send receipts and PDF bills directly from verified green tick', status: 'Connected' },
                ].map((item) => (
                  <div key={item.name} className="p-4 rounded-xl border border-border bg-card shadow-xs flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-xs text-foreground block">{item.name}</span>
                      <span className="text-[11px] text-muted-foreground">{item.desc}</span>
                    </div>
                    <Button variant={item.status === 'Connected' ? 'outline' : 'primary'} size="sm" onClick={() => showToast(`${item.name} status: ${item.status}`)}>
                      {item.status === 'Connected' ? 'Configure' : 'Connect'}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 20: ADVANCED FEATURES */}
          {currentSection === 'advanced' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Advanced Features</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Specialized compliance flags, batch expiry tracking, and e-way bill automation.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between p-4 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">Batch &amp; Expiry Date Tracking</span>
                    <span className="text-[11px] text-muted-foreground">Mandatory for packaged millet foods, FMCG, and pharmaceuticals</span>
                  </div>
                  <Badge tone="success" size="sm">Enabled</Badge>
                </div>

                <div className="flex items-center justify-between p-4 border border-border rounded-xl">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">E-Way Bill Direct Generation</span>
                    <span className="text-[11px] text-muted-foreground">Generate NIC E-Way bills for consignments exceeding ₹50,000</span>
                  </div>
                  <Badge tone="primary" size="sm">Configured</Badge>
                </div>
              </div>
            </div>
          )}

          {/* TAB 21: SOCIAL LINKS */}
          {currentSection === 'social_links' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Social Links</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Add social media links to appear on the footer of your tax invoices and customer estimates.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Instagram Profile</label>
                    <Input placeholder="https://instagram.com/akmillets" className="h-10 text-xs" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Website URL</label>
                    <Input placeholder="https://www.akmilletsnacks.com" className="h-10 text-xs" />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">WhatsApp Catalog Link</label>
                    <Input placeholder="https://wa.me/c/919840123456" className="h-10 text-xs" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Facebook Page</label>
                    <Input placeholder="https://facebook.com/akmillets" className="h-10 text-xs" />
                  </div>
                </div>

                <div className="pt-2">
                  <Button size="sm" onClick={() => showToast('Social links saved to invoice footer!')}>
                    Save Social Links
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 22: REFERRAL */}
          {currentSection === 'referral' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                  <Gift className="h-6 w-6 text-primary" /> Refer &amp; Earn
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Invite other businesses to Kanakku and earn ₹500 credits on each successful subscription.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Your Unique Referral Link</label>
                  <div className="flex items-center gap-2">
                    <Input value="https://kanakku.pro/ref/AKMILLET" readOnly className="h-10 text-xs font-mono bg-muted/30" />
                    <Button variant="outline" size="sm" onClick={() => showToast('Referral link copied to clipboard!')}>
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      <span>Copy</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-border/50">
                  <div className="p-4 rounded-xl bg-muted/30 text-center">
                    <span className="text-xs text-muted-foreground block">Businesses Invited</span>
                    <span className="text-xl font-bold text-foreground mt-1 block">8</span>
                  </div>
                  <div className="p-4 rounded-xl bg-muted/30 text-center">
                    <span className="text-xs text-muted-foreground block">Subscriptions Converted</span>
                    <span className="text-xl font-bold text-emerald-600 mt-1 block">4</span>
                  </div>
                  <div className="p-4 rounded-xl bg-muted/30 text-center col-span-2 sm:col-span-1">
                    <span className="text-xs text-muted-foreground block">Rewards Earned</span>
                    <span className="text-xl font-bold text-primary mt-1 block">₹2,000</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
