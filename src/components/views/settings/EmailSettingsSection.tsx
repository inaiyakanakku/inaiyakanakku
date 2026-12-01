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
  ExternalLink,
  KeyRound,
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

type EmailProvider = 'GMAIL_SMTP' | 'BREVO' | 'RESEND' | 'CUSTOM_SMTP';

export function EmailSettingsSection({ token, activeCompany, showToast }: EmailSettingsSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [provider, setProvider] = useState<EmailProvider>('GMAIL_SMTP');
  const [fromName, setFromName] = useState('Kanakku Pro');
  const [fromEmail, setFromEmail] = useState('kanakkupro@gmail.com');
  const [replyTo, setReplyTo] = useState('kanakkupro@gmail.com');
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState('kanakkupro@gmail.com');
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

  const loadSettings = useCallback(async () => {
    if (!token || !activeCompany?.id) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/communications/email-settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && json.data) {
        const d = json.data;
        setProvider((d.provider as EmailProvider) || 'GMAIL_SMTP');
        setFromName(d.fromName || 'Kanakku Pro');
        setFromEmail(d.fromEmail || 'kanakkupro@gmail.com');
        setReplyTo(d.replyTo || d.fromEmail || 'kanakkupro@gmail.com');
        setSmtpHost(d.smtpHost || 'smtp.gmail.com');
        setSmtpPort(String(d.smtpPort || 465));
        setSmtpSecure(Boolean(d.smtpSecure));
        setSmtpUser(d.smtpUser || d.fromEmail || 'kanakkupro@gmail.com');
        setHasSmtpPass(Boolean(d.hasSmtpPass));
        setHasApiKey(Boolean(d.hasApiKey));
        setIsConfigured(Boolean(d.isConfigured));
        setTrackOpens(d.trackOpens !== false);
        setTrackClicks(d.trackClicks !== false);
        setWebhookUrl(d.webhookUrl || `${window.location.origin}/api/v1/communications/callback`);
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
      if (!smtpUser) setSmtpUser(fromEmail || 'kanakkupro@gmail.com');
    } else if (next === 'BREVO') {
      setSmtpHost('smtp-relay.brevo.com');
      setSmtpPort('587');
      setSmtpSecure(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestStatusMsg(null);
    try {
      const res = await fetch('/api/v1/communications/email-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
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
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to save email settings.');

      setSmtpPass('');
      setApiKey('');
      setIsConfigured(Boolean(data.data?.isConfigured));
      setHasSmtpPass(Boolean(data.data?.hasSmtpPass));
      setHasApiKey(Boolean(data.data?.hasApiKey));
      showToast('Email delivery settings saved!');
    } catch (err: any) {
      showToast(err.message || 'Failed to save email settings.', true);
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
                ? `Outbound Email Active (${provider.replace('_', ' ')})`
                : 'Email Credentials Required to Send Real Emails'}
            </div>
            <p className="opacity-90">
              {isConfigured
                ? `Emails are sent from ${fromName} <${fromEmail}> with Open & Click tracking ${trackOpens || trackClicks ? 'enabled' : 'disabled'}.`
                : 'Choose Gmail SMTP (free App Password) or Brevo Free (API key + full bounce webhooks) below and paste your credential for kanakkupro@gmail.com.'}
            </p>
          </div>
        </div>
        <Badge tone="outline" className="shrink-0 font-mono text-2xs">
          {isConfigured ? 'READY' : 'NOT CONFIGURED'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Configuration Form */}
        <form onSubmit={handleSave} className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
              Free Email Transport Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'GMAIL_SMTP', label: 'Gmail SMTP', sub: 'Free App Pass' },
                  { id: 'BREVO', label: 'Brevo Free', sub: 'API + Bounces' },
                  { id: 'RESEND', label: 'Resend Free', sub: 'API + Bounces' },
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
                placeholder="Kanakku Pro"
                className="text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">Sender Email (From)</label>
              <Input
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="kanakkupro@gmail.com"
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
                    placeholder="kanakkupro@gmail.com"
                    className="text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1">
                    <span>{provider === 'GMAIL_SMTP' ? 'Google App Password (16 chars)' : 'SMTP Password'}</span>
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
                <div className="text-[10px] text-muted-foreground">Self-hosted 1×1 open pixel</div>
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
                <div className="text-[10px] text-muted-foreground">Redirect click counter &amp; URL log</div>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={testing}
              onClick={() => handleVerifyOrSendTest(false)}
              className="text-xs gap-1.5"
            >
              <Shield className="h-3.5 w-3.5" />
              Verify Credentials
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="btn-save text-xs gap-1.5">
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Email Settings'}
            </Button>
          </div>
        </form>

        {/* Right: Free Setup Guide + Live Test + Webhook URL */}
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
                placeholder="kanakkupro@gmail.com"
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

          {/* Webhook Callback Card for Soft/Hard Bounce & Delivery Stats */}
          <div className="bg-card border border-border rounded-2xl p-5 space-y-2.5 shadow-xs">
            <div className="text-xs font-bold text-foreground">
              Delivery &amp; Hard/Soft Bounce Webhook URL
            </div>
            <p className="text-[11px] text-muted-foreground">
              Paste this into Brevo (Transactional → Settings → Webhooks) or Resend to track <strong>Delivered, Opened, Clicked, Soft Bounce, Hard Bounce</strong> events automatically:
            </p>
            <div className="flex items-center gap-2">
              <Input readOnly value={webhookUrl} className="text-[11px] font-mono bg-muted/40" />
              <Button type="button" size="sm" variant="outline" onClick={copyWebhookUrl} className="shrink-0 gap-1 text-xs">
                {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </Button>
            </div>
          </div>

          {/* Free Account Setup Steps for kanakkupro@gmail.com */}
          <div className="bg-card border border-border rounded-2xl p-5 space-y-3 shadow-xs text-xs">
            <div className="flex items-center gap-2 font-bold text-foreground">
              <KeyRound className="h-4 w-4 text-primary" />
              Free Setup for kanakkupro@gmail.com
            </div>
            <div className="space-y-2 text-[11px] text-muted-foreground leading-relaxed">
              <div>
                <span className="font-semibold text-foreground">Option A — Free Gmail SMTP (~500/day, instant):</span>
                <ol className="list-decimal list-inside mt-1 space-y-0.5">
                  <li>
                    Sign in to <code>kanakkupro@gmail.com</code> → Google Account → <strong>Security</strong> → enable <strong>2-Step Verification</strong>.
                  </li>
                  <li>
                    Open{' '}
                    <a
                      href="https://myaccount.google.com/apppasswords"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline inline-flex items-center gap-0.5"
                    >
                      App Passwords <ExternalLink className="h-2.5 w-2.5" />
                    </a>{' '}
                    and create one named <em>KanakkuPro</em>.
                  </li>
                  <li>Paste the 16-character password above and click <strong>Save &amp; Send Test</strong>.</li>
                </ol>
              </div>
              <div className="pt-1 border-t border-border">
                <span className="font-semibold text-foreground">Option B — Brevo Free (300/day + Hard/Soft Bounces):</span>
                <ol className="list-decimal list-inside mt-1 space-y-0.5">
                  <li>
                    Create a free account at{' '}
                    <a
                      href="https://app.brevo.com"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline inline-flex items-center gap-0.5"
                    >
                      app.brevo.com <ExternalLink className="h-2.5 w-2.5" />
                    </a>{' '}
                    with <code>kanakkupro@gmail.com</code> and verify the sender.
                  </li>
                  <li>Copy your <strong>API Key</strong> (<code>xkeysib-...</code>), select <strong>Brevo Free</strong> above, save, and add the Webhook URL for bounce/open tracking.</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
