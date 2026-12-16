import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  Receipt,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, PasswordInput } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  getPublicLegalPageFromLocation,
  type PublicLegalPage,
} from '@/lib/publicRoutes';

export { getPublicLegalPageFromLocation, type PublicLegalPage };

interface DeletePreviewData {
  email?: string;
  displayName?: string;
  companiesToDelete?: Array<{ id: string; display_name: string }>;
  sharedCompaniesCount?: number;
  invoicesCount?: number;
  customersCount?: number;
  productsCount?: number;
}

interface PublicLegalViewProps {
  page: PublicLegalPage;
  logoSrc: string;
  token: string | null;
  user: { id: string; email: string; displayName: string } | null;
  googleEnabled?: boolean;
  onNavigatePage: (page: PublicLegalPage | null) => void;
  onAccountDeleted: (info: { email?: string; displayName?: string }) => void;
}

export function PublicLegalView({
  page,
  logoSrc,
  token: parentToken,
  user: parentUser,
  googleEnabled,
  onNavigatePage,
  onAccountDeleted,
}: PublicLegalViewProps) {
  const [localToken, setLocalToken] = useState<string | null>(parentToken);
  const [localUser, setLocalUser] = useState<{ email: string; displayName: string } | null>(
    parentUser ? { email: parentUser.email, displayName: parentUser.displayName } : null
  );

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [preview, setPreview] = useState<DeletePreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletedSuccess, setDeletedSuccess] = useState<{
    email?: string;
    displayName?: string;
  } | null>(null);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMobile, setContactMobile] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  useEffect(() => {
    if (parentToken && parentUser) {
      setLocalToken(parentToken);
      setLocalUser({ email: parentUser.email, displayName: parentUser.displayName });
    }
  }, [parentToken, parentUser]);

  const loadDeletePreview = async (authToken: string) => {
    setPreviewLoading(true);
    setDeleteError(null);
    try {
      const res = await fetch('/api/v1/me/delete-preview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Unable to inspect account data.');
      }
      setPreview(json?.data || json);
    } catch (err: any) {
      setDeleteError(err?.message || 'Unable to load account deletion summary.');
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (page === 'delete-account' && localToken && !deletedSuccess) {
      loadDeletePreview(localToken);
    }
  }, [page, localToken, deletedSuccess]);

  const handleSignInForDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!loginEmail.trim() || !loginPassword) {
      setAuthError('Enter your Inaiya Kanakku email address and password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Invalid email or password.');
      }
      const data = json?.data || json;
      setLocalToken(data.token);
      setLocalUser({
        email: data.user?.email || loginEmail.trim(),
        displayName: data.user?.displayName || '',
      });
      if (data.token) {
        try {
          localStorage.setItem('auth_token', data.token);
          if (data.activeCompany?.id) {
            localStorage.setItem('active_company_id', data.activeCompany.id);
          }
        } catch {
          // ignore storage restrictions
        }
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleConfirmDeletion = async () => {
    if (!localToken) return;
    if (confirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm permanent account deletion.');
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch('/api/v1/me', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localToken}`,
        },
        body: JSON.stringify({ confirmText: 'DELETE' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to delete account.');
      }
      try {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('active_company_id');
      } catch {
        // ignore
      }
      const info = {
        email: localUser?.email || preview?.email,
        displayName: localUser?.displayName || preview?.displayName,
      };
      setDeletedSuccess(info);
      setLocalToken(null);
      setLocalUser(null);
      setPreview(null);
      onAccountDeleted(info);
    } catch (err: any) {
      setDeleteError(err?.message || 'Account deletion failed.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigatePage(null)}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <img
              src={logoSrc}
              alt="Inaiya Kanakku"
              className="h-9 w-auto object-contain"
            />
          </button>

          <nav aria-label="Public pages" className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
            {(
              [
                { id: 'contact', label: 'Contact Us' },
                { id: 'privacy', label: 'Privacy Policy' },
                { id: 'delete-account', label: 'Delete Account' },
                { id: 'terms', label: 'Terms' },
              ] as const
            ).map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigatePage(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigatePage(null)}
              className="hidden sm:inline-flex gap-1.5 text-xs ml-2 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to App
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {page === 'contact' && (
          <article className="bg-card border border-border rounded-2xl p-6 sm:p-10 space-y-8 shadow-xs">
            <div className="space-y-2 border-b border-border pb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Contact Us
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Contact AK Millet Snacks &amp; Inaiya Kanakku
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Reach out for product inquiries, billing support, or onboarding assistance.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-6 items-start">
              <section className="space-y-4">
                <h2 className="text-base font-bold text-foreground">Business &amp; Support Details</h2>
                <address className="not-italic rounded-xl border border-border bg-muted/20 p-5 space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <Building2 className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-muted-foreground">Company Name</div>
                      <div className="font-semibold text-foreground">AK Millet Snacks</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Receipt className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-muted-foreground">GSTIN</div>
                      <div className="font-mono font-semibold text-foreground">33BYVPA5417R1ZT</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-muted-foreground">Registered Address</div>
                      <div className="text-foreground leading-relaxed">
                        No : 2, Mailai Ramamurthy street, Vembuli Nagar, Sembakkam, Chengalpattu - 600073
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Mail className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-muted-foreground">Email</div>
                      <a
                        href="mailto:inaiyakanakku@gmail.com"
                        className="font-mono font-medium text-primary hover:underline break-all"
                      >
                        inaiyakanakku@gmail.com
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-muted-foreground">Mobile</div>
                      <a
                        href="tel:8939308053"
                        className="font-mono font-medium text-foreground hover:text-primary hover:underline"
                      >
                        8939308053
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="text-xs font-semibold text-muted-foreground">Working Hours</div>
                      <div className="text-foreground font-medium">
                        Monday – Saturday: 9:30 AM – 6:30 PM IST
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Sunday: Closed · Support responses within 1 business day
                      </div>
                    </div>
                  </div>
                </address>
              </section>

              <section className="space-y-4">
                <h2 className="text-base font-bold text-foreground">Send a Message</h2>
                {contactSubmitted ? (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-3 text-sm"
                  >
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Message Ready</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Thank you{contactName ? `, ${contactName}` : ''}. You can reach us directly at{' '}
                      <a href="mailto:inaiyakanakku@gmail.com" className="font-mono text-foreground underline">
                        inaiyakanakku@gmail.com
                      </a>{' '}
                      or{' '}
                      <a href="tel:8939308053" className="font-mono text-foreground underline">
                        8939308053
                      </a>
                      .
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setContactSubmitted(false);
                        setContactName('');
                        setContactEmail('');
                        setContactMobile('');
                        setContactMessage('');
                      }}
                      className="text-xs cursor-pointer"
                    >
                      Send Another Message
                    </Button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setContactSubmitted(true);
                    }}
                    className="rounded-xl border border-border p-5 space-y-3.5"
                  >
                    <div className="space-y-1">
                      <label htmlFor="public-contact-name" className="text-xs font-semibold text-foreground block">
                        Your Name
                      </label>
                      <Input
                        id="public-contact-name"
                        name="name"
                        autoComplete="name"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Enter your name"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="public-contact-email" className="text-xs font-semibold text-foreground block">
                        Email
                      </label>
                      <Input
                        id="public-contact-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="public-contact-mobile" className="text-xs font-semibold text-foreground block">
                        Mobile
                      </label>
                      <Input
                        id="public-contact-mobile"
                        name="tel"
                        type="tel"
                        autoComplete="tel"
                        value={contactMobile}
                        onChange={(e) => setContactMobile(e.target.value)}
                        placeholder="8939308053"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="public-contact-message" className="text-xs font-semibold text-foreground block">
                        Message
                      </label>
                      <Textarea
                        id="public-contact-message"
                        name="message"
                        rows={3}
                        required
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="How can we help?"
                        className="text-xs"
                      />
                    </div>
                    <Button type="submit" size="sm" className="btn-save w-full gap-1.5 text-xs font-semibold cursor-pointer">
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Submit Inquiry</span>
                    </Button>
                  </form>
                )}
              </section>
            </div>

            <section className="border-t border-border pt-6 grid sm:grid-cols-2 gap-4 text-xs text-muted-foreground">
              <div className="rounded-xl border border-border bg-muted/15 p-4 space-y-1">
                <div className="font-semibold text-foreground">Billing &amp; Compliance Support</div>
                <p className="leading-relaxed">
                  For GST invoicing queries, subscription billing, or account assistance, email{' '}
                  <a href="mailto:inaiyakanakku@gmail.com" className="font-mono text-primary hover:underline">
                    inaiyakanakku@gmail.com
                  </a>{' '}
                  or call <span className="font-mono text-foreground">8939308053</span> during working hours.
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/15 p-4 space-y-1">
                <div className="font-semibold text-foreground">Policies &amp; Account Governance</div>
                <p className="leading-relaxed">
                  Review our{' '}
                  <button
                    type="button"
                    onClick={() => onNavigatePage('privacy')}
                    className="text-primary font-medium hover:underline cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  ,{' '}
                  <button
                    type="button"
                    onClick={() => onNavigatePage('terms')}
                    className="text-primary font-medium hover:underline cursor-pointer"
                  >
                    Terms of Service
                  </button>
                  , or{' '}
                  <button
                    type="button"
                    onClick={() => onNavigatePage('delete-account')}
                    className="text-primary font-medium hover:underline cursor-pointer"
                  >
                    Account Deletion
                  </button>{' '}
                  guidelines.
                </p>
              </div>
            </section>
          </article>
        )}

        {page === 'privacy' && (
          <article className="bg-card border border-border rounded-2xl p-6 sm:p-10 space-y-8 shadow-xs">
            <div className="space-y-2 border-b border-border pb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" /> Privacy Policy
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Inaiya Kanakku Privacy Policy
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Applies to Inaiya Kanakku Web (<span className="font-mono">www.inaiyakanakku.com</span>) &amp;
                Android Mobile App (<span className="font-mono">com.inaiyakanakku.app</span>) · Last updated:
                December 2026
              </p>
            </div>

            <section className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <h2 className="text-base font-bold text-foreground">1. Information We Collect</h2>
              <p>
                Inaiya Kanakku collects only the information needed to operate your billing, GST invoicing, and
                business ledger workspace:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-foreground">Account Information:</strong> Name, email address,
                  hashed password credentials (never stored in plaintext), and optional profile picture
                  uploaded by you.
                </li>
                <li>
                  <strong className="text-foreground">Google Sign-In (Optional):</strong> When you choose
                  Continue with Google, we receive your verified name, email address, and profile avatar via
                  OAuth 2.0 / OpenID Connect solely for authentication.
                </li>
                <li>
                  <strong className="text-foreground">Business &amp; Billing Data:</strong> Company profile,
                  GSTIN, customer records, product catalog, invoices, quotations, and payment receipts created
                  within your tenant-isolated workspace.
                </li>
                <li>
                  <strong className="text-foreground">Photo Library Access (Mobile, Optional):</strong> The
                  mobile app requests photo gallery access (<span className="font-mono">expo-image-picker</span>)
                  only when you explicitly choose to upload or change your profile picture.
                </li>
              </ul>
            </section>

            <section className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <h2 className="text-base font-bold text-foreground">2. How We Use &amp; Protect Your Data</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>To authenticate sessions and isolate your company records by tenant ID (<span className="font-mono">company_id</span>).</li>
                <li>To generate invoices, tax breakdowns, payment ledgers, and business reports you request.</li>
                <li>All API communication is encrypted in transit over HTTPS/TLS.</li>
                <li>We do <strong className="text-foreground">not</strong> sell personal data or share billing records with third-party advertisers.</li>
              </ul>
            </section>

            <section className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <h2 className="text-base font-bold text-foreground">3. Third-Party Services</h2>
              <p>
                Authentication may optionally interact with Google Identity Services if you select Google
                Sign-In. Cloud hosting and PostgreSQL database infrastructure process workspace requests on our
                behalf under strict confidentiality and security controls.
              </p>
            </section>

            <section className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <h2 className="text-base font-bold text-foreground">4. Data Retention &amp; Account Deletion</h2>
              <p>
                We retain your workspace data while your account remains active. You may export your records or
                permanently delete your account and sole-owned workspace data at any time through our self-service
                deletion portal:
              </p>
              <div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onNavigatePage('delete-account')}
                  className="gap-2 text-xs font-semibold border-destructive/40 text-destructive hover:bg-destructive/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Open Account &amp; Data Deletion Page
                </Button>
              </div>
            </section>

            <section className="space-y-2 text-sm text-muted-foreground leading-relaxed border-t border-border pt-6">
              <h2 className="text-base font-bold text-foreground">5. Contact</h2>
              <p className="flex items-start gap-2">
                <Mail className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>
                  INAIYA KANAKKU (இணையக் கணக்கு) · No:2, Mylai Ramamurthy Street, Vembuli Nagar, Sembakkam,
                  Chengalpattu - 600073 · Email: <span className="font-mono text-foreground">support@inaiyakanakku.com</span>
                </span>
              </p>
            </section>
          </article>
        )}

        {page === 'terms' && (
          <article className="bg-card border border-border rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
            <div className="space-y-2 border-b border-border pb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                <FileText className="h-3.5 w-3.5" /> Terms of Service
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Inaiya Kanakku Terms of Service
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Effective December 2026 · Web &amp; Mobile (<span className="font-mono">com.inaiyakanakku.app</span>)
              </p>
            </div>
            <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
              <p>
                <strong className="text-foreground">1. Workspace Ownership &amp; Accuracy:</strong> You retain full
                ownership of customer, product, invoice, and payment data entered into your workspace. You are
                responsible for verifying GST rates, HSN/SAC codes, and statutory tax filings for your business.
              </p>
              <p>
                <strong className="text-foreground">2. Account Security:</strong> Keep your login credentials and
                device access secure. Notify us promptly if you suspect unauthorized access.
              </p>
              <p>
                <strong className="text-foreground">3. Subscription Plans:</strong> Starter, Growth, and Enterprise
                tiers govern monthly invoice limits and team member quotas as displayed in Plan &amp; Billing.
              </p>
              <p>
                <strong className="text-foreground">4. Termination &amp; Deletion:</strong> You can terminate and
                permanently erase your account at any time via{' '}
                <button
                  type="button"
                  onClick={() => onNavigatePage('delete-account')}
                  className="text-primary font-semibold hover:underline cursor-pointer"
                >
                  /delete-account
                </button>
                .
              </p>
            </div>
          </article>
        )}

        {page === 'delete-account' && (
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
              <div className="space-y-2 border-b border-border pb-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-destructive/10 text-destructive text-xs font-semibold">
                  <Trash2 className="h-3.5 w-3.5" /> Account &amp; Data Deletion
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Delete Your Inaiya Kanakku Account
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Official self-service deletion portal for <strong className="text-foreground">Inaiya Kanakku</strong>{' '}
                  (<span className="font-mono">com.inaiyakanakku.app</span> &amp;{' '}
                  <span className="font-mono">www.inaiyakanakku.com</span>).
                </p>
              </div>

              {deletedSuccess ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                    <CheckCircle2 className="h-5 w-5" />
                    Account Permanently Deleted
                  </div>
                  <p className="text-sm text-foreground/90">
                    The account {deletedSuccess.email ? `(${deletedSuccess.email}) ` : ''}and all associated
                    personal credentials and sole-owned organization records have been permanently deleted.
                  </p>
                  <Button
                    type="button"
                    onClick={() => onNavigatePage(null)}
                    className="btn-save text-xs font-semibold cursor-pointer"
                  >
                    Return to Home Page
                  </Button>
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                    <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                      <div className="font-bold text-foreground">What Is Deleted Permanently</div>
                      <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                        <li>Your user account, email, password hash, and active sessions.</li>
                        <li>Any sole-owned business workspaces and all customers, products, invoices, quotations, and payments inside them.</li>
                      </ul>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                      <div className="font-bold text-foreground">Retention &amp; Shared Workspaces</div>
                      <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                        <li>In shared companies owned by someone else, only your user membership is removed.</li>
                        <li>Live records are erased immediately; encrypted backup snapshots rotate out within 30 days.</li>
                      </ul>
                    </div>
                  </div>

                  {!localToken || !localUser ? (
                    <div className="rounded-xl border border-border p-5 space-y-4">
                      <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                        <Lock className="h-4 w-4 text-primary" />
                        Sign in to verify ownership and delete your account
                      </div>

                      {authError && (
                        <div className="rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs text-destructive font-medium">
                          {authError}
                        </div>
                      )}

                      <form onSubmit={handleSignInForDeletion} className="space-y-3 max-w-md">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-foreground">Email Address</label>
                          <Input
                            type="email"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="h-10 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-foreground">Password</label>
                          <PasswordInput
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="h-10 text-sm"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            type="submit"
                            disabled={authBusy}
                            className="btn-save text-xs font-semibold px-5 cursor-pointer"
                          >
                            {authBusy ? 'Verifying...' : 'Sign In to Review Deletion'}
                          </Button>
                          {googleEnabled && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                window.location.href = '/api/v1/auth/google/login?redirect_after=%2Fdelete-account';
                              }}
                              className="text-xs font-semibold cursor-pointer"
                            >
                              Continue with Google
                            </Button>
                          )}
                        </div>
                      </form>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-bold text-sm text-foreground">
                            Signed in as {localUser.displayName} ({localUser.email})
                          </div>
                          {previewLoading ? (
                            <p className="text-xs text-muted-foreground">Loading account deletion summary...</p>
                          ) : preview ? (
                            <p className="text-xs text-muted-foreground">
                              Confirming deletion will erase{' '}
                              <strong className="text-foreground">
                                {preview.companiesToDelete?.length ?? 0} sole-owned company(s)
                              </strong>
                              , <strong className="text-foreground">{preview.invoicesCount ?? 0} invoices</strong>,{' '}
                              <strong className="text-foreground">{preview.customersCount ?? 0} customers</strong>, and{' '}
                              <strong className="text-foreground">{preview.productsCount ?? 0} products</strong>.
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {deleteError && (
                        <div className="rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs text-destructive font-medium">
                          {deleteError}
                        </div>
                      )}

                      <div className="space-y-2 max-w-md">
                        <label className="text-xs font-semibold text-foreground">
                          Type <span className="font-mono text-destructive">DELETE</span> to permanently erase your account
                        </label>
                        <Input
                          value={confirmText}
                          onChange={(e) => setConfirmText(e.target.value)}
                          placeholder="DELETE"
                          className="h-10 text-sm font-mono"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={deleteBusy || confirmText.trim() !== 'DELETE'}
                          onClick={handleConfirmDeletion}
                          className="gap-2 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deleteBusy ? 'Deleting Account...' : 'Permanently Delete Account'}
                        </Button>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground pt-2">
                    Need help or cannot access your credentials? Contact{' '}
                    <span className="font-mono text-foreground">support@inaiyakanakku.com</span> from your registered
                    email address and we will complete your deletion request within 48 hours.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
