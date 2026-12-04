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
  Sparkles,
  Settings2,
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
type EmailProvider = 'GMAIL_SMTP' | 'BREVO' | 'RESEND' | 'CUSTOM_SMTP';

export function EmailSettingsSection({ token, activeCompany, showToast }: EmailSettingsSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [mode, setMode] = useState<EmailMode>('PLATFORM_DEFAULT');
  const [provider, setProvider] = useState<EmailProvider>('GMAIL_SMTP');
  const [platformConfigured, setPlatformConfigured] = useState(false);
  const [platformSenderEmail, setPlatformSenderEmail] = useState('kanakkupro@gmail.com');
  const [fromName, setFromName] = useState('Kanakku Pro');
  const [fromEmail, setFromEmail] = useState('kanakkupro@gmail.com');
  const [replyTo, setReplyTo] = useState('');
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
  const [testRecipient, setTestRecipient] = useState('kanakkupro@gmail.com');
  const [testStatusMsg, setTestStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const applyServerState = (d: any) => {
    setMode((d.mode as EmailMode) || 'PLATFORM_DEFAULT');
    setProvider((d.provider as EmailProvider) || 'GMAIL_SMTP');
    setPlatformConfigured(Boolean(d.platformConfigured));
    setPlatformSenderEmail(d.platformSenderEmail || 'kanakkupro@gmail.com');
    setFromName(d.fromName || 'Kanakku Pro');
    setFromEmail(d.fromEmail || d.platformSenderEmail || 'kanakkupro@gmail.com');
    setReplyTo(d.replyTo || '');
    setSmtpHost(d.smtpHost || 'smtp.gmail.com');
    setSmtpPort(String(d.smtpPort || 465));
    setSmtpSecure(Boolean(d.smtpSecure));
    setSmtpUser(d.smtpUser || '');
    setHasSmtpPass(Boolean(d.hasSmtpPass));
    setHasApiKey(Boolean(d.hasApiKey));
    setIsConfigured(Boolean(d.isConfigured));
    setTrackOpens(d.trackOpens !== false);
    setTrackClicks(d.trackClicks !== false);
    if (d.webhookUrl) setWebhookUrl(d.webhookUrl);
  };

  const loadSettings = useCallback(async () => {
    if (!token || !activeCompany?.id) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/communications/email-settings', {
        headers: { Authorization: `Bearer ${token}` },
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
  }, [token, activeCompany?.id]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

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
    } else if (next === 'RESEND') {
      if (!fromEmail || fromEmail === 'kanakkupro@gmail.com') {
        setFromEmail('noreply@mail.inaiyakanakku.com');
      }
      if (!fromName || fromName === 'Kanakku Pro') {
        setFromName('Inaiya Kanakku');
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestStatusMsg(null);
    try {
      const payload =
        mode === 'PLATFORM_DEFAULT'
          ? {
              mode: 'PLATFORM_DEFAULT',
              replyTo: replyTo.trim(),
              trackOpens,
              trackClicks,
            }
          : {
              mode: 'CUSTOM',
              provider,
              fromName: fromName.trim(),
              fromEmail: fromEmail.trim(),
              replyTo: replyTo.trim() || fromEmail.trim(),
              smtpHost: smtpHost.trim(),
              smtpPort: Number(smtpPort) || 465,
              smtpSecure,
              smtpUser: smtpUser.trim(),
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
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to save email settings.');

      setSmtpPass('');
      setApiKey('');
      applyServerState(data.data);
      showToast(data.message || 'Email delivery settings saved!');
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
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to reset email settings.');
      setSmtpPass('');
      setApiKey('');
      applyServerState(data.data);
      showToast('Switched back to Kanakku Pro default email delivery.');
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
      const res = await fetch('/api/v1/communications/email-settings/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          sendLiveEmail ? { recipientEmail: testRecipient.trim() || fromEmail.trim() } : {}
        ),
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
        Loading email delivery configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Status Banner */}
      <div
        className={cn(
          'p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3',
          isConfigured
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
        )}
      >
        <div className="flex items-start gap-3">
          {isConfigured ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5 text-xs">
            <div className="font-bold">
              {isConfigured
                ? mode === 'PLATFORM_DEFAULT'
                  ? `Platform Default Email Active (${platformSenderEmail})`
                  : `Custom Organization Email Active (${fromEmail})`
                : mode === 'PLATFORM_DEFAULT'
                ? `Platform Default Mailer (${platformSenderEmail}) Awaiting Server Credential`
                : 'Custom Organization Email Missing Credentials'}
            </div>
            <p className="opacity-90">
              {isConfigured
                ? `All emails send automatically from "${fromName}" <${fromEmail}> with Reply-To ${replyTo || fromEmail}. Zero user setup required.`
                : mode === 'PLATFORM_DEFAULT'
                ? 'End users never need to configure SMTP. The server operator only sets SMTP_PASS (or BREVO_API_KEY) once in .env / Vercel Environment Variables for kanakkupro@gmail.com.'
                : 'Enter your organization SMTP or API credentials below, or switch back to Platform Default.'}
            </p>
          </div>
        </div>
        <Badge tone="outline" className="shrink-0 font-mono text-2xs">
          {isConfigured ? (mode === 'PLATFORM_DEFAULT' ? 'DEFAULT ACTIVE' : 'CUSTOM ACTIVE') : 'NEEDS SERVER KEY'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Mode Selection & Settings Form */}
        <form onSubmit={handleSave} className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
              Email Delivery Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('PLATFORM_DEFAULT')}
                className={cn(
                  'p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-1',
                  mode === 'PLATFORM_DEFAULT'
                    ? 'bg-primary/10 border-primary text-primary shadow-2xs'
                    : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/50'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    Platform Default (Built-In)
                  </span>
                  <Badge tone="outline" className="text-[10px]">
                    Default
                  </Badge>
                </div>
                <div className="text-[11px] opacity-85">
                  Send automatically via <code>{platformSenderEmail}</code>. Zero setup required for users.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('CUSTOM')}
                className={cn(
                  'p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-1',
                  mode === 'CUSTOM'
                    ? 'bg-primary/10 border-primary text-primary shadow-2xs'
                    : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/50'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Settings2 className="h-3.5 w-3.5" />
                    Custom Organization Mailer
                  </span>
                  <Badge tone="outline" className="text-[10px]">
                    Optional
                  </Badge>
                </div>
                <div className="text-[11px] opacity-85">
                  Override with your own SMTP, Gmail, Brevo, or Resend sender domain.
                </div>
              </button>
            </div>
          </div>

          {/* Reply-To works in both Platform Default and Custom mode */}
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Reply-To Email Address (Customer Replies Route Here)
            </label>
            <Input
              type="email"
              value={replyTo}
              onChange={(e) => setReplyTo(e.target.value)}
              placeholder={activeCompany?.contact_email || platformSenderEmail}
              className="text-xs font-mono"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Emails appear as <strong>{fromName}</strong> and replies go straight to this address.
            </p>
          </div>

          {mode === 'CUSTOM' && (
            <div className="space-y-4 pt-2 border-t border-border">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
                  Custom Transport Provider
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'GMAIL_SMTP', label: 'Gmail SMTP', sub: 'App Password' },
                      { id: 'BREVO', label: 'Brevo', sub: 'API + Bounces' },
                      { id: 'RESEND', label: 'Resend', sub: 'API + Bounces' },
                      { id: 'CUSTOM_SMTP', label: 'Custom SMTP', sub: 'Any Host' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleProviderChange(item.id)}
                      className={cn(
                        'p-2.5 rounded-xl border text-left transition-all cursor-pointer',
                        provider === item.id
                          ? 'bg-primary/10 border-primary text-primary shadow-2xs'
                          : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/50'
                      )}
                    >
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className="text-[10px] opacity-80">{item.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Sender Display Name</label>
                  <Input
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    placeholder={activeCompany?.display_name || 'Your Company'}
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Sender Email (From)</label>
                  <Input
                    type="email"
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    placeholder="billing@yourdomain.com"
                    className="text-xs font-mono"
                    required
                  />
                </div>
              </div>

              {(provider === 'GMAIL_SMTP' || provider === 'CUSTOM_SMTP') && (
                <div className="space-y-4 p-4 rounded-xl bg-muted/30 border border-border">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-semibold text-foreground block mb-1">SMTP Host</label>
                      <Input
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.gmail.com"
                        className="text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground block mb-1">Port</label>
                      <Input
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(e.target.value)}
                        placeholder="465"
                        className="text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-foreground block mb-1">SMTP Username / Email</label>
                      <Input
                        value={smtpUser}
                        onChange={(e) => setSmtpUser(e.target.value)}
                        placeholder="billing@yourdomain.com"
                        className="text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1">
                        <span>{provider === 'GMAIL_SMTP' ? 'Google App Password' : 'SMTP Password'}</span>
                        {hasSmtpPass && <span className="text-[10px] text-emerald-600 font-semibold">Saved</span>}
                      </label>
                      <Input
                        type="password"
                        value={smtpPass}
                        onChange={(e) => setSmtpPass(e.target.value)}
                        placeholder={hasSmtpPass ? '•••••••••••••••• (leave blank to keep)' : 'xxxx xxxx xxxx xxxx'}
                        className="text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(provider === 'BREVO' || provider === 'RESEND') && (
                <div className="space-y-3 p-4 rounded-xl bg-muted/30 border border-border">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{provider === 'BREVO' ? 'Brevo API v3 Key' : 'Resend API Key'}</span>
                    {hasApiKey && <span className="text-[10px] text-emerald-600 font-semibold">Saved</span>}
                  </label>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      hasApiKey
                        ? '•••••••••••••••• (leave blank to keep)'
                        : provider === 'BREVO'
                        ? 'xkeysib-...'
                        : 're_...'
                    }
                    className="text-xs font-mono"
                  />
                  {provider === 'RESEND' && (
                    <p className="text-[11px] text-muted-foreground">
                      Use a verified domain sender such as <span className="font-mono text-foreground">noreply@mail.inaiyakanakku.com</span>.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Engagement Tracking Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/20 cursor-pointer">
              <input
                type="checkbox"
                checked={trackOpens}
                onChange={(e) => setTrackOpens(e.target.checked)}
                className="rounded border-border"
              />
              <Eye className="h-4 w-4 text-primary shrink-0" />
              <div>
                <div className="text-xs font-semibold text-foreground">Track Email Opens</div>
                <div className="text-[10px] text-muted-foreground">Built-in 1×1 open pixel</div>
              </div>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/20 cursor-pointer">
              <input
                type="checkbox"
                checked={trackClicks}
                onChange={(e) => setTrackClicks(e.target.checked)}
                className="rounded border-border"
              />
              <MousePointerClick className="h-4 w-4 text-primary shrink-0" />
              <div>
                <div className="text-xs font-semibold text-foreground">Track Link Clicks</div>
                <div className="text-[10px] text-muted-foreground">Built-in click counter &amp; URL log</div>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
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
                Verify Connection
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
                  Use Default
                </Button>
              )}
            </div>
            <Button type="submit" size="sm" disabled={saving} className="btn-save text-xs gap-1.5">
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </Button>
          </div>
        </form>

        {/* Right: Live Test + Webhook URL + Platform Operator Env Setup */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-card border border-border rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <Send className="h-4 w-4 text-primary" />
              Send Live Test Email
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="recipient@example.com"
                className="text-xs font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={testing}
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

          <div className="bg-card border border-border rounded-2xl p-5 space-y-2.5 shadow-xs">
            <div className="text-xs font-bold text-foreground">
              Delivery &amp; Hard/Soft Bounce Webhook URL
            </div>
            <p className="text-[11px] text-muted-foreground">
              Configured once at the platform relay (Brevo / Resend) to automatically update <strong>Delivered, Opened, Clicked, Soft Bounce, and Hard Bounce</strong> stats across all organizations:
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={webhookUrl} className="text-[11px] font-mono bg-muted/40" />
              <Button type="button" size="sm" variant="outline" onClick={copyWebhookUrl} className="shrink-0 gap-1 text-xs">
                {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </Button>
            </div>
          </div>

          {!platformConfigured && (
            <div className="bg-card border border-amber-500/30 rounded-2xl p-5 space-y-2 shadow-xs text-[11px] text-muted-foreground">
              <div className="font-bold text-xs text-foreground">
                One-Time Server Activation ({platformSenderEmail})
              </div>
              <p>
                Set these variables once in your backend <code>.env</code> and Vercel Project Settings so every user can send emails by default with zero setup:
              </p>
              <pre className="p-2.5 rounded-lg bg-muted/50 border border-border font-mono text-[10px] overflow-x-auto text-foreground">
{`MAIL_FROM="${platformSenderEmail}"
EMAIL_PROVIDER="BREVO"   # or GMAIL_SMTP
BREVO_API_KEY="xkeysib-..."  # or SMTP_PASS="..."`}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
