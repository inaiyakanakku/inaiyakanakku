import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Lock,
  Mail,
  Phone,
  MapPin,
  Sparkles,
  Zap,
  Star,
  Receipt,
  Send,
  Boxes,
  FileSpreadsheet,
  BarChart3,
  Users,
  Check,
  CreditCard,
  Building2,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { appAlert } from '@/lib/appDialog';
import { Input, PasswordInput } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectItem } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { cn } from '@/lib/utils';
import { useThemeBrandAssets } from '@/lib/brandTheme';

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
  } | null;
  ssoError?: string | null;
}

export function LandingAndAuthView({
  theme,
  setTheme,
  themePreset,
  customPrimary,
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
}: LandingAndAuthViewProps) {
  // Home / Sign-In / Sign-Up always reflect the Ocean Teal + Orange brand logo theme prior to login
  const effectivePreset = themePreset || 'cyan';
  const effectiveCustomPrimary = customPrimary || '#0891b2';
  const { logoSrc, iconSrc } = useThemeBrandAssets({
    themePreset: effectivePreset,
    isDark: theme === 'dark',
    customPrimary: effectiveCustomPrimary,
  });

  // Compact landing page login state
  const [loginEmail, setLoginEmail] = useState('admin@akmillets.com');
  const [loginPassword, setLoginPassword] = useState('Password123!');
  const [rememberMe, setRememberMe] = useState(true);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Quick inquiry state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const onCompactLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      await handleLogin({ email: loginEmail, password: loginPassword });
    } catch (err: any) {
      setLoginError(err.message || 'Login failed');
    } finally {
      setLoginBusy(false);
    }
  };

  const triggerOneClick = (email: string, pass: string) => {
    setLoginEmail(email);
    setLoginPassword(pass);
    setLoginError(null);
    setLoginBusy(true);
    handleLogin({ email, password: pass }).catch((err: any) => {
      setLoginError(err.message || 'Login failed');
      setLoginBusy(false);
    });
  };

  const containerRef = React.useRef<HTMLDivElement>(null);

  const scrollToSection = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      window.history.pushState(null, '', `#${id}`);
    }
  };

  // Auto-scroll on mount if URL already contains a section anchor
  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      const id = window.location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      }
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className="min-h-screen w-full overflow-y-auto overflow-x-hidden bg-muted/40 dark:bg-background text-foreground flex flex-col justify-between selection:bg-primary/20 selection:text-primary scroll-smooth"
    >
      {/* Top Navbar Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-white/95 dark:bg-card/90 backdrop-blur-md px-4 sm:px-6 lg:px-10 py-3 transition-colors">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Left: Brand Logo + India Country Pill */}
          <div className="flex items-center gap-3 sm:gap-4">
            <img
              src={logoSrc}
              alt="Inaiya Kanakku — Billing + Business"
              className="h-10 sm:h-11 w-auto object-contain select-none cursor-pointer"
              draggable={false}
              onClick={() => {
                setAuthMode('login');
                containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
            <Badge tone="outline" className="hidden sm:inline-flex gap-1.5 px-2.5 py-1 h-auto rounded-full bg-muted text-foreground">
              <span className="text-sm leading-none">🇮🇳</span>
              <span className="font-semibold">IN</span>
              <span className="text-[10px] text-muted-foreground font-mono">GST Edition</span>
            </Badge>
          </div>

          {/* Center: Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-xs font-semibold text-muted-foreground dark:text-muted-foreground">
            <a
              href="#features"
              onClick={(e) => scrollToSection(e, 'features')}
              className="hover:text-primary transition-colors cursor-pointer"
            >
              Features
            </a>
            <a
              href="#gst-invoicing"
              onClick={(e) => scrollToSection(e, 'gst-invoicing')}
              className="hover:text-primary transition-colors cursor-pointer"
            >
              GST &amp; Invoicing
            </a>
            <a
              href="#pricing"
              onClick={(e) => scrollToSection(e, 'pricing')}
              className="hover:text-primary transition-colors cursor-pointer"
            >
              Pricing
            </a>
            <a
              href="#contact"
              onClick={(e) => scrollToSection(e, 'contact')}
              className="hover:text-primary transition-colors cursor-pointer"
            >
              Contact
            </a>
          </nav>

          {/* Right: Theme Toggle & Quick Action Buttons */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <ThemeToggle
              theme={theme}
              onThemeChange={(next) => setTheme(next === 'dark' ? 'dark' : 'light')}
            />

            <Button
              type="button"
              size="sm"
              variant={authMode === 'login' ? 'secondary' : 'ghost'}
              onClick={() => { setAuthMode('login'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className={cn(
                "text-xs font-semibold",
                authMode === 'login' && "text-primary bg-primary/10 border border-primary/25 hover:bg-primary/15"
              )}
            >
              Login
            </Button>

            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => { setAuthMode('register'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className="text-xs font-semibold"
            >
              Sign up
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-20">
        
        {/* HERO SECTION */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          
          {/* Left Column: Heading, Value Proposition, Feature Highlights & Live Invoice Showcase */}
          <div className="lg:col-span-7 xl:col-span-7 space-y-6">
            
            {/* Trust Badge */}
            <Badge
              tone="outline"
              className="gap-2 px-3 py-1 h-auto rounded-full text-xs font-semibold bg-primary/8 text-primary ring-primary/25"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-orange-500 dark:text-orange-400" />
              <span>100% Safe &amp; Secure | GST Compliant</span>
            </Badge>

            {/* Main Headline */}
            <div className="space-y-2.5">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-foreground dark:text-white tracking-tight leading-[1.15]">
                Simple <span className="text-[#0e7490] dark:text-cyan-400">Invoicing</span>
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-orange-500 ml-1.5 align-baseline" />
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed font-normal">
                Create <strong className="font-semibold text-foreground dark:text-white">invoices for free in 10 seconds ⚡</strong><br />
                Customize templates, share bills on WhatsApp, collect payments instantly!
              </p>
            </div>

            {/* Feature Highlights Quick Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-card border border-border font-medium text-foreground dark:text-slate-200 shadow-2xs">
                <Zap className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                <span>10s POS Billing</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-card border border-border font-medium text-foreground dark:text-slate-200 shadow-2xs">
                <Send className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                <span>WhatsApp QR Bills</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-card border border-border font-medium text-foreground dark:text-slate-200 shadow-2xs">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Auto GST Split</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-card border border-border font-medium text-foreground dark:text-slate-200 shadow-2xs">
                <Boxes className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                <span>Live Stock Sync</span>
              </div>
            </div>

            {/* Visual Product Ecosystem & Live Preview */}
            <div className="relative">
              <div className="absolute -inset-3 bg-gradient-to-tr from-cyan-100/90 via-teal-50/70 to-orange-100/80 dark:from-cyan-950/35 dark:via-teal-950/20 dark:to-orange-950/25 rounded-3xl blur-2xl -z-10" />

              <div className="relative bg-card border border-border/90 dark:border-border rounded-2xl shadow-xl p-4 sm:p-5 space-y-3.5 overflow-hidden">
                
                {/* Floating Badge: WhatsApp Sent */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-cyan-50/80 dark:bg-cyan-950/40 border border-cyan-200/80 dark:border-cyan-800/50 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                      <Send className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-foreground">Invoice Sent on WhatsApp!</div>
                      <div className="text-[10px] text-[#0e7490] dark:text-cyan-300 font-medium">PDF bill + 1-click UPI QR Code</div>
                    </div>
                  </div>
                  <Badge tone="warning" size="sm" className="uppercase tracking-wider font-bold text-[9px]">Delivered</Badge>
                </div>

                {/* Central Tax Invoice Mockup */}
                <div className="rounded-xl border border-border bg-muted/40/70 dark:bg-muted/30 p-3 space-y-2.5 shadow-inner">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={iconSrc}
                        alt="Logo"
                        className="h-6 w-6 rounded object-contain shadow-2xs"
                      />
                      <div>
                        <div className="text-xs font-bold text-foreground">TAX INVOICE</div>
                        <div className="text-[10px] text-muted-foreground font-mono">#INV-2026-0048</div>
                      </div>
                    </div>
                    <Badge tone="success" size="sm" dot className="font-bold text-[10px]">
                      PAID
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div>
                      <div className="text-muted-foreground uppercase font-semibold">Billed To</div>
                      <div className="font-bold text-foreground">Acme Retailers Pvt Ltd</div>
                      <div className="text-muted-foreground font-mono">GSTIN: 33AAAAA0000A1Z5</div>
                    </div>
                    <div className="text-right">
                      <div className="text-muted-foreground uppercase font-semibold">Settlement</div>
                      <div className="font-bold text-foreground">Instant UPI Bank Transfer</div>
                      <div className="text-emerald-600 dark:text-emerald-400 font-medium">Zero Gateway Fees</div>
                    </div>
                  </div>

                  {/* Items Preview Table */}
                  <div className="rounded-lg border border-border bg-card overflow-hidden">
                    <table className="w-full text-[10px]">
                      <thead>
                        <tr className="bg-muted/70 dark:bg-muted text-muted-foreground">
                          <th className="py-1 px-2 text-left font-bold">Item Description</th>
                          <th className="py-1 px-1.5 text-right font-bold">Qty</th>
                          <th className="py-1 px-1.5 text-right font-bold">GST</th>
                          <th className="py-1 px-2 text-right font-bold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-border">
                        <tr>
                          <td className="py-1 px-2 font-medium">Organic Foxtail Millet (100kg)</td>
                          <td className="py-1 px-1.5 text-right">1</td>
                          <td className="py-1 px-1.5 text-right text-muted-foreground">18%</td>
                          <td className="py-1 px-2 text-right font-semibold">₹7,670</td>
                        </tr>
                        <tr>
                          <td className="py-1 px-2 font-medium">Roasted Millet Flakes (50pk)</td>
                          <td className="py-1 px-1.5 text-right">2</td>
                          <td className="py-1 px-1.5 text-right text-muted-foreground">12%</td>
                          <td className="py-1 px-2 text-right font-semibold">₹2,950</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Total Line */}
                  <div className="flex items-center justify-between pt-0.5">
                    <div className="text-[10px] text-muted-foreground">
                      Tax: <span className="font-semibold text-foreground dark:text-slate-300">₹1,470 (CGST+SGST)</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] font-bold text-muted-foreground mr-1.5">Total:</span>
                      <span className="text-sm font-extrabold text-primary">₹10,620.00</span>
                    </div>
                  </div>
                </div>

                {/* Floating Highlights (Grid of 2) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-cyan-50/70 dark:bg-cyan-950/30 border border-cyan-200/70 dark:border-cyan-900/50 shadow-2xs">
                    <div className="w-6.5 h-6.5 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                      <CreditCard className="h-3 w-3" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-foreground">Payment Received! 💰</div>
                      <div className="text-[9px] text-muted-foreground">UPI auto-reconciliation in 10s</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2 rounded-xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-900/50 shadow-2xs">
                    <div className="w-6.5 h-6.5 rounded-lg bg-orange-500 text-white flex items-center justify-center shrink-0">
                      <Receipt className="h-3 w-3" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-foreground">Tally &amp; GST Ready ⚡</div>
                      <div className="text-[9px] text-muted-foreground">1-click GSTR-1, 3B &amp; E-Way bill</div>
                    </div>
                  </div>
                </div>

                {/* Integration Pills Strip */}
                <div className="flex items-center justify-between pt-1 border-t border-border text-[10px] text-muted-foreground">
                  <span className="font-semibold text-foreground">Integrates with:</span>
                  <div className="flex items-center gap-1.5">
                    <Badge size="sm" tone="neutral" className="font-mono text-[9px]">Tally</Badge>
                    <Badge size="sm" tone="neutral" className="font-mono text-[9px]">GST Portal</Badge>
                    <Badge size="sm" tone="neutral" className="font-mono text-[9px]">WhatsApp</Badge>
                    <Badge size="sm" tone="neutral" className="font-mono text-[9px]">Shopify</Badge>
                  </div>
                </div>

              </div>
            </div>

            {/* Social Proof & Platform Capabilities */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                <span className="text-amber-500 text-sm">🤝</span>
                <span>Trusted by 25,00,000+ Businesses across India</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-muted-foreground dark:text-muted-foreground">
                <span className="flex items-center gap-1 font-medium">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Web Cloud Edition
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 font-medium">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Multi-Company GST
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 font-medium">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> WhatsApp Sharing
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground dark:text-muted-foreground italic">
                * Accessible directly on any desktop, laptop, or tablet browser without needing mobile app installations.
              </p>
            </div>

          </div>

          {/* Right Column: Spacious, Professional Sign In / Sign Up Card */}
          <div className="lg:col-span-5 xl:col-span-5 relative flex justify-center lg:justify-end self-start">
            <div className="bg-card border border-cyan-200/70 dark:border-cyan-900/50 rounded-3xl shadow-2xl p-7 sm:p-9 max-w-[500px] w-full space-y-6">
              
              {/* Liro Mode Switcher Tabs */}
              <Tabs value={authMode} onValueChange={(v) => setAuthMode(v as 'login' | 'register')}>
                <TabsList variant="segmented" className="w-full h-11 p-1 rounded-xl">
                  <TabsTrigger value="login" className="flex-1 gap-2 rounded-lg text-xs sm:text-sm">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Sign In</span>
                  </TabsTrigger>
                  <TabsTrigger value="register" className="flex-1 gap-2 rounded-lg text-xs sm:text-sm">
                    <Sparkles className="h-3.5 w-3.5 text-orange-500" />
                    <span>Create Workspace</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {authMode === 'login' ? (
                /* Spacious, Clean Login Form */
                <div className="space-y-5">
                  <form onSubmit={onCompactLoginSubmit} className="space-y-4">
                    <Field label="Work Email" required>
                      <Input
                        type="email"
                        name="email"
                        autoComplete="username"
                        spellCheck={false}
                        enterKeyHint="next"
                        size="lg"
                        leading={<Mail />}
                        placeholder="Email address (e.g. admin@akmillets.com)"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        wrapperClassName="h-11 rounded-xl"
                      />
                    </Field>

                    <Field label="Password" required>
                      <PasswordInput
                        name="password"
                        autoComplete="current-password"
                        enterKeyHint="done"
                        size="lg"
                        leading={<Lock />}
                        placeholder="Password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        wrapperClassName="h-11 rounded-xl"
                      />
                    </Field>

                    {/* Remember me & Forgot Password */}
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <Field inline label="Keep me signed in" className="text-xs [&_label]:text-xs [&_label]:font-medium [&_label]:text-muted-foreground">
                        <Checkbox
                          checked={rememberMe}
                          onCheckedChange={(checked) => setRememberMe(!!checked)}
                        />
                      </Field>
                      <Button
                        type="button"
                        variant="link"
                        onClick={() => void appAlert({ title: 'Password Reset', message: 'Password reset link has been dispatched to your email address.', variant: 'info' })}
                        className="text-xs font-medium text-primary"
                      >
                        Forgot?
                      </Button>
                    </div>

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
                      className="w-full h-11 font-bold text-sm rounded-xl"
                    >
                      Sign in
                    </Button>

                    {oidcConfig?.enabled && (
                      <>
                        <div className="relative flex py-1 items-center">
                          <div className="grow border-t border-border/70" />
                          <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                            or
                          </span>
                          <div className="grow border-t border-border/70" />
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="lg"
                          onClick={() => {
                            window.location.href = '/api/v1/auth/oidc/login';
                          }}
                          className="w-full h-11 font-semibold text-xs sm:text-sm rounded-xl gap-2"
                        >
                          <ShieldCheck className="h-4 w-4 text-primary" />
                          <span>Continue with {oidcConfig.providerName || 'SSO'}</span>
                        </Button>
                      </>
                    )}
                  </form>

                  {/* 1-Click Demo Logins */}
                  <div className="pt-3.5 border-t border-border/60 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Instant 1-Click Demo Accounts:
                      </span>
                    </div>
                    <div className="grid gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        onClick={() => triggerOneClick('admin@akmillets.com', 'Password123!')}
                        className="w-full h-10 justify-between px-3.5 rounded-xl text-xs font-semibold border-cyan-200/80 dark:border-cyan-800 bg-cyan-50/70 hover:bg-cyan-100/80 dark:bg-cyan-950/40 dark:hover:bg-cyan-900/50 text-[#155e75] dark:text-cyan-300"
                        title="Login as Owner (AK Millet)"
                      >
                        <span className="flex items-center gap-1.5">👑 admin@akmillets.com (Owner)</span>
                        <Badge tone="warning" size="sm" className="font-bold text-[10px]">AK Millet</Badge>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        onClick={() => triggerOneClick('staff@akmillets.com', 'Password123!')}
                        className="w-full h-10 justify-between px-3.5 rounded-xl text-xs font-semibold"
                        title="Login as Staff (AK Millet)"
                      >
                        <span className="flex items-center gap-1.5">💼 staff@akmillets.com (Staff)</span>
                        <Badge tone="neutral" size="sm" className="font-bold text-[10px]">AK Millet</Badge>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        onClick={() => triggerOneClick('zenith.admin@zenith.com', 'Password123!')}
                        className="w-full h-10 justify-between px-3.5 rounded-xl text-xs font-semibold"
                        title="Login as Admin (Zenith Enterprise)"
                      >
                        <span className="flex items-center gap-1.5">🏢 zenith.admin@zenith.com (Admin)</span>
                        <Badge tone="neutral" size="sm" className="font-bold text-[10px]">Zenith</Badge>
                      </Button>
                    </div>
                  </div>

                  <div className="text-center pt-1">
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => setAuthMode('register')}
                      className="text-xs sm:text-sm font-semibold text-primary"
                    >
                      Don&apos;t have an account? Sign up for free &rarr;
                    </Button>
                  </div>
                </div>
              ) : (
                /* Spacious Register Mode - Fields Strictly One After Another */
                <form onSubmit={handleRegister} className="space-y-4">
                  <Field label="Business or Company Name" required>
                    <Input
                      name="organization"
                      autoComplete="organization"
                      enterKeyHint="next"
                      size="lg"
                      leading={<Building2 />}
                      placeholder="e.g. Acme Retailers Pvt Ltd"
                      value={regCompany}
                      onChange={(e) => setRegCompany(e.target.value)}
                      wrapperClassName="h-11 rounded-xl"
                    />
                  </Field>

                  <Field label="Full Name" required>
                    <Input
                      name="name"
                      autoComplete="name"
                      enterKeyHint="next"
                      size="lg"
                      leading={<User />}
                      placeholder="e.g. Anand Kumar"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      wrapperClassName="h-11 rounded-xl"
                    />
                  </Field>

                  <Field label="Work Email Address" required>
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
                      wrapperClassName="h-11 rounded-xl"
                    />
                  </Field>

                  <Field label="Create Password (8+ characters)" required>
                    <PasswordInput
                      name="new-password"
                      autoComplete="new-password"
                      minLength={8}
                      enterKeyHint="done"
                      size="lg"
                      leading={<Lock />}
                      placeholder="••••••••••••"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      wrapperClassName="h-11 rounded-xl"
                    />
                  </Field>

                  <Field label="Base Accounting Currency">
                    <Select
                      value={regCurrency}
                      onValueChange={setRegCurrency}
                      size="lg"
                      placeholder="Select accounting currency"
                      className="h-11 rounded-xl"
                    >
                      <SelectItem value="INR" hint="Indian Rupee • GST Ready">INR (₹) - Indian Rupee</SelectItem>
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
                    className="w-full h-11 font-bold text-sm rounded-xl"
                  >
                    Create Workspace &amp; Start Free
                  </Button>

                  <div className="text-center pt-1">
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => setAuthMode('login')}
                      className="text-xs sm:text-sm font-semibold text-primary"
                    >
                      &larr; Already have an account? Sign in
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>

        </div>

        {/* SECTION 1: FEATURES */}
        <section id="features" className="pt-12 border-t border-border scroll-mt-20">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <Badge tone="outline" className="gap-1.5 px-3 py-1 h-auto rounded-full text-xs font-semibold bg-primary/8 text-primary ring-primary/25">
              <Zap className="h-3.5 w-3.5 text-orange-500" />
              <span>Powerful Platform Features</span>
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground dark:text-white tracking-tight">
              Designed for Speed, Accuracy &amp; Indian Commerce
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Everything your business needs to invoice clients, manage warehouses, and collect payments in one seamless workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            
            <div className="bg-card border border-border rounded-xl p-5 shadow-xs hover:shadow-md transition-all space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-cyan-100 dark:bg-cyan-950/60 text-[#0e7490] dark:text-cyan-400 flex items-center justify-center">
                <Receipt className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-foreground">10-Second Counter Billing &amp; POS</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Fast counter billing with integrated barcode scanning, batch lookups, multi-item discounts, and 1-click thermal (2"/3") and standard A4 printing.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs hover:shadow-md transition-all space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Send className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-foreground">WhatsApp &amp; Email Bill Sharing</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Deliver professional tax invoices directly to customer WhatsApp chats with dynamic UPI QR payment links and automated pending payment reminders.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs hover:shadow-md transition-all space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Boxes className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-foreground">Live Inventory &amp; Multi-Godown</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Real-time stock inflows, batch and expiry monitoring, automatic stock deduction on billing, and low-stock replenishment alerts.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs hover:shadow-md transition-all space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <FileSpreadsheet className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-foreground">Quotations &amp; Proforma Invoices</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Send polished estimates and rate agreements with digital signatures; convert approved quotes into tax invoices in 1 click without retyping.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs hover:shadow-md transition-all space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <BarChart3 className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-foreground">Customer &amp; Vendor Ledgers</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Track outstanding receivables, vendor payables, automated payment receipts, credit/debit notes, and customer aging statements with ease.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs hover:shadow-md transition-all space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Users className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-foreground">Multi-Company &amp; Granular RBAC</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Run multiple sister concerns or branch entities from one dashboard with tailored permissions for Owners, Accountants, and Sales Staff.
              </p>
            </div>

          </div>
        </section>

        {/* SECTION 2: GST & INVOICING */}
        <section id="gst-invoicing" className="pt-12 border-t border-border scroll-mt-20">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <Badge tone="success" className="gap-1.5 px-3 py-1 h-auto rounded-full text-xs font-semibold ring-1 ring-success/25">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>100% Tax Compliant</span>
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground dark:text-white tracking-tight">
              Automated GST Compliance. Zero Accounting Headaches.
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Built-in tax engine accurately partitions intra-state and inter-state GST with verified HSN/SAC codes.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            <div className="bg-card border border-border rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold text-xs">
                  01
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Automatic CGST, SGST &amp; IGST Partitioning</h3>
                  <div className="text-[11px] text-muted-foreground">State Code &amp; Jurisdiction Intelligence</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When creating an invoice, Inaiya Kanakku automatically checks the buyer's GSTIN state code against your company location. Intra-state bills get CGST + SGST while inter-state bills get IGST — eliminating human calculation errors completely.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-cyan-100 dark:bg-cyan-950/60 text-[#0e7490] dark:text-cyan-400 flex items-center justify-center font-bold text-xs">
                  02
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">10,000+ HSN &amp; SAC Code Directory</h3>
                  <div className="text-[11px] text-muted-foreground">Pre-loaded Official Tax Slabs</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Search products by commodity name or number. All goods and service codes are tagged with standardized GST slab rates (0%, 5%, 12%, 18%, and 28%), making item onboarding and barcode labeling instant.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center font-bold text-xs">
                  03
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">GSTR-1, GSTR-3B &amp; GSTR-9 Ready</h3>
                  <div className="text-[11px] text-muted-foreground">1-Click Government Portal Exports</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Generate audit-ready Excel and government-compliant JSON files for direct portal filing. Give your Chartered Accountant clean B2B, B2CL, B2CS, and HSN summary tables with zero manual reconciliations.
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center font-bold text-xs">
                  04
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">E-Way Bill Generation &amp; RCM Support</h3>
                  <div className="text-[11px] text-muted-foreground">Logistics &amp; Reverse Charge Ready</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Export transport data for shipments exceeding ₹50,000 threshold. Full compliance for Reverse Charge Mechanism (RCM) on procurement from unregistered vendors and linked credit/debit return notes.
              </p>
            </div>

          </div>
        </section>

        {/* SECTION 3: PRICING */}
        <section id="pricing" className="pt-12 border-t border-border scroll-mt-20">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <Badge tone="outline" className="gap-1.5 px-3 py-1 h-auto rounded-full text-xs font-semibold bg-primary/8 text-primary ring-primary/25">
              <Star className="h-3.5 w-3.5 text-orange-500" />
              <span>Transparent Plans</span>
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground dark:text-white tracking-tight">
              Simple Plans Built for Indian MSMEs &amp; Growing Businesses
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Start free, scale smoothly. No hidden setup fees, cancel anytime.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Plan 1: Free Starter */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Starter</div>
                <div className="text-2xl font-extrabold text-foreground mt-1">₹0</div>
                <div className="text-[11px] text-muted-foreground">Free forever for micro vendors</div>
                
                <div className="h-px bg-border my-4" />
                
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Up to 50 Tax Invoices / month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>1 Company Workspace</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>WhatsApp Bill Sharing with QR</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Basic Customer &amp; Vendor Ledgers</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Single User Access</span>
                  </li>
                </ul>
              </div>

              <Button
                variant="outline"
                onClick={() => { setAuthMode('register'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="w-full text-xs font-semibold cursor-pointer"
              >
                Get Started Free
              </Button>
            </div>

            {/* Plan 2: Growth Plan (Most Popular) */}
            <div className="bg-card border-2 border-primary rounded-xl p-6 shadow-lg flex flex-col justify-between space-y-4 relative">
              <Badge
                tone="primary"
                className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 h-auto rounded-full font-bold text-[10px] uppercase tracking-wider shadow-xs"
              >
                Most Popular
              </Badge>
              <div>
                <div className="text-xs font-bold text-[#0e7490] dark:text-cyan-400 uppercase tracking-wider">Growth Business</div>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl font-extrabold text-foreground">₹499</span>
                  <span className="text-xs text-muted-foreground">/ month</span>
                </div>
                <div className="text-[11px] text-muted-foreground">Billed annually at ₹4,999/year</div>
                
                <div className="h-px bg-border my-4" />
                
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2 font-semibold text-foreground">
                    <Check className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                    <span>Unlimited GST Invoices &amp; Bills</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                    <span>3 Multi-Company Workspaces</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                    <span>Live Inventory, Batches &amp; Barcodes</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                    <span>1-Click GSTR-1, 3B &amp; E-Way Bill Exports</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                    <span>5 Staff Users with Granular RBAC</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[#0891b2] shrink-0" />
                    <span>Quotations &amp; Sales Orders Pipeline</span>
                  </li>
                </ul>
              </div>

              <Button
                variant="primary"
                size="md"
                onClick={() => { setAuthMode('register'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="w-full text-xs font-bold"
              >
                Start 14-Day Free Trial
              </Button>
            </div>

            {/* Plan 3: Enterprise */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Enterprise &amp; Multi-Branch</div>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-extrabold text-foreground">₹1,299</span>
                  <span className="text-xs text-muted-foreground">/ month</span>
                </div>
                <div className="text-[11px] text-muted-foreground">For multi-branch retail &amp; wholesale</div>
                
                <div className="h-px bg-border my-4" />
                
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2 font-semibold">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Unlimited Companies &amp; Warehouses</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Custom PDF Document Studio &amp; Formulas</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Unlimited Users with Custom Roles</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Scheduled Automated PDF &amp; GST Reports</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Priority Phone &amp; On-Site Support</span>
                  </li>
                </ul>
              </div>

              <Button variant="outline" size="md" asChild className="w-full text-xs font-semibold">
                <a href="#contact">Contact Enterprise Sales</a>
              </Button>
            </div>

          </div>
        </section>

        {/* SECTION 4: CONTACT & SUPPORT */}
        <section id="contact" className="pt-12 border-t border-border scroll-mt-20">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <Badge tone="success" className="gap-1.5 px-3 py-1 h-auto rounded-full text-xs font-semibold ring-1 ring-success/25">
              <Phone className="h-3.5 w-3.5" />
              <span>Contact Details &amp; Support</span>
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground dark:text-white tracking-tight">
              We're Here to Help Your Business Grow
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Reach out for product walkthroughs, onboarding assistance, GST billing setups, or custom enterprise requirements.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* Contact Information Cards */}
            <div className="lg:col-span-7 space-y-4">
              
              {/* Email Card */}
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-[#0e7490] dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <Mail className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Email Support &amp; Queries</div>
                  <a
                    href="mailto:kanakkupro@gmail.com"
                    className="text-sm sm:text-base font-bold text-[#0e7490] dark:text-cyan-400 hover:underline block"
                  >
                    kanakkupro@gmail.com
                  </a>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Send us your billing queries, GST consultation requests, or custom features. We typically reply within 2 business hours.
                  </p>
                </div>
              </div>

              {/* Mobile / Phone Card */}
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Phone className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Call or WhatsApp Support</div>
                  <a
                    href="tel:8939308053"
                    className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 hover:underline block"
                  >
                    +91 8939308053 (Mobile: 8939308053)
                  </a>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Available Monday to Saturday, 9:00 AM – 7:00 PM IST for phone calls, WhatsApp messages, and remote screen assistance.
                  </p>
                </div>
              </div>

              {/* Office Address Card */}
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <MapPin className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Registered Office Address</div>
                  <div className="text-xs sm:text-sm font-bold text-foreground leading-snug">
                    No:2, Mylai Ramamurthy street, Vembuli Nagar, Sembakkam, Chengalpattu - 600073
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tamil Nadu, India • Pin Code: 600073
                  </p>
                </div>
              </div>

            </div>

            {/* Fast Message / Inquiry Form */}
            <div className="lg:col-span-5 bg-card border border-border rounded-xl p-5 sm:p-6 shadow-md space-y-3.5">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">Send Us a Quick Message</h3>
                <p className="text-xs text-muted-foreground">
                  Leave your details and our team will get in touch with you right away.
                </p>
              </div>

              {contactSubmitted ? (
                <Alert tone="success" title="Message Received!">
                  Thank you. We will reach out to you on {contactPhone || contactEmail || 'your contact'} shortly.
                </Alert>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setContactSubmitted(true);
                  }}
                  className="space-y-3"
                >
                  <Field label="Your Name / Business" required className="[&_label]:text-xs">
                    <Input
                      name="name"
                      autoComplete="name"
                      size="sm"
                      placeholder="Your Name / Business"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                    />
                  </Field>
                  <Field label="Email Address" required className="[&_label]:text-xs">
                    <Input
                      type="email"
                      name="email"
                      autoComplete="email"
                      spellCheck={false}
                      size="sm"
                      placeholder="Email Address"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                    />
                  </Field>
                  <Field label="Mobile Number" required className="[&_label]:text-xs">
                    <Input
                      type="tel"
                      name="tel"
                      autoComplete="tel"
                      size="sm"
                      placeholder="Mobile Number (e.g. 8939308053)"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                    />
                  </Field>
                  <Field label="Message" required className="[&_label]:text-xs">
                    <Textarea
                      name="message"
                      rows={3}
                      placeholder="How can we help your business?"
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      className="text-xs"
                    />
                  </Field>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="w-full text-xs font-bold"
                  >
                    Send Inquiry
                  </Button>
                </form>
              )}
            </div>

          </div>
        </section>

      </main>

      {/* Global Footer */}
      <footer className="w-full border-t border-border bg-card px-4 sm:px-6 lg:px-10 py-8 text-xs text-muted-foreground">
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src={logoSrc}
                alt="Inaiya Kanakku — Billing + Business"
                className="h-8 w-auto object-contain"
              />
              <span className="text-muted-foreground">|</span>
              <span className="text-[11px] text-muted-foreground">Billing + Business Platform</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px]">
              <a href="mailto:kanakkupro@gmail.com" className="hover:text-primary transition-colors flex items-center gap-1">
                <Mail className="h-3 w-3" /> kanakkupro@gmail.com
              </a>
              <span>•</span>
              <a href="tel:8939308053" className="hover:text-primary transition-colors flex items-center gap-1">
                <Phone className="h-3 w-3" /> +91 8939308053
              </a>
              <span>•</span>
              <span className="text-muted-foreground">Chengalpattu - 600073, Tamil Nadu</span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-border text-[11px] text-muted-foreground">
            <div>
              © {new Date().getFullYear()} Inaiya Kanakku. Built for Indian Businesses, MSMEs &amp; Retailers.
            </div>
            <div className="flex items-center gap-3">
              <a
                href="#features"
                onClick={(e) => scrollToSection(e, 'features')}
                className="hover:underline cursor-pointer"
              >
                Features
              </a>
              <a
                href="#gst-invoicing"
                onClick={(e) => scrollToSection(e, 'gst-invoicing')}
                className="hover:underline cursor-pointer"
              >
                GST Compliance
              </a>
              <a
                href="#pricing"
                onClick={(e) => scrollToSection(e, 'pricing')}
                className="hover:underline cursor-pointer"
              >
                Pricing
              </a>
              <a
                href="#contact"
                onClick={(e) => scrollToSection(e, 'contact')}
                className="hover:underline cursor-pointer"
              >
                Contact
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

