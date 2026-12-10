import React, { useState, useEffect, useCallback } from 'react';
import {
  Mail,
  CheckCircle2,
  AlertCircle,
  Save,
  RefreshCw,
  Send,
  Copy,
  Check,
  Shield,
  Eye,
  MousePointerClick,
  RotateCcw,
  ChevronDown,
  Lock,
  Gauge,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface EmailSettingsSectionProps {
  token: string;
  activeCompany: any;
  showToast: (msg: string, isError?: boolean) => void;
}

type EmailMode = 'PLATFORM_DEFAULT' | 'CUSTOM';
type EmailProvider = 'GMAIL_SMTP' | 'CUSTOM_SMTP' | 'BREVO' | 'RESEND';

interface DailyEmailUsage {
  used: number;
  limit: number | null;
  remaining: number | null;
  planId: string;
  planName: string;
}

function isGmailAddress(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return lower.endsWith('@gmail.com') || lower.endsWith('@googlemail.com');
}

export function EmailSettingsSection({ token, activeCompany, showToast }: EmailSettingsSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [showAdvancedServer, setShowAdvancedServer] = useState(false);
  const [useSeparateReplyTo, setUseSeparateReplyTo] = useState(false);

  const [mode, setMode] = useState<EmailMode>('CUSTOM');
  const [provider, setProvider] = useState<EmailProvider>('GMAIL_SMTP');
  const [platformConfigured, setPlatformConfigured] = useState(false);
  const [platformSenderEmail, setPlatformSenderEmail] = useState('kanakkupro@gmail.com');

  const [inboxEmail, setInboxEmail] = useState('');
  const [fromName, setFromName] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [effectiveFromEmail, setEffectiveFromEmail] = useState('');

  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasSmtpPass, setHasSmtpPass] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [trackOpens, setTrackOpens] = useState(true);
  const [trackClicks, setTrackClicks] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState('');

  const [testRecipient, setTestRecipient] = useState('');
  const [testStatusMsg, setTestStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dailyUsage, setDailyUsage] = useState<DailyEmailUsage>({
    used: 0,
    limit: 50,
    remaining: 50,
    planId: 'starter',
    planName: 'Free',
  });

  const applyServerState = useCallback(
    (d: any) => {
      const serverMode: EmailMode = (d.mode as EmailMode) || 'PLATFORM_DEFAULT';
      setMode(serverMode);
      setProvider((d.provider as EmailProvider) || 'GMAIL_SMTP');
      setPlatformConfigured(Boolean(d.platformConfigured));
      setPlatformSenderEmail(d.platformSenderEmail || 'kanakkupro@gmail.com');

      const resolvedFrom = d.fromEmail || d.platformSenderEmail || 'kanakkupro@gmail.com';
      const resolvedReply = d.replyTo || '';
      const preferredInbox =
        serverMode === 'CUSTOM'
          ? resolvedFrom
          : resolvedReply && resolvedReply !== d.platformSenderEmail
          ? resolvedReply
          : activeCompany?.contact_email || resolvedReply || '';

      setInboxEmail(preferredInbox);
      setFromName(d.fromName || activeCompany?.display_name || 'Kanakku Pro');
      setReplyTo(resolvedReply || preferredInbox);
      setEffectiveFromEmail(resolvedFrom);
      setUseSeparateReplyTo(
        Boolean(serverMode === 'CUSTOM' && resolvedReply && resolvedFrom && resolvedReply !== resolvedFrom)
      );

      setSmtpHost(d.smtpHost || 'smtp.gmail.com');
      setSmtpPort(String(d.smtpPort || 465));
      setSmtpSecure(Boolean(d.smtpSecure));
      setSmtpUser(d.smtpUser || preferredInbox || '');
      setHasSmtpPass(Boolean(d.hasSmtpPass));
      setHasApiKey(Boolean(d.hasApiKey));
      setIsConfigured(Boolean(d.isConfigured));
      setTrackOpens(d.trackOpens !== false);
      setTrackClicks(d.trackClicks !== false);
      if (d.webhookUrl) setWebhookUrl(d.webhookUrl);
      if (d.dailyEmailUsage) {
        setDailyUsage(d.dailyEmailUsage);
      }
      setTestRecipient((prev) => prev || preferredInbox || resolvedReply || '');
    },
    [activeCompany?.contact_email, activeCompany?.display_name]
  );

  const loadSettings = useCallback(async () => {
    if (!token || !activeCompany?.id) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/communications/email-settings', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Company-Id': activeCompany.id,
        },
      });
      const json = await res.json();
      if (res.ok && json.data) {
        applyServerState(json.data);
        if (!json.data.webhookUrl) {
          setWebhookUrl(`${window.location.origin}/api/v1/communications/callback`);
        }
      }
    } catch (err) {
      console.error('Failed to load email settings:', err);
    } finally {
      setLoading(false);
    }
  }, [token, activeCompany?.id, applyServerState]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleInboxEmailChange = (val: string) => {
    setInboxEmail(val);
    if (!useSeparateReplyTo) {
      setReplyTo(val);
    }
    if (!smtpUser || smtpUser === inboxEmail) {
      setSmtpUser(val);
    }
    if (isGmailAddress(val) && mode === 'CUSTOM') {
      setProvider('GMAIL_SMTP');
      setSmtpHost('smtp.gmail.com');
      setSmtpPort('465');
      setSmtpSecure(true);
    }
  };

  const handleProviderChange = (next: EmailProvider) => {
    setProvider(next);
    if (next === 'GMAIL_SMTP') {
      setSmtpHost('smtp.gmail.com');
      setSmtpPort('465');
      setSmtpSecure(true);
    } else if (next === 'BREVO') {
      setSmtpHost('smtp-relay.brevo.com');
      setSmtpPort('587');
      setSmtpSecure(false);
    } else if (next === 'CUSTOM_SMTP') {
      if (smtpHost === 'smtp.gmail.com') setSmtpHost('');
      setSmtpPort('587');
      setSmtpSecure(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanInbox = inboxEmail.trim();
    if (!cleanInbox || !cleanInbox.includes('@')) {
      showToast('Enter a valid email address for your inbox.', true);
      return;
    }

    setSaving(true);
    setTestStatusMsg(null);
    try {
      const effectiveReply = (useSeparateReplyTo ? replyTo.trim() : cleanInbox) || cleanInbox;
      const payload =
        mode === 'PLATFORM_DEFAULT'
          ? {
              mode: 'PLATFORM_DEFAULT',
              fromName: fromName.trim(),
              replyTo: effectiveReply,
              trackOpens,
              trackClicks,
            }
          : {
              mode: 'CUSTOM',
              provider,
              fromName: fromName.trim() || activeCompany?.display_name || 'Kanakku Pro',
              fromEmail: cleanInbox,
              replyTo: effectiveReply,
              smtpHost: smtpHost.trim(),
              smtpPort: Number(smtpPort) || (provider === 'GMAIL_SMTP' ? 465 : 587),
              smtpSecure,
              smtpUser: smtpUser.trim() || cleanInbox,
              ...(smtpPass.trim() ? { smtpPass: smtpPass.trim() } : {}),
              ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
              trackOpens,
              trackClicks,
            };

      const res = await fetch('/api/v1/communications/email-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to save email settings.');

      setSmtpPass('');
      setApiKey('');
      applyServerState(data.data);
      showToast(data.message || 'Email inbox settings saved!');
    } catch (err: any) {
      showToast(err.message || 'Failed to save email settings.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleResetToPlatformDefault = async () => {
    setSaving(true);
    setTestStatusMsg(null);
    try {
      const res = await fetch('/api/v1/communications/email-settings', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to reset email settings.');
      setSmtpPass('');
      setApiKey('');
      applyServerState(data.data);
      showToast('Switched to platform default email delivery.');
    } catch (err: any) {
      showToast(err.message || 'Failed to reset email settings.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyOrSendTest = async (sendLiveEmail: boolean) => {
    setTesting(true);
    setTestStatusMsg(null);
    try {
      const targetEmail = testRecipient.trim() || inboxEmail.trim() || replyTo.trim();
      const res = await fetch('/api/v1/communications/email-settings/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
        body: JSON.stringify(sendLiveEmail ? { recipientEmail: targetEmail } : {}),
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data.error?.message || 'Connection test failed.';
        setTestStatusMsg({ ok: false, text: errMsg });
        showToast(errMsg, true);
        return;
      }
      setTestStatusMsg({ ok: true, text: data.message || 'Success!' });
      showToast(data.message || 'Email test passed!');
      if (sendLiveEmail) {
        setDailyUsage((prev) => ({
          ...prev,
          used: prev.used + 1,
          remaining: prev.limit == null ? null : Math.max(0, prev.limit - (prev.used + 1)),
        }));
      }
    } catch (err: any) {
      const msg = err.message || 'Test request failed.';
      setTestStatusMsg({ ok: false, text: msg });
      showToast(msg, true);
    } finally {
      setTesting(false);
    }
  };

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      showToast('Webhook URL copied!');
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      showToast('Could not copy webhook URL.', true);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center text-muted-foreground text-xs gap-2">
        <RefreshCw className="h-4 w-4 animate-spin text-primary" />
        Loading email settings...
      </div>
    );
  }

  const quotaPct = dailyUsage.limit ? Math.min(100, Math.round((dailyUsage.used / dailyUsage.limit) * 100)) : 0;
  const atQuotaLimit = dailyUsage.limit !== null && dailyUsage.used >= dailyUsage.limit;
  const nearQuotaLimit = dailyUsage.limit !== null && !atQuotaLimit && quotaPct >= 80;
  const displayFrom = mode === 'CUSTOM' ? inboxEmail || effectiveFromEmail : effectiveFromEmail || platformSenderEmail;
  const displayReplyTo = (useSeparateReplyTo ? replyTo : inboxEmail) || replyTo || displayFrom;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Compact Header Strip: Current Sender Preview + Plan Daily Email Quota */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          className={cn(
            'lg:col-span-7 p-4 rounded-2xl border flex items-center justify-between gap-3',
            isConfigured
              ? 'bg-emerald-500/8 border-emerald-500/25'
              : 'bg-amber-500/8 border-amber-500/25'
          )}
        >
          <div className="flex items-start gap-3 min-w-0">
            {isConfigured ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 space-y-0.5 text-xs">
              <div className="font-bold text-foreground truncate">
                From: {fromName || activeCompany?.display_name || 'Kanakku Pro'} &lt;{displayFrom}&gt;
              </div>
              <div className="text-muted-foreground truncate">
                Reply-To: <span className="font-mono text-foreground">{displayReplyTo}</span>
              </div>
            </div>
          </div>
          <Badge tone={isConfigured ? 'success' : 'warning'} className="shrink-0 text-2xs">
            {isConfigured ? (mode === 'CUSTOM' ? 'Own Inbox Active' : 'Relay Active') : 'Needs Password / Key'}
          </Badge>
        </div>

        {/* Daily Plan Quota Meter */}
        <div className="lg:col-span-5 p-4 rounded-2xl border border-border bg-card space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <Gauge className="h-4 w-4 text-primary" />
              Daily Sending Limit ({dailyUsage.planName})
            </span>
            <span
              className={cn(
                'font-mono font-bold',
                atQuotaLimit
                  ? 'text-rose-600 dark:text-rose-400'
                  : nearQuotaLimit
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-foreground'
              )}
            >
              {dailyUsage.used} / {dailyUsage.limit == null ? '∞' : dailyUsage.limit.toLocaleString('en-IN')} today
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                'h-full transition-all duration-300',
                atQuotaLimit ? 'bg-rose-500' : nearQuotaLimit ? 'bg-amber-500' : 'bg-emerald-500'
              )}
              style={{ width: `${Math.max(dailyUsage.used > 0 ? 4 : 0, quotaPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {atQuotaLimit
              ? 'Daily limit reached. Upgrade in Profile → Subscription for up to 2,000 emails/day.'
              : 'Plan allowances: Free 50/day · Growth 1,000/day · Enterprise 2,000/day.'}
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Simple Inbox Setup Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 space-y-4 shadow-xs"
        >
          <div>
            <h3 className="text-sm font-bold text-foreground">Sender Inbox Configuration</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enter your business email address to use it as your <strong>From</strong> and <strong>Reply-To</strong> address.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">
                Your Email Address (From &amp; Reply-To)
              </label>
              <Input
                type="email"
                required
                value={inboxEmail}
                onChange={(e) => handleInboxEmailChange(e.target.value)}
                placeholder="billing@yourbusiness.com"
                className="text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Sender Display Name</label>
              <Input
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder={activeCompany?.display_name || 'Your Business Name'}
                className="text-xs"
              />
            </div>
          </div>

          {/* Delivery Mode Switch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('CUSTOM')}
              className={cn(
                'p-3 rounded-xl border text-left transition-all',
                mode === 'CUSTOM'
                  ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
                  : 'border-border hover:border-primary/40 bg-background'
              )}
            >
              <div className="text-xs font-bold text-foreground">Send Directly From This Inbox</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Customers see your email in <strong>From</strong> &amp; <strong>Reply-To</strong>.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('PLATFORM_DEFAULT')}
              className={cn(
                'p-3 rounded-xl border text-left transition-all',
                mode === 'PLATFORM_DEFAULT'
                  ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
                  : 'border-border hover:border-primary/40 bg-background'
              )}
            >
              <div className="text-xs font-bold text-foreground">Send via Built-in Mailer</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                No password needed. Replies go straight to your inbox.
              </p>
            </button>
          </div>

          {/* Direct Inbox Credentials (Clean 1-field UX by default) */}
          {mode === 'CUSTOM' && (
            <div className="p-4 rounded-xl bg-muted/30 border border-border space-y-3">
              {(provider === 'GMAIL_SMTP' || provider === 'CUSTOM_SMTP') && (
                <div>
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                      {provider === 'GMAIL_SMTP' ? 'Google App Password' : 'Email / SMTP Password'}
                    </span>
                    {hasSmtpPass && <span className="text-[10px] text-emerald-600 font-semibold">Saved</span>}
                  </label>
                  <Input
                    type="password"
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    placeholder={hasSmtpPass ? '•••••••••••••••• (leave blank to keep)' : 'xxxx xxxx xxxx xxxx'}
                    className="text-xs font-mono"
                  />
                  {provider === 'GMAIL_SMTP' && (
                    <p className="text-[11px] text-muted-foreground mt-1">
                      For Gmail, create a 16-character App Password in Google Account → Security → App passwords.
                    </p>
                  )}
                </div>
              )}

              {(provider === 'BREVO' || provider === 'RESEND') && (
                <div>
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1">
                    <span>{provider === 'BREVO' ? 'Brevo API v3 Key' : 'Resend API Key'}</span>
                    {hasApiKey && <span className="text-[10px] text-emerald-600 font-semibold">Saved</span>}
                  </label>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={hasApiKey ? '•••••••••••••••• (leave blank to keep)' : provider === 'BREVO' ? 'xkeysib-...' : 're_...'}
                    className="text-xs font-mono"
                  />
                </div>
              )}

              {/* Collapsible Provider / SMTP / Separate Reply-To Details */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdvancedServer((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showAdvancedServer && 'rotate-180')} />
                  {showAdvancedServer ? 'Hide server & provider options' : 'Provider, SMTP server & separate Reply-To options'}
                </button>

                {showAdvancedServer && (
                  <div className="mt-3 pt-3 border-t border-border/70 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'GMAIL_SMTP', label: 'Gmail' },
                          { id: 'CUSTOM_SMTP', label: 'Custom SMTP' },
                          { id: 'BREVO', label: 'Brevo API' },
                          { id: 'RESEND', label: 'Resend API' },
                        ] as { id: EmailProvider; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleProviderChange(opt.id)}
                          className={cn(
                            'px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all',
                            provider === opt.id
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {(provider === 'GMAIL_SMTP' || provider === 'CUSTOM_SMTP') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground block mb-1">SMTP Host</label>
                          <Input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.gmail.com" className="text-xs font-mono h-8" />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground block mb-1">Port</label>
                          <Input value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} placeholder="465" className="text-xs font-mono h-8" />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground block mb-1">SMTP Username</label>
                          <Input value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder={inboxEmail} className="text-xs font-mono h-8" />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="flex items-center gap-2 text-[11px] text-foreground cursor-pointer mb-1.5">
                        <input
                          type="checkbox"
                          checked={useSeparateReplyTo}
                          onChange={(e) => setUseSeparateReplyTo(e.target.checked)}
                          className="rounded border-border"
                        />
                        Use a different Reply-To email address
                      </label>
                      {useSeparateReplyTo && (
                        <Input
                          type="email"
                          value={replyTo}
                          onChange={(e) => setReplyTo(e.target.value)}
                          placeholder="replies@yourbusiness.com"
                          className="text-xs font-mono h-8"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Compact Tracking Row */}
          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-foreground">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={trackOpens}
                onChange={(e) => setTrackOpens(e.target.checked)}
                className="rounded border-border"
              />
              <Eye className="h-3.5 w-3.5 text-primary" />
              Track Opens
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={trackClicks}
                onChange={(e) => setTrackClicks(e.target.checked)}
                className="rounded border-border"
              />
              <MousePointerClick className="h-3.5 w-3.5 text-primary" />
              Track Link Clicks
            </label>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testing}
                onClick={() => handleVerifyOrSendTest(false)}
                className="text-xs gap-1.5"
              >
                <Shield className="h-3.5 w-3.5" />
                Verify
              </Button>
              {mode === 'CUSTOM' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={handleResetToPlatformDefault}
                  className="text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to Default
                </Button>
              )}
            </div>
            <Button type="submit" size="sm" disabled={saving} className="btn-save text-xs gap-1.5">
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>

        {/* Right: Quick Test + Optional Webhook Disclosure */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-card border border-border rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <Send className="h-4 w-4 text-primary" />
              Send Test Email
            </div>
            <p className="text-[11px] text-muted-foreground">
              Verify your From &amp; Reply-To headers in a real inbox. Counts as 1 toward today&apos;s plan allowance.
            </p>
            <div className="flex items-center gap-2">
              <Input
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="you@example.com"
                className="text-xs font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={testing || atQuotaLimit}
                onClick={() => handleVerifyOrSendTest(true)}
                className="text-xs shrink-0 gap-1.5"
              >
                {testing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                Send Test
              </Button>
            </div>
            {testStatusMsg && (
              <div
                className={cn(
                  'p-2.5 rounded-lg text-[11px] border',
                  testStatusMsg.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                )}
              >
                {testStatusMsg.text}
              </div>
            )}
          </div>

          <details className="bg-card border border-border rounded-2xl p-4 shadow-xs group">
            <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground">
              <span>Advanced: Delivery &amp; Bounce Webhook</span>
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 pt-3 border-t border-border/70 space-y-2.5">
              <p className="text-[11px] text-muted-foreground">
                Paste this callback URL in Brevo or Resend to sync bounce &amp; delivery statuses automatically:
              </p>
              <div className="flex items-center gap-2">
                <Input readOnly value={webhookUrl} className="text-[11px] font-mono bg-muted/40 h-8" />
                <Button type="button" size="sm" variant="outline" onClick={copyWebhookUrl} className="shrink-0 gap-1 text-xs h-8">
                  {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy
                </Button>
              </div>
              {!platformConfigured && mode === 'PLATFORM_DEFAULT' && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5">
                  Built-in relay requires <code className="font-mono">BREVO_API_KEY</code> or <code className="font-mono">SMTP_PASS</code> in server environment variables, or switch to <strong>Send Directly From This Inbox</strong>.
                </div>
              )}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
