import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Mail,
  MailPlus,
  MousePointerClick,
  RefreshCw,
  Reply,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { notifyError, notifySuccess } from '@/lib/notify';
import {
  formatEmailStatusLabel,
  getEmailStatusBadgeClass,
  isEmailFailedOrBounced,
} from '@/lib/emailStatus';
import {
  RecordRemindersPanel,
  type ReminderSourceType,
} from '@/components/common/RecordRemindersPanel';

export type EmailRecordSourceType =
  | 'INVOICE'
  | 'CUSTOMER'
  | 'QUOTATION'
  | 'ORDER'
  | 'PAYMENT'
  | 'VENDOR'
  | 'CUSTOM_RECORD';

export interface RecordEmailItem {
  id: string;
  dispatch_number: string;
  direction?: 'OUTBOUND' | 'INBOUND';
  recipient: string;
  recipient_name?: string;
  sender_email?: string;
  sender_name?: string;
  from_email?: string;
  cc_emails?: string;
  subject?: string;
  body_text?: string;
  status: string;
  provider?: string;
  provider_message_id?: string;
  open_count?: number;
  click_count?: number;
  bounce_type?: 'SOFT' | 'HARD' | null;
  bounce_reason?: string;
  error_details?: string;
  in_reply_to?: string;
  source_type?: string;
  source_id?: string;
  sent_at?: string;
  delivered_at?: string;
  first_opened_at?: string;
  last_opened_at?: string;
  first_clicked_at?: string;
  bounced_at?: string;
  received_at?: string;
  created_at: string;
}

interface RecordEmailsSummary {
  total: number;
  sent: number;
  received: number;
  delivered: number;
  opened: number;
  clicked: number;
  failedOrBounced: number;
}

interface EmailTimelineEvent {
  id: string;
  event_type: string;
  provider?: string;
  target_url?: string;
  reason?: string;
  occurred_at: string;
}

interface RecordEmailsPanelProps {
  token: string;
  companyId: string;
  sourceType: EmailRecordSourceType;
  sourceId: string;
  recordLabel?: string;
  customerId?: string | null;
  defaultRecipientEmail?: string;
  defaultRecipientName?: string;
  defaultSubject?: string;
  defaultBody?: string;
  refreshSignal?: number;
  compact?: boolean;
}

function renderStatusIcon(status: string) {
  switch (String(status || '').toUpperCase()) {
    case 'CLICKED':
      return <MousePointerClick className="h-3 w-3" />;
    case 'OPENED':
    case 'READ':
      return <Eye className="h-3 w-3" />;
    case 'RECEIVED':
      return <ArrowDownLeft className="h-3 w-3" />;
    case 'DELIVERED':
    case 'SENT':
      return <CheckCircle2 className="h-3 w-3" />;
    case 'QUEUED':
      return <Clock className="h-3 w-3" />;
    case 'SOFT_BOUNCED':
    case 'HARD_BOUNCED':
    case 'BOUNCED':
      return <ShieldAlert className="h-3 w-3" />;
    default:
      return <AlertCircle className="h-3 w-3" />;
  }
}

