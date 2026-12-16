import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Building2,
  Check,
  Clock,
  CreditCard,
  FileSpreadsheet,
  GitBranch,
  Lock,
  Mail,
  MapPin,
  Menu,
  Phone,
  Receipt,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, PasswordInput } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectItem } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { appAlert } from '@/lib/appDialog';
import { cn } from '@/lib/utils';
import { syncDocumentThemeBranding, useThemeBrandAssets } from '@/lib/brandTheme';
import type { PublicLegalPage } from '@/lib/publicRoutes';

export interface LandingAndAuthViewProps {
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  themePreset?: string;
  customPrimary?: string;
  authMode: 'login' | 'register';
  setAuthMode: (mode: 'login' | 'register') => void;
  handleLogin: (creds: { email: string; password: string }) => Promise<void>;
  handleRegister: (e: React.FormEvent) => Promise<void>;
  regCompany: string;
  setRegCompany: (v: string) => void;
  regName: string;
  setRegName: (v: string) => void;
  regEmail: string;
  setRegEmail: (v: string) => void;
  regPassword: string;
  setRegPassword: (v: string) => void;
  regCurrency: string;
  setRegCurrency: (v: string) => void;
  regError: string | null;
  regBusy: boolean;
  oidcConfig?: {
    enabled: boolean;
    providerName: string;
    issuerHost?: string | null;
    requireMfa?: boolean;
    googleEnabled?: boolean;
    googleRedirectUri?: string;
  } | null;
  ssoError?: string | null;
  onOpenLegalPage?: (page: PublicLegalPage) => void;
}

function resolveResponsiveLayout(width: number): {
  rootPx: string;
  containerClass: string;
} {
  if (width < 1220) {
    return {
      rootPx: '14.5px',
      containerClass: 'max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10',
    };
  }
  if (width <= 1600) {
    return {
      rootPx: '13.5px',
      containerClass: 'max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12',
    };
  }
  return {
    rootPx: '14px',
    containerClass: 'max-w-[1480px] mx-auto px-6 sm:px-10 lg:px-14',
  };
}

const EMERALD_LEDGER_THEME = {
  id: 'emerald-ledger',
  name: 'Emerald Ledger',
  brandPreset: 'emerald',
  primaryHex: '#047857',
  barInactiveFill: '#DCFCE7',
  barInactiveStroke: '#BBF7D0',
  lightVars: {
    '--primary': '#047857',
    '--primary-foreground': '#FFFFFF',
    '--ring': 'rgba(4, 120, 87, 0.35)',
    '--background': '#F4F8F6',
    '--foreground': '#11221C',
    '--card': '#FFFFFF',
    '--card-foreground': '#11221C',
    '--popover': '#FFFFFF',
    '--popover-foreground': '#11221C',
    '--border': '#DFEAE4',
    '--input': '#C6D8CE',
    '--muted': '#ECF3EF',
    '--muted-foreground': '#5E7268',
    '--muted-foreground-2': '#3F5249',
    '--secondary': '#DCFCE7',
    '--secondary-foreground': '#047857',
    '--accent': '#ECF3EF',
    '--accent-foreground': '#11221C',
  } as Record<string, string>,
  darkVars: {
    '--primary': '#10B981',
    '--primary-foreground': '#FFFFFF',
    '--ring': 'rgba(16, 185, 129, 0.35)',
    '--background': '#0F1117',
    '--foreground': '#F1F5F9',
    '--card': '#161922',
    '--card-foreground': '#F1F5F9',
    '--popover': '#1C202B',
    '--popover-foreground': '#F1F5F9',
    '--border': 'rgba(255, 255, 255, 0.1)',
    '--input': 'rgba(255, 255, 255, 0.18)',
    '--muted': '#1E2330',
    '--muted-foreground': '#94A3B8',
    '--muted-foreground-2': '#CBD5E1',
    '--secondary': 'rgba(16, 185, 129, 0.14)',
    '--secondary-foreground': '#34D399',
    '--accent': '#1E2330',
    '--accent-foreground': '#F1F5F9',
  } as Record<string, string>,
};

const DASHBOARD_INVOICES = [
  {
    number: 'INV-2026-0412',
    customer: 'Sri Murugan Traders',
    date: '03 Dec 2026',
    amount: '₹84,500',
    status: 'Paid' as const,
  },
  {
    number: 'INV-2026-0411',
    customer: 'Aroma Spices Pvt Ltd',
    date: '02 Dec 2026',
    amount: '₹52,000',
    status: 'Paid' as const,
  },
  {
    number: 'INV-2026-0410',
    customer: 'Kaveri Electronics',
    date: '01 Dec 2026',
    amount: '₹45,500',
    status: 'Paid' as const,
  },
  {
    number: 'INV-2026-0409',
    customer: 'Valli Agro Exports',
    date: '29 Nov 2026',
    amount: '₹66,500',
    status: 'Pending' as const,
  },
];

const MONTHLY_REVENUE = [
  { month: 'Jul', value: 22, label: '₹22k', count: 18 },
  { month: 'Aug', value: 28, label: '₹28k', count: 24 },
  { month: 'Sep', value: 26, label: '₹26k', count: 21 },
  { month: 'Oct', value: 34, label: '₹34k', count: 31 },
  { month: 'Nov', value: 33, label: '₹33k', count: 29 },
  { month: 'Dec', value: 39, label: '₹39k', count: 42 },
];

const PLATFORM_FEATURES = [
  {
    tag: 'Compliance',
    title: 'GST Invoicing',
    description:
      'Generate CGST, SGST, and IGST compliant invoices with HSN/SAC lookup, E-Way bills, and instant A4 or thermal printing.',
    icon: Receipt,
  },
  {
    tag: 'CRM & Ledgers',
    title: 'Customer Management',
    description:
      'Keep every customer ledger, GSTIN detail, credit limit, quotation history, and follow-up record organized in one CRM.',
    icon: Users,
  },
  {
    tag: 'Stock Control',
    title: 'Inventory Management',
    description:
      'Track real-time stock quantities across warehouses with batch monitoring, automatic deduction on billing, and reorder alerts.',
    icon: Boxes,
  },
  {
    tag: 'Cashflow',
    title: 'Payment Tracking',
    description:
      'Share bills with UPI QR links, record partial or full settlements, and monitor overdue customer receivables effortlessly.',
    icon: CreditCard,
  },
  {
    tag: 'Intelligence',
    title: 'Business Reports',
    description:
      'Review profit margins, GSTR-1 & GSTR-3B summaries, tax liabilities, and sales trends at a glance without manual spreadsheets.',
    icon: BarChart3,
  },
  {
    tag: 'Automation',
    title: 'Smart Workflows',
    description:
      'Convert approved quotations to invoices in one click, automate payment reminders, and enforce role-based team approvals.',
    icon: GitBranch,
  },
];

