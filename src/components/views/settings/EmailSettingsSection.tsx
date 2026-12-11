import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Mail,
  Save,
  RefreshCw,
  Send,
  Copy,
  Check,
  Shield,
  RotateCcw,
  ChevronDown,
  Lock,
  PlusCircle,
  QrCode,
  X,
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
  baseLimit?: number | null;
  extraLimit?: number;
  remaining: number | null;
  planId: string;
  planName: string;
}

interface AddonPack {
  additionalPerDay: number;
  monthlyInr: number;
  label: string;
}

interface EmailLimitRequest {
  id: string;
  companyId: string;
  companyName?: string | null;
  requesterEmail: string;
  currentPlanId: string;
  currentDailyLimit: number;
  requestedAdditionalPerDay: number;
  estimatedMonthlyAddonInr: number;
  paymentPreference: 'UPI' | 'INVOICE_LINK' | 'MANUAL_REVIEW';
  paymentReference: string | null;
  businessReason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  adminNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

const DEFAULT_ADDON_PACKS: AddonPack[] = [
  { additionalPerDay: 500, monthlyInr: 99, label: '+500 / day' },
  { additionalPerDay: 1000, monthlyInr: 179, label: '+1,000 / day' },
  { additionalPerDay: 2500, monthlyInr: 399, label: '+2,500 / day' },
  { additionalPerDay: 5000, monthlyInr: 699, label: '+5,000 / day' },
];

function isGmailAddress(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return lower.endsWith('@gmail.com') || lower.endsWith('@googlemail.com');
}

export function EmailSettingsSection({ token, activeCompany, showToast }: EmailSettingsSectionProps) {
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const companyName = activeCompany?.display_name || '';
  const companyContactEmail = activeCompany?.contact_email || '';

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
    baseLimit: 50,
    extraLimit: 0,
    remaining: 50,
    planId: 'starter',
    planName: 'Free',
  });
  const [addonPacks, setAddonPacks] = useState<AddonPack[]>(DEFAULT_ADDON_PACKS);
  const [limitRequests, setLimitRequests] = useState<EmailLimitRequest[]>([]);
  const [isQuotaAdmin, setIsQuotaAdmin] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestedAdditional, setRequestedAdditional] = useState<number>(1000);
  const [requestPaymentPref, setRequestPaymentPref] = useState<'UPI' | 'INVOICE_LINK'>('UPI');
  const [requestPaymentRef, setRequestPaymentRef] = useState('');
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [addonQuote, setAddonQuote] = useState<{
    estimatedMonthlyAddonInr: number;
    upiId: string;
    payeeName: string;
    qrDataUrl: string | null;
  } | null>(null);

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
          : companyContactEmail || resolvedReply || '';

      setInboxEmail(preferredInbox);
      setFromName(d.fromName || companyName || 'Kanakku Pro');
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
      if (d.dailyEmailUsage) setDailyUsage(d.dailyEmailUsage);
      if (Array.isArray(d.addonPacks) && d.addonPacks.length > 0) setAddonPacks(d.addonPacks);
      if (Array.isArray(d.limitRequests)) setLimitRequests(d.limitRequests);
      setIsQuotaAdmin(Boolean(d.isQuotaAdmin));
      setTestRecipient((prev) => prev || preferredInbox || resolvedReply || '');
    },
    [companyContactEmail, companyName]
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
    if (!useSeparateReplyTo) setReplyTo(val);
    if (!smtpUser || smtpUser === inboxEmail) setSmtpUser(val);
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
      showToastRef.current('Enter a valid email address.', true);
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
              fromName: fromName.trim() || companyName || 'Kanakku Pro',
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
      showToastRef.current(data.message || 'Email settings saved.');
    } catch (err: any) {
      showToastRef.current(err.message || 'Failed to save email settings.', true);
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
      showToastRef.current('Switched to built-in mailer.');
    } catch (err: any) {
      showToastRef.current(err.message || 'Failed to reset email settings.', true);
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
        const errMsg = data.error?.message || 'Test failed.';
        setTestStatusMsg({ ok: false, text: errMsg });
        showToastRef.current(errMsg, true);
        return;
      }
      setTestStatusMsg({ ok: true, text: data.message || 'Success!' });
      showToastRef.current(data.message || 'Email test passed!');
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
      showToastRef.current(msg, true);
    } finally {
      setTesting(false);
    }
  };

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      showToastRef.current('Webhook URL copied!');
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      showToastRef.current('Could not copy webhook URL.', true);
    }
  };

  useEffect(() => {
    if (!showRequestForm || !token || !activeCompany?.id) return;
    const additional = Math.max(100, Math.min(100000, Math.round(Number(requestedAdditional) || 500)));
    let cancelled = false;
    fetch(`/api/v1/communications/email-settings/limit-requests/quote?additional=${additional}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Company-Id': activeCompany.id,
      },
    })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.data) {
          setAddonQuote(json.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showRequestForm, requestedAdditional, token, activeCompany?.id]);

  const handleSubmitLimitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const additional = Math.round(Number(requestedAdditional) || 0);
    if (additional < 100 || additional > 100000) {
      showToastRef.current('Enter between 100 and 100,000 extra emails/day.', true);
      return;
    }
    setSubmittingRequest(true);
    try {
      const res = await fetch('/api/v1/communications/email-settings/limit-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
        body: JSON.stringify({
          requestedAdditionalPerDay: additional,
          paymentPreference: requestPaymentPref,
          paymentReference: requestPaymentRef.trim() || null,
          businessReason: requestReason.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to submit request.');
      setLimitRequests((prev) => [data.data, ...prev]);
      setShowRequestForm(false);
      setRequestPaymentRef('');
      setRequestReason('');
      showToastRef.current(data.message || 'Limit request submitted.');
    } catch (err: any) {
      showToastRef.current(err.message || 'Failed to submit request.', true);
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleReviewLimitRequest = async (requestId: string, decision: 'APPROVED' | 'REJECTED') => {
    setReviewingId(requestId);
    try {
      const res = await fetch(`/api/v1/communications/email-settings/limit-requests/${requestId}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(activeCompany?.id ? { 'X-Company-Id': activeCompany.id } : {}),
        },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to review request.');
      showToastRef.current(data.message || `Request ${decision.toLowerCase()}.`);
      await loadSettings();
    } catch (err: any) {
      showToastRef.current(err.message || 'Review failed.', true);
    } finally {
      setReviewingId(null);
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
    <div className="max-w-3xl space-y-5 animate-in fade-in duration-200">
      {/* Card 1: Sender Inbox + Quick Test */}
      <form
        onSubmit={handleSave}
        className="bg-card border border-border rounded-2xl p-5 space-y-4 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground">Sender Inbox</h3>
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              From <span className="font-mono text-foreground">{displayFrom}</span> · Reply-To{' '}
              <span className="font-mono text-foreground">{displayReplyTo}</span>
            </p>
          </div>
          <Badge tone={isConfigured ? 'success' : 'warning'} className="text-[10px] shrink-0">
            {isConfigured ? (mode === 'CUSTOM' ? 'Custom Inbox' : 'Active') : 'Needs Password'}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Email Address (From &amp; Reply-To)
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
            <label className="text-xs font-semibold text-foreground block mb-1">Display Name</label>
            <Input
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder={companyName || 'Your Business'}
              className="text-xs"
            />
          </div>
        </div>

        {/* Minimal Delivery Toggle */}
        <div className="inline-flex p-1 rounded-xl bg-muted/60 border border-border/70 text-xs">
          <button
            type="button"
            onClick={() => setMode('CUSTOM')}
            className={cn(
              'px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer',
              mode === 'CUSTOM'
                ? 'bg-background text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Send From Your Inbox
          </button>
          <button
            type="button"
            onClick={() => setMode('PLATFORM_DEFAULT')}
            className={cn(
              'px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer',
              mode === 'PLATFORM_DEFAULT'
                ? 'bg-background text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Built-in Mailer
          </button>
        </div>

        {mode === 'CUSTOM' && (
          <div className="space-y-3 pt-1">
            {(provider === 'GMAIL_SMTP' || provider === 'CUSTOM_SMTP') ? (
              <div>
                <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    {provider === 'GMAIL_SMTP' ? 'Google App Password' : 'SMTP Password'}
                  </span>
                  {hasSmtpPass && <span className="text-[10px] text-emerald-600 font-semibold">Saved</span>}
                </label>
                <Input
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={hasSmtpPass ? '•••••••••••••••• (leave blank to keep)' : '16-character App Password'}
                  className="text-xs font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1">
                  <span>{provider === 'BREVO' ? 'Brevo API Key' : 'Resend API Key'}</span>
                  {hasApiKey && <span className="text-[10px] text-emerald-600 font-semibold">Saved</span>}
                </label>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={hasApiKey ? '••••••••••••••••' : provider === 'BREVO' ? 'xkeysib-...' : 're_...'}
                  className="text-xs font-mono"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAdvancedServer((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showAdvancedServer && 'rotate-180')} />
              Provider &amp; SMTP options
            </button>

            {showAdvancedServer && (
              <div className="p-3 rounded-xl bg-muted/30 border border-border space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'GMAIL_SMTP', label: 'Gmail' },
                      { id: 'CUSTOM_SMTP', label: 'Custom SMTP' },
                      { id: 'BREVO', label: 'Brevo' },
                      { id: 'RESEND', label: 'Resend' },
                    ] as { id: EmailProvider; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleProviderChange(opt.id)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg border text-[11px] font-semibold',
                        provider === opt.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-background text-muted-foreground'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {(provider === 'GMAIL_SMTP' || provider === 'CUSTOM_SMTP') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="SMTP Host" className="text-xs font-mono h-8" />
                    <Input value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} placeholder="Port (465)" className="text-xs font-mono h-8" />
                    <Input value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="SMTP Username" className="text-xs font-mono h-8" />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-[11px] text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useSeparateReplyTo}
                      onChange={(e) => setUseSeparateReplyTo(e.target.checked)}
                      className="rounded border-border"
                    />
                    Separate Reply-To address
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
        )}

        {/* Compact Save + Test Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/70">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={testing}
              onClick={() => handleVerifyOrSendTest(false)}
              className="text-xs gap-1.5 h-8"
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
                className="text-xs gap-1.5 h-8 text-muted-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
          <Button type="submit" size="sm" disabled={saving} className="btn-save text-xs gap-1.5 h-8">
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>

        {/* Inline Quick Test Row */}
        <div className="pt-3 border-t border-border/70 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="Send test email to..."
              className="text-xs font-mono h-8"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={testing || atQuotaLimit}
              onClick={() => handleVerifyOrSendTest(true)}
              className="text-xs shrink-0 gap-1.5 h-8"
            >
              {testing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              Send Test
            </Button>
          </div>
          {testStatusMsg && (
            <div
              className={cn(
                'px-3 py-2 rounded-lg text-[11px] border',
                testStatusMsg.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              )}
            >
              {testStatusMsg.text}
            </div>
          )}
        </div>

        {/* Collapsed Optional Tracking & Webhook */}
        <details className="pt-2 border-t border-border/70 group">
          <summary className="cursor-pointer list-none flex items-center justify-between text-[11px] font-medium text-muted-foreground hover:text-foreground">
            <span>Tracking &amp; webhook settings</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trackOpens}
                  onChange={(e) => setTrackOpens(e.target.checked)}
                  className="rounded border-border"
                />
                Track opens
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trackClicks}
                  onChange={(e) => setTrackClicks(e.target.checked)}
                  className="rounded border-border"
                />
                Track link clicks
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Input readOnly value={webhookUrl} className="text-[11px] font-mono bg-muted/40 h-8" />
              <Button type="button" size="sm" variant="outline" onClick={copyWebhookUrl} className="shrink-0 gap-1 text-xs h-8">
                {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </Button>
            </div>
            {!platformConfigured && mode === 'PLATFORM_DEFAULT' && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                Built-in mailer needs server <code className="font-mono">BREVO_API_KEY</code> or <code className="font-mono">SMTP_PASS</code>, or switch to Send From Your Inbox.
              </p>
            )}
          </div>
        </details>
      </form>

      {/* Card 2: Compact Daily Email Limit & Paid Top-Up Request */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <span>Daily Email Limit</span>
              <span className="font-mono text-xs font-semibold text-muted-foreground">
                {dailyUsage.used.toLocaleString('en-IN')} /{' '}
                {dailyUsage.limit == null ? '∞' : dailyUsage.limit.toLocaleString('en-IN')} today
              </span>
              {Boolean(dailyUsage.extraLimit) && (
                <Badge tone="success" className="text-[10px]">
                  +{(dailyUsage.extraLimit || 0).toLocaleString('en-IN')} add-on
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {dailyUsage.planName} plan ({(dailyUsage.baseLimit ?? dailyUsage.limit ?? 50).toLocaleString('en-IN')}/day)
              {atQuotaLimit ? ' · Limit reached for today' : ''}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={showRequestForm ? 'outline' : 'primary'}
            onClick={() => setShowRequestForm((v) => !v)}
            className="text-xs gap-1.5 h-8 shrink-0"
          >
            {showRequestForm ? <X className="h-3.5 w-3.5" /> : <PlusCircle className="h-3.5 w-3.5" />}
            {showRequestForm ? 'Cancel' : 'Request Extra Limit'}
          </Button>
        </div>

        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={cn(
              'h-full transition-all duration-300',
              atQuotaLimit ? 'bg-rose-500' : nearQuotaLimit ? 'bg-amber-500' : 'bg-emerald-500'
            )}
            style={{ width: `${Math.max(dailyUsage.used > 0 ? 3 : 0, quotaPct)}%` }}
          />
        </div>

        {showRequestForm && (
          <form
            onSubmit={handleSubmitLimitRequest}
            className="pt-3 border-t border-border/70 space-y-3 animate-in fade-in duration-150"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {addonPacks.map((pack) => (
                <button
                  key={pack.additionalPerDay}
                  type="button"
                  onClick={() => setRequestedAdditional(pack.additionalPerDay)}
                  className={cn(
                    'p-2.5 rounded-xl border text-left transition-all cursor-pointer',
                    requestedAdditional === pack.additionalPerDay
                      ? 'border-primary bg-primary/8'
                      : 'border-border bg-background hover:border-primary/40'
                  )}
                >
                  <div className="text-xs font-bold text-foreground">{pack.label}</div>
                  <div className="text-[11px] font-mono text-muted-foreground">₹{pack.monthlyInr}/mo</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">Custom +/day:</span>
                  <Input
                    type="number"
                    min={100}
                    max={100000}
                    step={100}
                    value={requestedAdditional}
                    onChange={(e) => setRequestedAdditional(Number(e.target.value) || 0)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRequestPaymentPref('UPI')}
                    className={cn(
                      'flex-1 py-1.5 px-2.5 rounded-lg border text-xs',
                      requestPaymentPref === 'UPI' ? 'border-primary bg-primary/8 font-semibold' : 'border-border text-muted-foreground'
                    )}
                  >
                    UPI QR Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestPaymentPref('INVOICE_LINK')}
                    className={cn(
                      'flex-1 py-1.5 px-2.5 rounded-lg border text-xs',
                      requestPaymentPref === 'INVOICE_LINK' ? 'border-primary bg-primary/8 font-semibold' : 'border-border text-muted-foreground'
                    )}
                  >
                    Invoice Link
                  </button>
                </div>
                {requestPaymentPref === 'UPI' && (
                  <Input
                    value={requestPaymentRef}
                    onChange={(e) => setRequestPaymentRef(e.target.value)}
                    placeholder="UTR / transaction reference (optional)"
                    className="h-8 text-xs font-mono"
                  />
                )}
                <Input
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Note / reason (optional)"
                  className="h-8 text-xs"
                />
              </div>

              {requestPaymentPref === 'UPI' && addonQuote && (
                <div className="rounded-xl border border-border bg-muted/20 p-3 flex items-center gap-3">
                  {addonQuote.qrDataUrl ? (
                    <img
                      src={addonQuote.qrDataUrl}
                      alt="UPI QR"
                      className="w-20 h-20 rounded-lg border border-border shrink-0 bg-white p-1"
                    />
                  ) : (
                    <QrCode className="h-10 w-10 text-muted-foreground shrink-0" />
                  )}
                  <div className="min-w-0 text-xs space-y-0.5">
                    <div className="font-bold text-foreground">
                      ₹{addonQuote.estimatedMonthlyAddonInr.toLocaleString('en-IN')}/month
                    </div>
                    <div className="text-[11px] font-mono text-muted-foreground truncate">{addonQuote.upiId}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={submittingRequest} className="btn-save text-xs gap-1.5 h-8">
                <Send className="h-3.5 w-3.5" />
                {submittingRequest ? 'Submitting...' : 'Submit Request'}
              </Button>
            </div>
          </form>
        )}

        {limitRequests.length > 0 && (
          <div className="pt-3 border-t border-border/70 space-y-2">
            {limitRequests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-semibold text-foreground">
                    +{reqItem.requestedAdditionalPerDay.toLocaleString('en-IN')}/day
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    ₹{reqItem.estimatedMonthlyAddonInr}/mo
                  </span>
                  <Badge
                    tone={
                      reqItem.status === 'APPROVED'
                        ? 'success'
                        : reqItem.status === 'REJECTED'
                        ? 'destructive'
                        : 'warning'
                    }
                    className="text-[10px]"
                  >
                    {reqItem.status}
                  </Badge>
                  {reqItem.companyName && isQuotaAdmin && (
                    <span className="text-[11px] text-muted-foreground">{reqItem.companyName}</span>
                  )}
                </div>
                {isQuotaAdmin && reqItem.status === 'PENDING' && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={reviewingId === reqItem.id}
                      onClick={() => handleReviewLimitRequest(reqItem.id, 'REJECTED')}
                      className="h-7 text-[11px]"
                    >
                      Reject
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={reviewingId === reqItem.id}
                      onClick={() => handleReviewLimitRequest(reqItem.id, 'APPROVED')}
                      className="h-7 text-[11px]"
                    >
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