export const RecordEmailsPanel: React.FC<RecordEmailsPanelProps> = ({
  token,
  companyId,
  sourceType,
  sourceId,
  recordLabel,
  customerId,
  defaultRecipientEmail = '',
  defaultRecipientName = '',
  defaultSubject = '',
  defaultBody = '',
  refreshSignal = 0,
  compact = false,
}) => {
  const [emails, setEmails] = useState<RecordEmailItem[]>([]);
  const [summary, setSummary] = useState<RecordEmailsSummary>({
    total: 0,
    sent: 0,
    received: 0,
    delivered: 0,
    opened: 0,
    clicked: 0,
    failedOrBounced: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'OUTBOUND' | 'INBOUND'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [eventsByDispatch, setEventsByDispatch] = useState<Record<string, EmailTimelineEvent[]>>({});
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Compose outbound email state
  const [composeOpen, setComposeOpen] = useState<boolean>(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string>('');
  const [toEmail, setToEmail] = useState<string>(defaultRecipientEmail);
  const [ccEmails, setCcEmails] = useState<string>('');
  const [subject, setSubject] = useState<string>(defaultSubject);
  const [bodyText, setBodyText] = useState<string>(defaultBody);
  const [inReplyTo, setInReplyTo] = useState<string | null>(null);
  const [sending, setSending] = useState<boolean>(false);

  // Log inbound email state
  const [inboundOpen, setInboundOpen] = useState<boolean>(false);
  const [inboundFrom, setInboundFrom] = useState<string>(defaultRecipientEmail);
  const [inboundSenderName, setInboundSenderName] = useState<string>(defaultRecipientName);
  const [inboundSubject, setInboundSubject] = useState<string>(
    defaultSubject ? `Re: ${defaultSubject}` : ''
  );
  const [inboundBody, setInboundBody] = useState<string>('');
  const [loggingInbound, setLoggingInbound] = useState<boolean>(false);

  useEffect(() => {
    setToEmail(defaultRecipientEmail);
    setInboundFrom(defaultRecipientEmail);
  }, [defaultRecipientEmail, sourceId]);

  useEffect(() => {
    setInboundSenderName(defaultRecipientName);
  }, [defaultRecipientName, sourceId]);

  useEffect(() => {
    setSubject(defaultSubject);
    setInboundSubject(defaultSubject ? `Re: ${defaultSubject}` : '');
  }, [defaultSubject, sourceId]);

  useEffect(() => {
    setBodyText(defaultBody);
  }, [defaultBody, sourceId]);

  const loadEmails = useCallback(async () => {
    if (!token || !sourceId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (customerId) qs.set('customerId', customerId);
      if (defaultRecipientEmail) qs.set('email', defaultRecipientEmail);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await fetch(
        `/api/v1/communications/records/${encodeURIComponent(sourceType)}/${encodeURIComponent(sourceId)}/emails${query}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Company-Id': companyId,
          },
        }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setEmails(Array.isArray(json.data) ? json.data : []);
        if (json.summary) {
          setSummary(json.summary);
        }
      }
    } catch {
      // keep existing UI state on transient error
    } finally {
      setLoading(false);
    }
  }, [token, companyId, sourceType, sourceId, customerId, defaultRecipientEmail]);

  useEffect(() => {
    loadEmails();
  }, [loadEmails, refreshSignal]);

  const loadTemplates = useCallback(async () => {
    if (!token || templates.length > 0) return;
    try {
      const res = await fetch('/api/v1/communications/templates?channel=EMAIL', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.data)) {
        setTemplates(json.data);
      }
    } catch {
      // optional template loading
    }
  }, [token, companyId, templates.length]);

  const toggleExpand = async (item: RecordEmailItem) => {
    if (expandedId === item.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(item.id);
    if (!eventsByDispatch[item.id]) {
      try {
        const res = await fetch(`/api/v1/communications/dispatches/${item.id}/events`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Company-Id': companyId,
          },
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(json.data)) {
          setEventsByDispatch((prev) => ({ ...prev, [item.id]: json.data }));
        }
      } catch {
        // ignore event load failure
      }
    }
  };

  const handleOpenCompose = (replyItem?: RecordEmailItem) => {
    void loadTemplates();
    setInboundOpen(false);
    setComposeOpen(true);
    if (replyItem) {
      const targetEmail =
        replyItem.direction === 'INBOUND'
          ? replyItem.sender_email || defaultRecipientEmail
          : replyItem.recipient || defaultRecipientEmail;
      setToEmail(targetEmail);
      const rawSub = replyItem.subject || defaultSubject || 'Follow-up';
      setSubject(rawSub.toLowerCase().startsWith('re:') ? rawSub : `Re: ${rawSub}`);
      setInReplyTo(replyItem.provider_message_id || replyItem.dispatch_number || null);
      setBodyText(
        defaultBody ||
          `Hello ${defaultRecipientName || ''},\n\nFollowing up regarding ${recordLabel || sourceType}.\n`
      );
    } else {
      setInReplyTo(null);
      if (!toEmail) setToEmail(defaultRecipientEmail);
      if (!subject) setSubject(defaultSubject);
      if (!bodyText) setBodyText(defaultBody);
    }
  };

  const handleTemplateSelect = (key: string) => {
    setSelectedTemplateKey(key);
    const tpl = templates.find((t) => t.template_key === key);
    if (tpl) {
      if (tpl.subject) setSubject(tpl.subject);
      if (tpl.body_content) setBodyText(tpl.body_content);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toEmail.trim() || !bodyText.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/v1/communications/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify({
          channel: 'EMAIL',
          recipient: toEmail.trim(),
          recipientName: defaultRecipientName || '',
          cc: ccEmails
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          subject: subject.trim() || `Update on ${recordLabel || sourceType}`,
          bodyText: bodyText.trim(),
          templateKey: selectedTemplateKey || null,
          sourceType,
          sourceId,
          customerId: customerId || undefined,
          inReplyTo,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to send email.');
      }

      const d = json.data;
      if (json.emailError && d?.status === 'FAILED') {
        notifyError(`Email logged as FAILED: ${json.emailError}`);
      } else {
        notifySuccess(`Email ${d?.dispatch_number || ''} sent to ${toEmail.trim()} (${formatEmailStatusLabel(d?.status || 'SENT')}).`);
      }

      setComposeOpen(false);
      setCcEmails('');
      setInReplyTo(null);
      await loadEmails();
    } catch (err: any) {
      notifyError(err?.message || 'Failed to send email.');
    } finally {
      setSending(false);
    }
  };

  const handleLogInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inboundFrom.trim() || !inboundBody.trim()) return;
    setLoggingInbound(true);
    try {
      const res = await fetch('/api/v1/communications/inbound', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify({
          fromEmail: inboundFrom.trim(),
          senderName: inboundSenderName.trim(),
          subject: inboundSubject.trim() || `Re: ${recordLabel || sourceType}`,
          bodyText: inboundBody.trim(),
          sourceType,
          sourceId,
          customerId: customerId || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to log received email.');
      }
      notifySuccess(`Received email recorded (${json.data?.dispatch_number || 'RECEIVED'}).`);
      setInboundOpen(false);
      setInboundBody('');
      await loadEmails();
    } catch (err: any) {
      notifyError(err?.message || 'Failed to log received email.');
    } finally {
      setLoggingInbound(false);
    }
  };

  const handleRetryEmail = async (item: RecordEmailItem) => {
    setRetryingId(item.id);
    try {
      const res = await fetch(`/api/v1/communications/dispatches/${item.id}/retry`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'Retry failed.');
      notifySuccess(`Retry dispatched (${formatEmailStatusLabel(json.data?.status || 'SENT')}).`);
      await loadEmails();
    } catch (err: any) {
      notifyError(err?.message || 'Retry failed.');
    } finally {
      setRetryingId(null);
    }
  };

  const visibleEmails = emails.filter((item) => {
    if (directionFilter === 'ALL') return true;
    const dir = item.direction || (item.status === 'RECEIVED' ? 'INBOUND' : 'OUTBOUND');
    return dir === directionFilter;
  });

  return (
    <div className="space-y-4">
      <RecordRemindersPanel
        token={token}
        companyId={companyId}
        sourceType={sourceType as ReminderSourceType}
        sourceId={sourceId}
        recordLabel={recordLabel}
        compact={compact}
      />
      <div
        className={
          compact
            ? 'rounded-xl border border-border bg-card p-3.5 space-y-3'
            : 'p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4'
        }
      >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
            <Mail className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Emails (Sent &amp; Received)
            </h3>
            <p className="text-[11px] text-muted-foreground">
              {summary.sent} sent · {summary.received} received
              {summary.opened > 0 ? ` · ${summary.opened} opened` : ''}
              {summary.failedOrBounced > 0 ? ` · ${summary.failedOrBounced} bounced/failed` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setComposeOpen(false);
              setInboundOpen((v) => !v);
            }}
            className="h-7 text-xs gap-1"
          >
            <MailPlus className="h-3.5 w-3.5" />
            <span>Log Received</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => handleOpenCompose()}
            className="h-7 text-xs gap-1"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send Email</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={loadEmails}
            disabled={loading}
            className="h-7 w-7 p-0"
            title="Refresh emails"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Direction Filter Pills */}
      <div className="flex items-center gap-1.5 text-xs">
        {(
          [
            { key: 'ALL', label: `All (${summary.total})` },
            { key: 'OUTBOUND', label: `Sent (${summary.sent})` },
            { key: 'INBOUND', label: `Received (${summary.received})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setDirectionFilter(tab.key)}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
              directionFilter === tab.key
                ? 'bg-primary text-primary-foreground shadow-2xs'
                : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Inline Outbound Email Composer */}
      {composeOpen && (
        <form
          onSubmit={handleSendEmail}
          className="p-4 rounded-xl border border-primary/30 bg-muted/20 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-foreground flex items-center gap-1.5">
              <Send className="h-3.5 w-3.5 text-primary" />
              {inReplyTo ? 'Reply via Email' : `Send Email${recordLabel ? ` (${recordLabel})` : ''}`}
            </span>
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground">To *</label>
              <Input
                type="email"
                required
                placeholder="customer@example.com"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground">CC (optional, comma-separated)</label>
              <Input
                placeholder="accounts@company.com"
                value={ccEmails}
                onChange={(e) => setCcEmails(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {templates.length > 0 && (
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground">Use Email Template (optional)</label>
              <select
                value={selectedTemplateKey}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Custom message</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.template_key}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">Subject *</label>
            <Input
              required
              placeholder="Subject line"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">Message *</label>
            <textarea
              required
              rows={4}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Write your message..."
              className="w-full rounded-md border border-input bg-background p-2.5 text-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={sending || !toEmail.trim() || !bodyText.trim()} className="gap-1.5">
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? 'Sending...' : 'Send Email'}</span>
            </Button>
          </div>
        </form>
      )}

      {/* Inline Log Received Email Form */}
      {inboundOpen && (
        <form
          onSubmit={handleLogInbound}
          className="p-4 rounded-xl border border-teal-500/30 bg-teal-500/5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-foreground flex items-center gap-1.5">
              <ArrowDownLeft className="h-3.5 w-3.5 text-teal-600" />
              Log Received Email Reply
            </span>
            <button
              type="button"
              onClick={() => setInboundOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground">From Email *</label>
              <Input
                type="email"
                required
                placeholder="client@example.com"
                value={inboundFrom}
                onChange={(e) => setInboundFrom(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground">Sender Name</label>
              <Input
                placeholder="Sender Name"
                value={inboundSenderName}
                onChange={(e) => setInboundSenderName(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">Subject *</label>
            <Input
              required
              value={inboundSubject}
              onChange={(e) => setInboundSubject(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">Received Message *</label>
            <textarea
              required
              rows={3}
              value={inboundBody}
              onChange={(e) => setInboundBody(e.target.value)}
              placeholder="Paste or summarize received reply..."
              className="w-full rounded-md border border-input bg-background p-2.5 text-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setInboundOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={loggingInbound || !inboundFrom.trim() || !inboundBody.trim()}
            >
              {loggingInbound ? 'Saving...' : 'Save Received Email'}
            </Button>
          </div>
        </form>
      )}

      {/* Email Thread List */}
      {loading && emails.length === 0 ? (
        <div className="py-6 text-center text-xs text-muted-foreground">Loading emails...</div>
      ) : visibleEmails.length === 0 ? (
        <div className="p-6 border border-dashed border-border rounded-xl text-center space-y-2">
          <p className="text-xs text-muted-foreground">
            No {directionFilter === 'OUTBOUND' ? 'sent' : directionFilter === 'INBOUND' ? 'received' : ''} emails logged for this record yet.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => handleOpenCompose()} className="h-7 text-xs gap-1">
            <Send className="h-3 w-3" /> Send First Email
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleEmails.map((item) => {
            const isInbound = item.direction === 'INBOUND' || item.status === 'RECEIVED';
            const isExpanded = expandedId === item.id;
            const events = eventsByDispatch[item.id] || [];
            const timestamp = item.received_at || item.sent_at || item.created_at;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-muted/15 hover:bg-muted/25 transition-colors p-3 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isInbound
                            ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-900'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-border'
                        }`}
                      >
                        {isInbound ? (
                          <>
                            <ArrowDownLeft className="h-2.5 w-2.5" /> Received
                          </>
                        ) : (
                          <>
                            <ArrowUpRight className="h-2.5 w-2.5" /> Sent
                          </>
                        )}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${getEmailStatusBadgeClass(
                          item.status
                        )}`}
                      >
                        {renderStatusIcon(item.status)}
                        <span>{formatEmailStatusLabel(item.status)}</span>
                      </span>

                      <span className="font-mono text-[10px] text-muted-foreground">
                        {item.dispatch_number}
                      </span>

                      {Number(item.open_count || 0) > 0 && (
                        <span className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                          {item.open_count} {item.open_count === 1 ? 'open' : 'opens'}
                        </span>
                      )}
                      {Number(item.click_count || 0) > 0 && (
                        <span className="text-[10px] font-medium text-violet-600 dark:text-violet-400">
                          {item.click_count} {item.click_count === 1 ? 'click' : 'clicks'}
                        </span>
                      )}
                    </div>

                    <div className="font-semibold text-foreground truncate">
                      {item.subject || '(No Subject)'}
                    </div>

                    <div className="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
                      <span>
                        {isInbound
                          ? `From: ${item.sender_email || item.from_email || 'Unknown'}`
                          : `To: ${item.recipient}`}
                      </span>
                      {item.cc_emails && <span>· CC: {item.cc_emails}</span>}
                      <span>· {new Date(timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </div>

                    {(item.bounce_reason || item.error_details) && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                        {item.bounce_reason || item.error_details}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isInbound && (isEmailFailedOrBounced(item.status) || item.status === 'QUEUED') && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={retryingId === item.id}
                        onClick={() => handleRetryEmail(item)}
                        className="h-7 px-2 text-[11px] gap-1"
                      >
                        <RotateCcw className={`h-3 w-3 ${retryingId === item.id ? 'animate-spin' : ''}`} />
                        Retry
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenCompose(item)}
                      className="h-7 px-2 text-[11px] gap-1"
                      title="Reply"
                    >
                      <Reply className="h-3 w-3" />
                      Reply
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleExpand(item)}
                      className="h-7 w-7 p-0"
                      title={isExpanded ? 'Collapse' : 'Inspect email & timeline'}
                    >
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-2 border-t border-border space-y-2.5">
                    <div className="p-2.5 rounded-lg bg-card border border-border text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                      {item.body_text || '(No text content)'}
                    </div>
                    {events.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Delivery &amp; Engagement Timeline
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {events.map((ev) => (
                            <span
                              key={ev.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border bg-card text-[10px]"
                            >
                              <strong>{formatEmailStatusLabel(ev.event_type)}</strong>
                              <span className="text-muted-foreground">
                                {new Date(ev.occurred_at).toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
};