const SOLUTIONS = [
  {
    pillar: 'Billing',
    title: 'Retail & Counter Operations',
    description:
      'High-speed GST billing with barcode scanning, batch pricing, thermal receipts, and instant WhatsApp bill delivery.',
    points: ['10-second counter checkout', 'Automatic CGST / SGST / IGST split'],
  },
  {
    pillar: 'Business',
    title: 'Wholesale & Multi-Godown',
    description:
      'Coordinate purchase orders, multi-warehouse stock transfers, credit notes, and dispatch records from one workspace.',
    points: ['Real-time multi-branch inventory', 'E-Way bill & audit-ready GST exports'],
  },
  {
    pillar: 'Customers',
    title: 'B2B Services & Receivables',
    description:
      'Standardize proposals, sales orders, recurring billing cycles, and automated payment follow-ups for lasting client trust.',
    points: ['Customer aging & ledger statements', 'Role-based approvals & workflows'],
  },
];

const PRICING_PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    price: '₹0',
    cadence: 'Free forever',
    summary: 'For micro businesses and solo proprietors starting digital GST billing.',
    features: [
      'Up to 50 GST invoices / month',
      '1 Company workspace',
      'Customer & vendor ledgers',
      'UPI QR bill sharing',
    ],
    cta: 'Get Started Free',
    highlighted: false,
  },
  {
    id: 'growth',
    name: 'Growth Business',
    price: '₹499',
    cadence: 'per month · billed annually',
    summary: 'Complete invoicing, inventory, CRM, and tax compliance for growing teams.',
    features: [
      'Unlimited GST invoices & quotations',
      '3 Company workspaces & godowns',
      'Live inventory, batches & barcodes',
      '1-click GSTR-1, 3B & E-Way exports',
      '5 Team users with RBAC controls',
    ],
    cta: 'Start 14-Day Free Trial',
    highlighted: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: '₹1,299',
    cadence: 'per month · custom deployment',
    summary: 'Tailored automation, multi-branch reporting, and dedicated onboarding support.',
    features: [
      'Unlimited companies & warehouses',
      'Custom invoice studio & workflows',
      'Unlimited users & approval rules',
      'Scheduled GST & board reports',
      'Priority phone & onboarding support',
    ],
    cta: 'Contact Sales',
    highlighted: false,
  },
];

export function LandingAndAuthView({
  theme,
  setTheme,
  authMode,
  setAuthMode,
  handleLogin,
  handleRegister,
  regCompany,
  setRegCompany,
  regName,
  setRegName,
  regEmail,
  setRegEmail,
  regPassword,
  setRegPassword,
  regCurrency,
  setRegCurrency,
  regError,
  regBusy,
  oidcConfig,
  ssoError,
  onOpenLegalPage,
}: LandingAndAuthViewProps) {
  const activeLandingTheme = EMERALD_LEDGER_THEME;

  const { logoSrc } = useThemeBrandAssets({
    themePreset: activeLandingTheme.brandPreset,
    isDark: theme === 'dark',
    customPrimary: activeLandingTheme.primaryHex,
  });

  useEffect(() => {
    void syncDocumentThemeBranding({
      theme,
      themePreset: activeLandingTheme.brandPreset,
      customPrimary: activeLandingTheme.primaryHex,
    });
  }, [theme, activeLandingTheme.brandPreset, activeLandingTheme.primaryHex]);

  // Responsive viewport layout rule:
  // <=1300px -> 16px / 1280px | 1301..1450px -> 18px / 1480px | >=1451px -> 18px / 1600px
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeSpacing = resolveResponsiveLayout(viewportWidth);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.style.fontSize = activeSpacing.rootPx;
    return () => {
      document.documentElement.style.removeProperty('font-size');
    };
  }, [activeSpacing.rootPx]);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [googleSetupHint, setGoogleSetupHint] = useState<string | null>(null);
  const [authSubMode, setAuthSubMode] = useState<'default' | 'forgot' | 'reset'>('default');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkResetHash = () => {
      const hash = window.location.hash || '';
      if (hash.includes('reset-password')) {
        const queryIdx = hash.indexOf('?');
        const params = new URLSearchParams(queryIdx >= 0 ? hash.slice(queryIdx + 1) : window.location.search);
        const t = params.get('token');
        if (t) {
          setAuthMode('login');
          setAuthSubMode('reset');
          setResetToken(t);
          setResetError(null);
          setResetSuccess(null);
        }
      }
    };
    checkResetHash();
    window.addEventListener('hashchange', checkResetHash);
    return () => window.removeEventListener('hashchange', checkResetHash);
  }, [setAuthMode]);

  // Interactive preview controls
  const [invoiceFilter, setInvoiceFilter] = useState<'all' | 'Paid' | 'Pending'>('all');
  const [hoveredMonth, setHoveredMonth] = useState<string>('Dec');

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const authPanelRef = useRef<HTMLDivElement>(null);

  const filteredInvoices =
    invoiceFilter === 'all'
      ? DASHBOARD_INVOICES
      : DASHBOARD_INVOICES.filter((inv) => inv.status === invoiceFilter);

  const activeThemeCssVars = {
    ...(theme === 'dark' ? activeLandingTheme.darkVars : activeLandingTheme.lightVars),
    '--landing-font-family': "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  } as React.CSSProperties;

  const onCompactLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      await handleLogin({ email: loginEmail, password: loginPassword });
    } catch (err: any) {
      setLoginError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoginBusy(false);
    }
  };

  const onForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotSuccess(null);
    setForgotBusy(true);
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Unable to send reset link.');
      }
      setForgotSuccess(json?.data?.message || 'If an account exists for that email, a password reset link has been sent.');
    } catch (err: any) {
      setForgotError(err?.message || 'Failed to send reset link.');
    } finally {
      setForgotBusy(false);
    }
  };

  const onResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    if (resetNewPassword.length < 6) {
      setResetError('Password must be at least 6 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }
    setResetBusy(true);
    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, password: resetNewPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to reset password.');
      }
      if (json?.data?.email) {
        setLoginEmail(json.data.email);
      }
      setLoginPassword('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetSuccess(json?.data?.message || 'Password updated. You can now sign in.');
      setAuthSubMode('default');
      if (typeof window !== 'undefined' && window.location.hash.includes('reset-password')) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (err: any) {
      setResetError(err?.message || 'Failed to reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  const triggerOneClick = (email: string, pass: string) => {
    setLoginEmail(email);
    setLoginPassword(pass);
    setLoginError(null);
    setLoginBusy(true);
    handleLogin({ email, password: pass }).catch((err: any) => {
      setLoginError(err.message || 'Sign in failed');
      setLoginBusy(false);
    });
  };

  const scrollToSection = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      window.history.pushState(null, '', `#${id}`);
    }
  };

  const focusAuth = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setMobileMenuOpen(false);
    authPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activeChartMonth =
    MONTHLY_REVENUE.find((m) => m.month === hoveredMonth) || MONTHLY_REVENUE[MONTHLY_REVENUE.length - 1];

  return (
    <div
      ref={containerRef}
      data-landing-page
      style={activeThemeCssVars}
      className="min-h-screen w-full overflow-x-hidden bg-background text-foreground flex flex-col justify-between antialiased selection:bg-secondary selection:text-secondary-foreground"
    >
      {/* Top Horizontal Navigation */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card/95 backdrop-blur-md">
        <div className={cn(activeSpacing.containerClass, 'h-16 flex items-center justify-between gap-6')}>
          {/* Left: Brand Logo + Tamil Brand Name */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setAuthMode('login');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <img
              src={logoSrc}
              alt="INAIYA KANAKKU — இணையக் கணக்கு"
              className="h-11 sm:h-12 w-auto object-contain select-none"
              draggable={false}
            />
            <span className="hidden sm:inline-block h-5 w-px bg-border" aria-hidden />
            <span className="hidden sm:inline-block text-[0.875rem] font-medium tracking-tight text-foreground whitespace-nowrap">
              இணையக் கணக்கு
            </span>
          </a>

          {/* Right: Navigation Links + Actions */}
          <div className="flex items-center gap-2 sm:gap-3 lg:gap-7">
            <nav
              aria-label="Primary"
              className="hidden lg:flex items-center gap-7 text-[0.875rem] font-medium text-muted-foreground"
            >
              <a
                href="#features"
                onClick={(e) => scrollToSection(e, 'features')}
                className="hover:text-foreground transition-colors"
              >
                Features
              </a>
              <a
                href="#solutions"
                onClick={(e) => scrollToSection(e, 'solutions')}
                className="hover:text-foreground transition-colors"
              >
                Solutions
              </a>
              <a
                href="#pricing"
                onClick={(e) => scrollToSection(e, 'pricing')}
                className="hover:text-foreground transition-colors"
              >
                Pricing
              </a>
              <a
                href="#resources"
                onClick={(e) => scrollToSection(e, 'resources')}
                className="hover:text-foreground transition-colors"
              >
                Resources
              </a>
              <a
                href="/contact"
                onClick={(e) => {
                  if (onOpenLegalPage) {
                    e.preventDefault();
                    onOpenLegalPage('contact');
                  }
                }}
                className="hover:text-foreground transition-colors"
              >
                Contact Us
              </a>
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <ThemeToggle
                theme={theme}
                onThemeChange={(next) => setTheme(next === 'dark' ? 'dark' : 'light')}
              />

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => focusAuth('login')}
                className="hidden sm:inline-flex min-h-9 px-3.5 text-[0.8438rem] font-medium text-foreground"
              >
                Login
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => focusAuth('register')}
                className="min-h-9 px-4 text-[0.8438rem] font-semibold"
              >
                Get Started
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden h-9 w-9"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-card px-4 py-4 space-y-3">
            <nav aria-label="Mobile" className="grid gap-1 text-sm font-medium text-foreground">
              <a href="#features" onClick={(e) => scrollToSection(e, 'features')} className="px-3 py-2 rounded-lg hover:bg-muted">
                Features
              </a>
              <a href="#solutions" onClick={(e) => scrollToSection(e, 'solutions')} className="px-3 py-2 rounded-lg hover:bg-muted">
                Solutions
              </a>
              <a href="#pricing" onClick={(e) => scrollToSection(e, 'pricing')} className="px-3 py-2 rounded-lg hover:bg-muted">
                Pricing
              </a>
              <a href="#resources" onClick={(e) => scrollToSection(e, 'resources')} className="px-3 py-2 rounded-lg hover:bg-muted">
                Resources
              </a>
              <a
                href="/contact"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  if (onOpenLegalPage) {
                    e.preventDefault();
                    onOpenLegalPage('contact');
                  }
                }}
                className="px-3 py-2 rounded-lg hover:bg-muted"
              >
                Contact Us
              </a>
            </nav>
            <div className="pt-2 border-t border-border flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => focusAuth('login')} className="flex-1">
                Login
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={() => focusAuth('register')} className="flex-1">
                Get Started
              </Button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1 w-full">
        {/* Hero Section with subtle architectural SaaS surface & balanced visual density */}
        <section
          className="relative border-b border-border overflow-hidden"
          style={{
            backgroundImage:
              theme === 'dark'
                ? 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)'
                : 'radial-gradient(rgba(23,37,54,0.07) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        >
          <div className={cn(activeSpacing.containerClass, 'pt-10 pb-12 sm:pt-12 sm:pb-14')}>
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              {/* Left Column — Product Introduction + Connected Platform Snapshot */}
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary text-secondary-foreground text-[0.7188rem] font-semibold tracking-[0.08em] uppercase border border-primary/15">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                  GST-READY BUSINESS PLATFORM
                </div>

                <div className="space-y-3.5">
                  <h1 className="text-[2.3rem] sm:text-[2.95rem] lg:text-[3.3rem] font-bold tracking-[-0.03em] leading-[1.1] text-foreground [text-wrap:balance]">
                    Run Your Business.{' '}
                    <span className="text-primary">Simplify Every Bill.</span>
                  </h1>

                  <p className="text-[1.0312rem] sm:text-[1.0938rem] leading-[1.6] text-muted-foreground max-w-xl [text-wrap:pretty]">
                    Create GST invoices, manage customers, track inventory and collect payments — all from one simple platform.
                  </p>

                  <p className="text-[0.8438rem] font-medium text-muted-foreground tracking-wide">
                    Billing &bull; Business &bull; Customers &mdash;{' '}
                    <span className="text-foreground font-semibold">Your Business, Connected.</span>
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={() => focusAuth('register')}
                    className="min-h-11 px-6 text-[0.9062rem] font-semibold rounded-[10px]"
                  >
                    Get Started Free
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={(e) => scrollToSection(e, 'features')}
                    className="min-h-11 px-5 text-[0.9062rem] font-semibold rounded-[10px] bg-card"
                  >
                    Explore Features
                    <ArrowRight className="h-4 w-4 text-primary" />
                  </Button>
                </div>

                {/* Three Simple Feature Indicators with Line Icons */}
                <div className="flex flex-wrap items-center gap-x-7 gap-y-2.5 text-[0.8438rem] font-medium text-foreground">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-primary stroke-[1.75]" />
                    <span>GST Invoicing</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary stroke-[1.75]" />
                    <span>Customer Management</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Boxes className="h-4 w-4 text-primary stroke-[1.75]" />
                    <span>Inventory &amp; Payments</span>
                  </div>
                </div>

                {/* Compact Connected Platform Snapshot — eliminates blank void above the fold */}
                <div className="pt-2">
                  <div className="rounded-2xl bg-card border border-border shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                      <div className="flex items-center gap-2 text-[0.8125rem] font-semibold text-foreground">
                        <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
                        Live Connected Workflow
                      </div>
                      <span className="text-[0.75rem] font-medium text-muted-foreground">
                        Quote &rarr; GST Bill &rarr; UPI Payment &rarr; Stock Deduction
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-background border border-border p-3.5 space-y-1">
                        <div className="text-[0.7188rem] font-medium text-muted-foreground">
                          GST Tax Engine
                        </div>
                        <div className="text-[0.9688rem] font-bold text-foreground">
                          CGST + SGST / IGST
                        </div>
                        <div className="text-[0.75rem] text-primary font-medium">
                          Auto state-code split
                        </div>
                      </div>

                      <div className="rounded-xl bg-background border border-border p-3.5 space-y-1">
                        <div className="text-[0.7188rem] font-medium text-muted-foreground">
                          Today&apos;s Collections
                        </div>
                        <div className="text-[0.9688rem] font-bold text-foreground tabular-nums">
                          ₹1,82,000 settled
                        </div>
                        <div className="text-[0.75rem] text-muted-foreground">
                          Instant UPI &amp; ledger sync
                        </div>
                      </div>

                      <div className="rounded-xl bg-background border border-border p-3.5 space-y-1">
                        <div className="text-[0.7188rem] font-medium text-muted-foreground">
                          Inventory Status
                        </div>
                        <div className="text-[0.9688rem] font-bold text-foreground tabular-nums">
                          1,420 SKUs synced
                        </div>
                        <div className="text-[0.75rem] text-muted-foreground">
                          Batch &amp; multi-godown ready
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column — Framed Compact Login / Workspace Panel */}
              <div ref={authPanelRef} className="lg:col-span-5 flex justify-center lg:justify-end">
                <div className="w-full max-w-[460px] rounded-[22px] p-1.5 bg-foreground/[0.03] border border-border/80">
                  <div className="rounded-2xl bg-card border border-border shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] p-5 sm:p-7 space-y-5">
                    {/* Liro Segmented Tabs for Sign In / Create Workspace */}
                    <Tabs
                      value={authMode}
                      onValueChange={(v) => {
                        setAuthMode(v as 'login' | 'register');
                        setAuthSubMode('default');
                      }}
                    >
                      <TabsList variant="segmented" className="w-full h-10 p-1 rounded-[10px]">
                        <TabsTrigger value="login" className="flex-1 text-[0.8438rem]">
                          Sign In
                        </TabsTrigger>
                        <TabsTrigger value="register" className="flex-1 text-[0.8438rem]">
                          Create Workspace
                        </TabsTrigger>
                      </TabsList>
                    </Tabs>

                    {authMode === 'login' && authSubMode === 'forgot' ? (
                      <>
                        <div className="space-y-0.5">
                          <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-foreground">
                            Reset your password
                          </h2>
                          <p className="text-[0.8438rem] text-muted-foreground">
                            We&apos;ll email you a secure link to set a new password
                          </p>
                        </div>

                        <form onSubmit={onForgotSubmit} className="space-y-3.5 [&_label]:text-[0.8125rem]">
                          <Field label="Email address" required>
                            <Input
                              type="email"
                              name="forgot_email"
                              autoComplete="email"
                              spellCheck={false}
                              size="lg"
                              leading={<Mail />}
                              placeholder="name@company.com"
                              value={forgotEmail}
                              onChange={(e) => setForgotEmail(e.target.value)}
                              wrapperClassName="min-h-10.5 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          {forgotError && (
                            <Alert tone="destructive" size="sm">
                              {forgotError}
                            </Alert>
                          )}
                          {forgotSuccess && (
                            <Alert tone="success" size="sm">
                              {forgotSuccess}
                            </Alert>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            loading={forgotBusy}
                            className="w-full min-h-10.5 text-[0.9062rem] font-semibold rounded-[10px]"
                          >
                            Send Reset Link
                          </Button>

                          <div className="text-center">
                            <Button
                              type="button"
                              variant="link"
                              onClick={() => {
                                setAuthSubMode('default');
                                setForgotError(null);
                                setForgotSuccess(null);
                              }}
                              className="text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground"
                            >
                              Back to Sign In
                            </Button>
                          </div>
                        </form>
                      </>
                    ) : authMode === 'login' && authSubMode === 'reset' ? (
                      <>
                        <div className="space-y-0.5">
                          <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-foreground">
                            Set a new password
                          </h2>
                          <p className="text-[0.8438rem] text-muted-foreground">
                            Enter your new password below
                          </p>
                        </div>

                        <form onSubmit={onResetPasswordSubmit} className="space-y-3.5 [&_label]:text-[0.8125rem]">
                          <Field label="New Password" required>
                            <PasswordInput
                              name="new_password"
                              autoComplete="new-password"
                              size="lg"
                              leading={<Lock />}
                              placeholder="Minimum 6 characters"
                              value={resetNewPassword}
                              onChange={(e) => setResetNewPassword(e.target.value)}
                              wrapperClassName="min-h-10.5 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <Field label="Confirm Password" required>
                            <PasswordInput
                              name="confirm_password"
                              autoComplete="new-password"
                              size="lg"
                              leading={<Lock />}
                              placeholder="Re-enter new password"
                              value={resetConfirmPassword}
                              onChange={(e) => setResetConfirmPassword(e.target.value)}
                              wrapperClassName="min-h-10.5 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          {resetError && (
                            <Alert tone="destructive" size="sm">
                              {resetError}
                            </Alert>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            loading={resetBusy}
                            className="w-full min-h-10.5 text-[0.9062rem] font-semibold rounded-[10px]"
                          >
                            Update Password
                          </Button>

                          <div className="text-center">
                            <Button
                              type="button"
                              variant="link"
                              onClick={() => {
                                setAuthSubMode('default');
                                setResetError(null);
                              }}
                              className="text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground"
                            >
                              Back to Sign In
                            </Button>
                          </div>
                        </form>
                      </>
                    ) : authMode === 'login' ? (
                      <>
                        <div className="space-y-0.5">
                          <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-foreground">
                            Welcome back
                          </h2>
                          <p className="text-[0.8438rem] text-muted-foreground">
                            Sign in to your workspace
                          </p>
                        </div>

                        <form onSubmit={onCompactLoginSubmit} className="space-y-3.5 [&_label]:text-[0.8125rem]">
                          <Field label="Email address" required>
                            <Input
                              type="email"
                              name="email"
                              autoComplete="username"
                              spellCheck={false}
                              enterKeyHint="next"
                              size="lg"
                              leading={<Mail />}
                              placeholder="name@company.com"
                              value={loginEmail}
                              onChange={(e) => setLoginEmail(e.target.value)}
                              wrapperClassName="min-h-10.5 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <Field label="Password" required>
                            <PasswordInput
                              name="password"
                              autoComplete="current-password"
                              enterKeyHint="done"
                              size="lg"
                              leading={<Lock />}
                              placeholder="Enter your password"
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              wrapperClassName="min-h-10.5 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <Field
                              inline
                              label="Keep me signed in"
                              className="[&_label]:text-[0.8125rem] [&_label]:font-normal [&_label]:text-muted-foreground"
                            >
                              <Checkbox
                                checked={rememberMe}
                                onCheckedChange={(checked) => setRememberMe(!!checked)}
                              />
                            </Field>
                            <Button
                              type="button"
                              variant="link"
                              onClick={() => {
                                setForgotEmail(loginEmail.trim());
                                setForgotError(null);
                                setForgotSuccess(null);
                                setAuthSubMode('forgot');
                              }}
                              className="text-[0.8125rem] font-medium text-primary"
                            >
                              Forgot password?
                            </Button>
                          </div>

                          {resetSuccess && (
                            <Alert tone="success" size="sm">
                              {resetSuccess}
                            </Alert>
                          )}

                          {(loginError || ssoError) && (
                            <Alert tone="destructive" size="sm">
                              {loginError || ssoError}
                            </Alert>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            loading={loginBusy}
                            className="w-full min-h-10.5 text-[0.9062rem] font-semibold rounded-[10px]"
                          >
                            Sign In
                          </Button>

                          <div className="relative flex py-1 items-center">
                            <div className="grow border-t border-border" />
                            <span className="shrink mx-3 text-[0.7188rem] uppercase tracking-wider text-muted-foreground">
                              or
                            </span>
                            <div className="grow border-t border-border" />
                          </div>

                          <Button
                            type="button"
                            variant="outline"
                            size="lg"
                            onClick={() => {
                              if (oidcConfig?.googleEnabled) {
                                window.location.href = '/api/v1/auth/google/login';
                              } else {
                                const redirect =
                                  oidcConfig?.googleRedirectUri ||
                                  `${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/auth/google/callback`;
                                setGoogleSetupHint(
                                  `Google Sign-In requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your server environment (Authorized Redirect URI: ${redirect}).`
                                );
                              }
                            }}
                            className="w-full min-h-10.5 text-[0.8438rem] font-medium rounded-[10px] gap-2.5"
                          >
                            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                fill="#4285F4"
                                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                              />
                              <path
                                fill="#34A853"
                                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                              />
                              <path
                                fill="#EA4335"
                                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                              />
                            </svg>
                            <span>Continue with Google</span>
                          </Button>

                          {googleSetupHint && (
                            <Alert tone="info" size="sm">
                              {googleSetupHint}
                            </Alert>
                          )}

                          {oidcConfig?.enabled && !/google/i.test(oidcConfig.providerName || '') && (
                            <Button
                              type="button"
                              variant="outline"
                              size="lg"
                              onClick={() => {
                                window.location.href = '/api/v1/auth/oidc/login';
                              }}
                              className="w-full min-h-10.5 text-[0.8438rem] font-medium rounded-[10px] gap-2"
                            >
                              <ShieldCheck className="h-4 w-4 text-primary" />
                              <span>Continue with {oidcConfig.providerName || 'SSO'}</span>
                            </Button>
                          )}
                        </form>

                        {/* Compact Demo Access */}
                        <div className="pt-3.5 border-t border-border space-y-2">
                          <div className="text-[0.75rem] font-medium text-muted-foreground">
                            1-click demo workspace
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => triggerOneClick('admin@akmillets.com', 'Password123!')}
                              className="h-8 px-2.5 text-[0.75rem] font-medium"
                              title="Sign in as Owner (AK Millet)"
                            >
                              AK Millet (Owner)
                            </Button>
                          </div>
                        </div>

                        <div className="pt-0.5 text-center text-[0.8125rem] text-muted-foreground">
                          New to Inaiya Kanakku?{' '}
                          <Button
                            type="button"
                            variant="link"
                            onClick={() => setAuthMode('register')}
                            className="text-[0.8125rem] font-semibold text-primary"
                          >
                            Create a workspace
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="space-y-0.5">
                          <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-foreground">
                            Create your workspace
                          </h2>
                          <p className="text-[0.8438rem] text-muted-foreground">
                            Start GST billing and customer management in minutes
                          </p>
                        </div>

                        <form onSubmit={handleRegister} className="space-y-3 [&_label]:text-[0.8125rem]">
                          <Field label="Business or company name" required>
                            <Input
                              name="organization"
                              autoComplete="organization"
                              enterKeyHint="next"
                              size="lg"
                              leading={<Building2 />}
                              placeholder="e.g. Acme Retailers Pvt Ltd"
                              value={regCompany}
                              onChange={(e) => setRegCompany(e.target.value)}
                              wrapperClassName="min-h-10 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <Field label="Full name" required>
                            <Input
                              name="name"
                              autoComplete="name"
                              enterKeyHint="next"
                              size="lg"
                              leading={<User />}
                              placeholder="e.g. Anand Kumar"
                              value={regName}
                              onChange={(e) => setRegName(e.target.value)}
                              wrapperClassName="min-h-10 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <Field label="Email address" required>
                            <Input
                              type="email"
                              name="email"
                              autoComplete="username"
                              spellCheck={false}
                              enterKeyHint="next"
                              size="lg"
                              leading={<Mail />}
                              placeholder="name@company.com"
                              value={regEmail}
                              onChange={(e) => setRegEmail(e.target.value)}
                              wrapperClassName="min-h-10 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <Field label="Password" hint="Minimum 8 characters" required>
                            <PasswordInput
                              name="new-password"
                              autoComplete="new-password"
                              minLength={8}
                              enterKeyHint="done"
                              size="lg"
                              leading={<Lock />}
                              placeholder="Create a strong password"
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              wrapperClassName="min-h-10 rounded-[10px]"
                              className="text-[0.875rem]"
                            />
                          </Field>

                          <Field label="Base currency">
                            <Select
                              value={regCurrency}
                              onValueChange={setRegCurrency}
                              size="lg"
                              placeholder="Select currency"
                              className="min-h-10 rounded-[10px] text-[0.875rem]"
                            >
                              <SelectItem value="INR" hint="Indian Rupee · GST Ready">INR (₹) - Indian Rupee</SelectItem>
                              <SelectItem value="USD" hint="US Dollar">USD ($) - US Dollar</SelectItem>
                              <SelectItem value="EUR" hint="Euro">EUR (€) - Euro</SelectItem>
                              <SelectItem value="GBP" hint="British Pound">GBP (£) - British Pound</SelectItem>
                              <SelectItem value="AED" hint="UAE Dirham">AED (د.إ) - UAE Dirham</SelectItem>
                              <SelectItem value="SGD" hint="Singapore Dollar">SGD ($) - Singapore Dollar</SelectItem>
                            </Select>
                          </Field>

                          {regError && (
                            <Alert tone="destructive" size="sm">
                              {regError}
                            </Alert>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            loading={regBusy}
                            className="w-full min-h-10.5 text-[0.9062rem] font-semibold rounded-[10px]"
                          >
                            Create Workspace
                          </Button>
                        </form>

                        <div className="pt-0.5 text-center text-[0.8125rem] text-muted-foreground">
                          Already have a workspace?{' '}
                          <Button
                            type="button"
                            variant="link"
                            onClick={() => setAuthMode('login')}
                            className="text-[0.8125rem] font-semibold text-primary"
                          >
                            Sign in
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Product Dashboard Preview — Realistic SaaS Workspace */}
        <section className={cn(activeSpacing.containerClass, 'py-14 sm:py-16 space-y-6')}>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-primary">
                Application Preview
              </div>
              <h2 className="text-xl sm:text-[1.6rem] font-bold tracking-[-0.02em] text-foreground">
                Real-time visibility across billing, collections, and ledger health
              </h2>
            </div>
            <Tabs value={invoiceFilter} onValueChange={(v) => setInvoiceFilter(v as 'all' | 'Paid' | 'Pending')}>
              <TabsList variant="segmented" className="h-9">
                <TabsTrigger value="all" className="text-[0.7812rem]">All (4)</TabsTrigger>
                <TabsTrigger value="Paid" className="text-[0.7812rem]">Paid (3)</TabsTrigger>
                <TabsTrigger value="Pending" className="text-[0.7812rem]">Pending (1)</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="rounded-[22px] p-2 bg-foreground/[0.03] border border-border/80">
            <div className="rounded-2xl bg-card border border-border shadow-[0_12px_36px_-14px_rgba(15,23,42,0.08)] overflow-hidden">
              {/* Application Chrome Bar */}
              <div className="px-5 sm:px-7 py-3.5 border-b border-border bg-muted/50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />
                  <span className="text-[0.8438rem] font-semibold text-foreground">
                    AK Millet Foods Pvt Ltd
                  </span>
                  <span className="text-border">|</span>
                  <span className="text-[0.7812rem] text-muted-foreground">
                    Receivables &amp; GST Workspace
                  </span>
                </div>
                <div className="flex items-center gap-4 text-[0.7812rem] text-muted-foreground font-mono">
                  <span className="hidden sm:inline">GSTIN: 33AABCA4821K1Z9</span>
                  <span className="px-2.5 py-0.5 rounded-md bg-card border border-border text-foreground font-sans font-medium">
                    FY 2026–27
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-7 space-y-6">
                {/* Three Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
                  <div className="rounded-xl bg-background border border-border p-5 space-y-1.5">
                    <div className="text-[0.8125rem] font-medium text-muted-foreground">
                      Total Invoices
                    </div>
                    <div className="text-[1.6875rem] font-bold tracking-[-0.02em] text-foreground tabular-nums">
                      ₹2,48,500
                    </div>
                    <div className="text-[0.7812rem] text-muted-foreground">
                      42 GST invoices issued this quarter
                    </div>
                  </div>

                  <div className="rounded-xl bg-background border border-border p-5 space-y-1.5">
                    <div className="text-[0.8125rem] font-medium text-muted-foreground">
                      Received
                    </div>
                    <div className="text-[1.6875rem] font-bold tracking-[-0.02em] text-primary tabular-nums">
                      ₹1,82,000
                    </div>
                    <div className="text-[0.7812rem] text-muted-foreground">
                      73.2% settled via UPI &amp; bank transfer
                    </div>
                  </div>

                  <div className="rounded-xl bg-background border border-border p-5 space-y-1.5">
                    <div className="text-[0.8125rem] font-medium text-muted-foreground">
                      Pending
                    </div>
                    <div className="text-[1.6875rem] font-bold tracking-[-0.02em] text-foreground tabular-nums">
                      ₹66,500
                    </div>
                    <div className="text-[0.7812rem] text-muted-foreground">
                      Due within 7-day credit cycle
                    </div>
                  </div>
                </div>

                {/* Invoice Table & Professional Revenue Chart */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  {/* Clean Invoice Table */}
                  <div className="lg:col-span-7 rounded-xl border border-border bg-card flex flex-col overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
                      <h3 className="text-[0.9062rem] font-semibold text-foreground">
                        Recent GST Invoices
                      </h3>
                      <span className="text-[0.7812rem] text-muted-foreground">
                        Showing {filteredInvoices.length} of 42
                      </span>
                    </div>

                    <div
                      tabIndex={0}
                      role="region"
                      aria-label="Recent invoices overview"
                      className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <table className="w-full text-left border-collapse text-[0.8438rem]">
                        <thead>
                          <tr className="border-b border-border bg-muted/40 text-[0.75rem] font-medium text-muted-foreground">
                            <th scope="col" className="py-2.5 px-4 font-medium whitespace-nowrap">Invoice number</th>
                            <th scope="col" className="py-2.5 px-4 font-medium whitespace-nowrap">Customer</th>
                            <th scope="col" className="py-2.5 px-4 font-medium whitespace-nowrap">Date</th>
                            <th scope="col" className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Amount</th>
                            <th scope="col" className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Payment status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {filteredInvoices.map((inv) => (
                            <tr key={inv.number} className="hover:bg-muted/30 transition-colors">
                              <td className="py-3 px-4 font-mono text-[0.7812rem] font-medium text-foreground whitespace-nowrap">
                                {inv.number}
                              </td>
                              <td className="py-3 px-4 font-medium text-foreground whitespace-nowrap">
                                {inv.customer}
                              </td>
                              <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                                {inv.date}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-foreground tabular-nums whitespace-nowrap">
                                {inv.amount}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {inv.status === 'Paid' ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.7188rem] font-medium bg-secondary text-secondary-foreground">
                                    Paid
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.7188rem] font-medium bg-muted text-muted-foreground border border-border">
                                    Pending
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Small Professional Revenue Chart */}
                  <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-[0.9062rem] font-semibold text-foreground">
                          Monthly Collections
                        </h3>
                        <p className="text-[0.7812rem] text-muted-foreground">
                          {activeChartMonth.month} 2026 &middot; {activeChartMonth.count} invoices
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-[0.9688rem] font-bold text-foreground tabular-nums">
                          {activeChartMonth.label}
                        </div>
                        <div className="text-[0.75rem] font-medium text-primary">
                          +14.2% MoM
                        </div>
                      </div>
                    </div>

                    <div className="w-full pt-1">
                      <svg
                        viewBox="0 0 360 156"
                        className="w-full h-auto overflow-visible"
                        role="img"
                        aria-label="Monthly revenue chart from July to December"
                      >
                        {[
                          { y: 20, label: '₹40k' },
                          { y: 65, label: '₹25k' },
                          { y: 110, label: '₹10k' },
                        ].map((tick) => (
                          <g key={tick.label}>
                            <line
                              x1="36"
                              y1={tick.y}
                              x2="348"
                              y2={tick.y}
                              stroke="currentColor"
                              className="text-border"
                              strokeWidth="1"
                              strokeDasharray="3 3"
                            />
                            <text
                              x="0"
                              y={tick.y + 3.5}
                              fontSize="10"
                              fill="currentColor"
                              className="text-muted-foreground"
                            >
                              {tick.label}
                            </text>
                          </g>
                        ))}

                        <line
                          x1="36"
                          y1="130"
                          x2="348"
                          y2="130"
                          stroke="currentColor"
                          className="text-border"
                          strokeWidth="1"
                        />

                        {MONTHLY_REVENUE.map((item, idx) => {
                          const maxVal = 40;
                          const maxBarH = 110;
                          const barH = Math.round((item.value / maxVal) * maxBarH);
                          const x = 52 + idx * 49;
                          const y = 130 - barH;
                          const isSelected = item.month === hoveredMonth;
                          return (
                            <g
                              key={item.month}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredMonth(item.month)}
                              onClick={() => setHoveredMonth(item.month)}
                            >
                              <rect
                                x={x}
                                y={y}
                                width="28"
                                height={barH}
                                rx="5"
                                fill={isSelected ? activeLandingTheme.primaryHex : activeLandingTheme.barInactiveFill}
                                stroke={isSelected ? activeLandingTheme.primaryHex : activeLandingTheme.barInactiveStroke}
                                strokeWidth="1"
                              />
                              <text
                                x={x + 14}
                                y={y - 6}
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="600"
                                fill="currentColor"
                                className={isSelected ? 'text-primary' : 'text-muted-foreground'}
                              >
                                {item.label}
                              </text>
                              <text
                                x={x + 14}
                                y="147"
                                textAnchor="middle"
                                fontSize="10.5"
                                fill="currentColor"
                                className={isSelected ? 'text-foreground font-semibold' : 'text-muted-foreground'}
                              >
                                {item.month}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-between text-[0.7812rem] text-muted-foreground">
                      <span>Average cycle: 4.2 days</span>
                      <span className="font-medium text-foreground">98.4% GST matched</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-t border-border bg-card/70 py-16 sm:py-20 scroll-mt-16">
          <div className={cn(activeSpacing.containerClass, 'space-y-10')}>
            <div className="max-w-2xl space-y-3">
              <div className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-primary">
                Platform Capabilities
              </div>
              <h2 className="text-2xl sm:text-[2.15rem] font-bold tracking-[-0.025em] leading-[1.2] text-foreground [text-wrap:balance]">
                Everything Your Business Needs, in One Place.
              </h2>
              <p className="text-[1rem] leading-[1.6] text-muted-foreground [text-wrap:pretty]">
                Built for Indian businesses to unite GST billing, CRM, inventory, and financial intelligence in one coherent system.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {PLATFORM_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-xl bg-card border border-border p-6 space-y-3.5 transition-all hover:border-primary/40 hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-[10px] bg-secondary text-secondary-foreground flex items-center justify-center">
                        <Icon className="h-5 w-5 stroke-[1.75]" />
                      </div>
                      <span className="text-[0.7188rem] font-medium text-muted-foreground">
                        {feat.tag}
                      </span>
                    </div>
                    <h3 className="text-[1.0312rem] font-semibold tracking-[-0.01em] text-foreground">
                      {feat.title}
                    </h3>
                    <p className="text-[0.875rem] leading-[1.6] text-muted-foreground">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Solutions Section */}
        <section id="solutions" className="border-t border-border py-16 sm:py-20 scroll-mt-16">
          <div className={cn(activeSpacing.containerClass, 'space-y-10')}>
            <div className="max-w-2xl space-y-3">
              <div className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-primary">
                Billing &bull; Business &bull; Customers
              </div>
              <h2 className="text-2xl sm:text-[2.15rem] font-bold tracking-[-0.025em] leading-[1.2] text-foreground [text-wrap:balance]">
                Built for how Indian businesses actually operate.
              </h2>
              <p className="text-[1rem] leading-[1.6] text-muted-foreground">
                Whether you manage counter billing, wholesale inventory, or B2B client accounts, INAIYA KANAKKU keeps every workflow connected.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {SOLUTIONS.map((sol) => (
                <div
                  key={sol.title}
                  className="rounded-xl bg-card border border-border p-6 sm:p-7 flex flex-col justify-between space-y-6"
                >
                  <div className="space-y-3">
                    <span className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-primary">
                      {sol.pillar}
                    </span>
                    <h3 className="text-[1.0938rem] font-semibold text-foreground">
                      {sol.title}
                    </h3>
                    <p className="text-[0.875rem] leading-[1.6] text-muted-foreground">
                      {sol.description}
                    </p>
                  </div>
                  <ul className="space-y-2 pt-4 border-t border-border text-[0.8438rem] text-foreground">
                    {sol.points.map((pt) => (
                      <li key={pt} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-t border-border bg-card/70 py-16 sm:py-20 scroll-mt-16">
          <div className={cn(activeSpacing.containerClass, 'space-y-10')}>
            <div className="max-w-2xl space-y-3">
              <div className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-primary">
                Simple Pricing
              </div>
              <h2 className="text-2xl sm:text-[2.15rem] font-bold tracking-[-0.025em] leading-[1.2] text-foreground [text-wrap:balance]">
                Transparent plans that scale with your business.
              </h2>
              <p className="text-[1rem] leading-[1.6] text-muted-foreground">
                Start free with no setup charges. Upgrade smoothly as your team, branches, and invoice volume expand.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {PRICING_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className={cn(
                    'rounded-xl bg-card p-6 sm:p-7 flex flex-col justify-between space-y-6',
                    plan.highlighted
                      ? 'border-2 border-primary shadow-[0_12px_32px_-12px_rgba(15,23,42,0.14)]'
                      : 'border border-border'
                  )}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.875rem] font-semibold text-foreground">
                        {plan.name}
                      </span>
                      {plan.highlighted && (
                        <span className="text-[0.7188rem] font-semibold px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                          Recommended
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="text-[2.125rem] font-bold tracking-[-0.03em] text-foreground tabular-nums">
                        {plan.price}
                      </div>
                      <div className="text-[0.8125rem] text-muted-foreground mt-0.5">
                        {plan.cadence}
                      </div>
                    </div>

                    <p className="text-[0.875rem] leading-[1.55] text-muted-foreground">
                      {plan.summary}
                    </p>

                    <div className="h-px bg-border" />

                    <ul className="space-y-2.5 text-[0.8438rem] text-foreground">
                      {plan.features.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {plan.id === 'enterprise' ? (
                    <Button variant="outline" size="md" asChild className="w-full min-h-10 text-[0.875rem] font-semibold rounded-[10px]">
                      <a href="#resources" onClick={(e) => scrollToSection(e, 'resources')}>
                        {plan.cta}
                      </a>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant={plan.highlighted ? 'primary' : 'outline'}
                      size="md"
                      onClick={() => focusAuth('register')}
                      className="w-full min-h-10 text-[0.875rem] font-semibold rounded-[10px]"
                    >
                      {plan.cta}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Resources & Consultation Section */}
        <section id="resources" className="border-t border-border py-16 sm:py-20 scroll-mt-16">
          <div className={activeSpacing.containerClass}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Left: Guides & Direct Support Channels */}
              <div className="lg:col-span-7 space-y-8">
                <div className="space-y-3 max-w-xl">
                  <div className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-primary">
                    Resources &amp; Support
                  </div>
                  <h2 className="text-2xl sm:text-[2.05rem] font-bold tracking-[-0.025em] leading-[1.2] text-foreground">
                    Guidance for GST compliance, migration, and team onboarding.
                  </h2>
                  <p className="text-[0.9688rem] leading-[1.6] text-muted-foreground">
                    Speak directly with our product specialists in Tamil Nadu for GST setup assistance, template configuration, or multi-branch migration.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-card border border-border p-5 space-y-2">
                    <FileSpreadsheet className="h-5 w-5 text-primary stroke-[1.75]" />
                    <h3 className="text-[0.9375rem] font-semibold text-foreground">
                      GST &amp; E-Way Guide
                    </h3>
                    <p className="text-[0.8438rem] leading-[1.55] text-muted-foreground">
                      Automated intra-state CGST/SGST and inter-state IGST partitioning using buyer state codes.
                    </p>
                  </div>

                  <div className="rounded-xl bg-card border border-border p-5 space-y-2">
                    <ShieldCheck className="h-5 w-5 text-primary stroke-[1.75]" />
                    <h3 className="text-[0.9375rem] font-semibold text-foreground">
                      Multi-Tenant Isolation
                    </h3>
                    <p className="text-[0.8438rem] leading-[1.55] text-muted-foreground">
                      Company-scoped financial ledgers, role permissions, and full audit trail compliance.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 text-[0.8438rem]">
                  <div className="space-y-1">
                    <div className="text-[0.75rem] font-medium text-muted-foreground flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-primary" /> Email
                    </div>
                    <a href="mailto:inaiyakanakku@gmail.com" className="font-medium text-foreground hover:text-primary">
                      inaiyakanakku@gmail.com
                    </a>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[0.75rem] font-medium text-muted-foreground flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-primary" /> Phone &amp; WhatsApp
                    </div>
                    <a href="tel:8939308053" className="font-medium text-foreground hover:text-primary">
                      8939308053
                    </a>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[0.75rem] font-medium text-muted-foreground flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-primary" /> Working Hours
                    </div>
                    <div className="font-medium text-foreground">
                      Mon – Sat: 9:30 AM – 6:30 PM IST (Sun Closed)
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[0.75rem] font-medium text-muted-foreground flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5 text-primary" /> GSTIN
                    </div>
                    <div className="font-mono font-medium text-foreground">
                      33BYVPA5417R1ZT
                    </div>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <div className="text-[0.75rem] font-medium text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-primary" /> Office
                    </div>
                    <div className="font-medium text-foreground">
                      AK Millet Snacks · No : 2, Mailai Ramamurthy street, Vembuli Nagar, Sembakkam, Chengalpattu - 600073
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Clean Inquiry Card */}
              <div id="contact" className="lg:col-span-5 rounded-2xl bg-card border border-border p-6 sm:p-7 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.06)] space-y-5">
                <div className="space-y-1">
                  <h3 className="text-[1.125rem] font-semibold text-foreground">
                    Request a walkthrough
                  </h3>
                  <p className="text-[0.8438rem] text-muted-foreground">
                    Share your details and our team will reply within 2 business hours.
                  </p>
                </div>

                {contactSubmitted ? (
                  <Alert tone="success" title="Message received">
                    Thank you. We will reach out on {contactPhone || contactEmail || 'your contact'} shortly.
                  </Alert>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setContactSubmitted(true);
                    }}
                    className="space-y-3.5 [&_label]:text-[0.8125rem]"
                  >
                    <Field label="Your name or business" required>
                      <Input
                        name="contact_name"
                        autoComplete="name"
                        size="md"
                        placeholder="e.g. Anand Kumar / AK Millets"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="text-[0.8438rem]"
                      />
                    </Field>
                    <Field label="Email address" required>
                      <Input
                        type="email"
                        name="contact_email"
                        autoComplete="email"
                        spellCheck={false}
                        size="md"
                        placeholder="name@company.com"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="text-[0.8438rem]"
                      />
                    </Field>
                    <Field label="Mobile number" required>
                      <Input
                        type="tel"
                        name="contact_tel"
                        autoComplete="tel"
                        size="md"
                        placeholder="+91 8939308053"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="text-[0.8438rem]"
                      />
                    </Field>
                    <Field label="How can we help?" required>
                      <Textarea
                        name="contact_message"
                        rows={3}
                        placeholder="Tell us about your billing, inventory, or CRM requirements..."
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        className="text-[0.8438rem]"
                      />
                    </Field>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      className="w-full min-h-10 text-[0.875rem] font-semibold rounded-[10px]"
                    >
                      Send Inquiry
                    </Button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimalist Global Footer */}
      <footer className="border-t border-border bg-card">
        <div className={cn(activeSpacing.containerClass, 'py-10 space-y-6')}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src={logoSrc}
                alt="INAIYA KANAKKU — இணையக் கணக்கு"
                className="h-9 sm:h-10 w-auto object-contain"
              />
              <span className="text-border">|</span>
              <span className="text-[0.8438rem] font-medium text-foreground">
                இணையக் கணக்கு
              </span>
              <span className="text-[0.8125rem] text-muted-foreground">
                &middot; Billing &bull; Business &bull; Customers
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-[0.8438rem] text-muted-foreground">
              <a href="#features" onClick={(e) => scrollToSection(e, 'features')} className="hover:text-foreground transition-colors">
                Features
              </a>
              <a href="#solutions" onClick={(e) => scrollToSection(e, 'solutions')} className="hover:text-foreground transition-colors">
                Solutions
              </a>
              <a href="#pricing" onClick={(e) => scrollToSection(e, 'pricing')} className="hover:text-foreground transition-colors">
                Pricing
              </a>
              <a href="/contact" onClick={(e) => { if (onOpenLegalPage) { e.preventDefault(); onOpenLegalPage('contact'); } }} className="hover:text-foreground transition-colors">
                Contact Us
              </a>
              <a href="/privacy" onClick={(e) => { if (onOpenLegalPage) { e.preventDefault(); onOpenLegalPage('privacy'); } }} className="hover:text-foreground transition-colors">
                Privacy Policy
              </a>
              <a href="/terms" onClick={(e) => { if (onOpenLegalPage) { e.preventDefault(); onOpenLegalPage('terms'); } }} className="hover:text-foreground transition-colors">
                Terms
              </a>
              <a href="/delete-account" onClick={(e) => { if (onOpenLegalPage) { e.preventDefault(); onOpenLegalPage('delete-account'); } }} className="hover:text-foreground transition-colors">
                Delete Account
              </a>
            </div>
          </div>

          <div className="pt-6 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[0.7812rem] text-muted-foreground">
            <div>
              &copy; {new Date().getFullYear()} INAIYA KANAKKU (இணையக் கணக்கு). Your Business, Connected.
            </div>
            <div>
              AK Millet Snacks (GSTIN: 33BYVPA5417R1ZT) · No : 2, Mailai Ramamurthy street, Vembuli Nagar, Sembakkam, Chengalpattu - 600073
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
