import React, { useState, useEffect } from 'react';
import {
  Send,
  Mail,
  MessageSquare,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  Sliders,
  Sparkles,
  FileText,
  Users,
  Copy,
  ExternalLink,
  ChevronRight,
  Filter,
  Download,
  Trash2,
  Play,
  MousePointerClick,
  ShieldAlert,
  X,
} from 'lucide-react';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { cn, exportToCSV } from '@/lib/utils';
import { EmailReportsSection } from '@/components/common/EmailReportsSection';
import { getEmailStatusBadgeClass } from '@/lib/emailStatus';

type DispatchStatus =
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'OPENED'
  | 'CLICKED'
  | 'READ'
  | 'RECEIVED'
  | 'SOFT_BOUNCED'
  | 'HARD_BOUNCED'
  | 'BOUNCED'
  | 'FAILED';

interface MessageDispatch {
  id: string;
  company_id: string;
  dispatch_number: string;
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  recipient_name?: string;
  subject?: string;
  body_text?: string;
  body_html?: string;
  body_rendered?: string;
  status: DispatchStatus;
  provider?: string;
  from_email?: string;
  open_count?: number;
  click_count?: number;
  bounce_type?: 'SOFT' | 'HARD' | null;
  bounce_reason?: string;
  first_opened_at?: string;
  last_opened_at?: string;
  first_clicked_at?: string;
  last_clicked_at?: string;
  last_clicked_url?: string;
  bounced_at?: string;
  source_type?: string;
  source_id?: string;
  template_key?: string;
  idempotency_key?: string;
  provider_message_id?: string;
  error_details?: string;
  created_at: string;
  sent_at?: string;
  delivered_at?: string;
}

interface EmailTrackingEvent {
  id: string;
  event_type: string;
  provider?: string;
  target_url?: string;
  bounce_type?: 'SOFT' | 'HARD' | null;
  reason?: string;
  ip_address?: string;
  occurred_at: string;
}

interface CommunicationStats {
  totalDispatches: number;
  emailTotal: number;
  whatsappTotal: number;
  queued: number;
  sent: number;
  delivered: number;
  uniqueOpens: number;
  totalOpens: number;
  uniqueClicks: number;
  totalClicks: number;
  softBounced: number;
  hardBounced: number;
  bounced: number;
  failed: number;
  notDelivered: number;
  deliveryRate: number;
  openRate: number;
  clickRate: number;
  bounceRate: number;
}

function getDispatchStatusBadgeClass(status: string) {
  return getEmailStatusBadgeClass(status);
}

function isFailedOrBouncedStatus(status: string) {
  return status === 'FAILED' || status === 'SOFT_BOUNCED' || status === 'HARD_BOUNCED' || status === 'BOUNCED';
}

interface CommunicationTemplate {
  id: string;
  template_key: string;
  channel: 'EMAIL' | 'WHATSAPP';
  name: string;
  subject?: string;
  body_content: string;
  variables: string[];
  is_system: boolean;
  created_at: string;
}

interface CommunicationsViewProps {
  token: string;
  companyId: string;
  initialCreate?: boolean;
  createTrigger?: number;
}

const DISPATCH_COLUMNS: ColumnDefinition[] = [
  { key: 'dispatch_number', label: 'Dispatch #', required: true, defaultVisible: true },
  { key: 'channel', label: 'Channel', required: true, defaultVisible: true },
  { key: 'recipient', label: 'Recipient', required: true, defaultVisible: true },
  { key: 'subject', label: 'Subject / Preview', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'engagement', label: 'Opens / Clicks', defaultVisible: true },
  { key: 'created_at', label: 'Created At', defaultVisible: true },
  { key: 'source_type', label: 'Source', defaultVisible: false },
];

export function CommunicationsView({ token, companyId, initialCreate = false, createTrigger }: CommunicationsViewProps) {
  const [activeTab, setActiveTab] = useState<'dispatches' | 'templates' | 'reports'>('dispatches');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    'dispatch_number',
    'channel',
    'recipient',
    'subject',
    'status',
    'engagement',
    'created_at',
  ]);

  // Data states
  const [dispatches, setDispatches] = useState<MessageDispatch[]>([]);
  const [commStats, setCommStats] = useState<CommunicationStats | null>(null);
  const [dispatchEvents, setDispatchEvents] = useState<EmailTrackingEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState<boolean>(false);
  const [templates, setTemplates] = useState<CommunicationTemplate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'EMAIL' | 'WHATSAPP'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Full-page creator states (No modal popups!)
  const [isComposing, setIsComposing] = useState<boolean>(initialCreate);
  const [isCreatingTemplate, setIsCreatingTemplate] = useState<boolean>(false);
  const [selectedDispatch, setSelectedDispatch] = useState<MessageDispatch | null>(null);

  // WhatsApp Cloud API / Click-to-Chat Settings Modal State
  const [waSettingsOpen, setWaSettingsOpen] = useState<boolean>(false);
  const [waLoading, setWaLoading] = useState<boolean>(false);
  const [waSaving, setWaSaving] = useState<boolean>(false);
  const [waTesting, setWaTesting] = useState<boolean>(false);
  const [waMode, setWaMode] = useState<'WA_ME_LINK' | 'META_CLOUD'>('WA_ME_LINK');
  const [waPhoneNumberId, setWaPhoneNumberId] = useState<string>('');
  const [waBusinessAccountId, setWaBusinessAccountId] = useState<string>('');
  const [waAccessToken, setWaAccessToken] = useState<string>('');
  const [waHasSavedToken, setWaHasSavedToken] = useState<boolean>(false);
  const [waCountryCode, setWaCountryCode] = useState<string>('91');
  const [waTestPhone, setWaTestPhone] = useState<string>('');

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsComposing(true);
      setSelectedDispatch(null);
    }
  }, [initialCreate, createTrigger]);

  // Form states for composer
  const [composerChannel, setComposerChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string>('');
  const [composerRecipient, setComposerRecipient] = useState<string>('');
  const [composerRecipientName, setComposerRecipientName] = useState<string>('');
  const [composerSubject, setComposerSubject] = useState<string>('');
  const [composerBody, setComposerBody] = useState<string>('');
  const [templateVariables, setTemplateVariables] = useState<Record<string, string>>({});
  const [submittingMessage, setSubmittingMessage] = useState<boolean>(false);
  const [composerError, setComposerError] = useState<string>('');
  const [composerSuccess, setComposerSuccess] = useState<string>('');

  // Form states for template creator
  const [tmplKey, setTmplKey] = useState<string>('');
  const [tmplName, setTmplName] = useState<string>('');
  const [tmplChannel, setTmplChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [tmplSubject, setTmplSubject] = useState<string>('');
  const [tmplBody, setTmplBody] = useState<string>('');
  const [submittingTemplate, setSubmittingTemplate] = useState<boolean>(false);
  const [templateError, setTemplateError] = useState<string>('');

  const isComposerDirty = composerRecipient.trim() !== '' || composerBody.trim() !== '';
  const isTemplateDirty = tmplKey.trim() !== '' || tmplName.trim() !== '' || tmplBody.trim() !== '';

  useEffect(() => {
    fetchDispatches();
    fetchTemplates();
  }, [channelFilter, statusFilter]);

  const fetchDispatches = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/communications/history?limit=100`;
      if (channelFilter !== 'ALL') url += `&channel=${channelFilter}`;
      if (statusFilter !== 'ALL') url += `&status=${statusFilter}`;
      if (search.trim()) url += `&search=${encodeURIComponent(search.trim())}`;

      const [histRes, statsRes] = await Promise.all([
        fetch(url, { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/communications/stats', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (histRes.ok) {
        const json = await histRes.json();
        setDispatches(json.data || []);
      }
      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        setCommStats(statsJson.data || null);
      }
    } catch (err) {
      console.error('Failed to fetch dispatches:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedDispatch?.id || !token) {
      setDispatchEvents([]);
      return;
    }
    let active = true;
    setLoadingEvents(true);
    fetch(`/api/v1/communications/dispatches/${selectedDispatch.id}/events`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active) setDispatchEvents(Array.isArray(json?.data) ? json.data : []);
      })
      .catch(() => {
        if (active) setDispatchEvents([]);
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDispatch?.id, token]);

  const handleDeleteDispatch = async (dispatchId: string) => {
    try {
      const res = await fetch(`/api/v1/communications/dispatches/${dispatchId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete dispatch log');
      notifySuccess('Dispatch log deleted successfully.');
      if (selectedDispatch?.id === dispatchId) {
        setSelectedDispatch(null);
      }
      fetchDispatches();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete dispatch log');
    }
  };

  const handleOpenWhatsappSettings = async () => {
    setWaSettingsOpen(true);
    setWaLoading(true);
    try {
      const res = await fetch('/api/v1/communications/whatsapp-settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const cfg = json.data || {};
        setWaMode(cfg.mode === 'META_CLOUD' ? 'META_CLOUD' : 'WA_ME_LINK');
        setWaPhoneNumberId(cfg.phoneNumberId || '');
        setWaBusinessAccountId(cfg.businessAccountId || '');
        setWaHasSavedToken(Boolean(cfg.hasAccessToken));
        setWaAccessToken('');
        setWaCountryCode(cfg.defaultCountryCode || '91');
      }
    } catch {
      notifyError('Failed to load WhatsApp settings');
    } finally {
      setWaLoading(false);
    }
  };

  const handleSaveWhatsappSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaSaving(true);
    try {
      const res = await fetch('/api/v1/communications/whatsapp-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: waMode,
          phoneNumberId: waPhoneNumberId.trim(),
          businessAccountId: waBusinessAccountId.trim(),
          defaultCountryCode: waCountryCode.trim() || '91',
          ...(waAccessToken.trim() ? { accessToken: waAccessToken.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to save WhatsApp settings');
      setWaHasSavedToken(Boolean(json?.data?.hasAccessToken));
      setWaAccessToken('');
      notifySuccess(json?.message || 'WhatsApp settings saved.');
    } catch (err: any) {
      notifyError(err?.message || 'Failed to save WhatsApp settings');
    } finally {
      setWaSaving(false);
    }
  };

  const handleSendTestWhatsapp = async () => {
    if (!waTestPhone.trim()) {
      notifyError('Enter a recipient WhatsApp phone number.');
      return;
    }
    setWaTesting(true);
    try {
      const res = await fetch('/api/v1/communications/whatsapp-settings/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ recipientPhone: waTestPhone.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json?.whatsappUrl) {
          window.open(json.whatsappUrl, '_blank', 'noopener,noreferrer');
        }
        throw new Error(json?.error?.message || 'WhatsApp test send failed');
      }
      notifySuccess(json?.message || 'Test WhatsApp message sent!');
      await fetchDispatches();
    } catch (err: any) {
      notifyError(err?.message || 'WhatsApp test send failed');
    } finally {
      setWaTesting(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const res = await fetch('/api/v1/communications/templates', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setTemplates(json.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch templates:', err);
    }
  };

  const handleTemplateSelection = (key: string) => {
    setSelectedTemplateKey(key);
    if (!key) {
      return;
    }
    const tmpl = templates.find((t) => t.template_key === key);
    if (tmpl) {
      setComposerChannel(tmpl.channel);
      setComposerSubject(tmpl.subject || '');
      setComposerBody(tmpl.body_content);

      // Extract template variables (e.g. {{name}})
      const matches = tmpl.body_content.match(/{{([a-zA-Z0-9_]+)}}/g) || [];
      const varMap: Record<string, string> = {};
      matches.forEach((m) => {
        const varName = m.replace(/[{}]/g, '');
        varMap[varName] = templateVariables[varName] || '';
      });
      // also incorporate explicit variables
      if (Array.isArray(tmpl.variables)) {
        tmpl.variables.forEach((v) => {
          if (!varMap[v]) varMap[v] = templateVariables[v] || '';
        });
      }
      setTemplateVariables(varMap);
    }
  };

  const getRenderedPreview = () => {
    let preview = composerBody;
    for (const [k, v] of Object.entries(templateVariables)) {
      const regex = new RegExp(`{{${k}}}`, 'g');
      preview = preview.replace(regex, v || `[${k}]`);
    }
    return preview;
  };

  const handleSendMessage = async (e?: React.FormEvent, queue: boolean = false) => {
    if (e) e.preventDefault();
    setComposerError('');
    setComposerSuccess('');

    if (!composerRecipient.trim()) {
      const msg = 'Please provide a recipient email or phone number.';
      setComposerError(msg);
      notifyError(msg);
      return;
    }
    if (!composerBody.trim()) {
      const msg = 'Message content cannot be blank.';
      setComposerError(msg);
      notifyError(msg);
      return;
    }

    setSubmittingMessage(true);
    try {
      const idempotencyKey = `manual_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const res = await fetch('/api/v1/communications/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          channel: composerChannel,
          recipient: composerRecipient.trim(),
          recipientName: composerRecipientName.trim(),
          subject: composerChannel === 'EMAIL' ? composerSubject.trim() : undefined,
          bodyText: composerBody,
          templateKey: selectedTemplateKey || null,
          variables: templateVariables,
          idempotencyKey,
          sourceType: 'MANUAL_DISPATCH',
          ...(queue ? { status: 'QUEUED' } : {}),
          queue,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to dispatch message.');
      }

      if (composerChannel === 'EMAIL' && !queue && json.emailSent === false) {
        const failMsg = json.emailError || json.data?.error_details || 'Email failed to deliver.';
        setComposerError(failMsg);
        notifyError(failMsg);
        fetchDispatches();
        return;
      }

      const msg = queue
        ? `Message placed into queue! Ref: ${json.data?.dispatch_number || ''}`
        : `Message dispatched successfully! Ref: ${json.data?.dispatch_number || ''}`;
      setComposerSuccess(msg);
      notifySuccess(msg);
      setTimeout(() => {
        setIsComposing(false);
        setComposerSuccess('');
        resetComposerForm();
        fetchDispatches();
      }, 1200);
    } catch (err: any) {
      const errMsg = err.message || 'An error occurred while sending.';
      setComposerError(errMsg);
      notifyError(errMsg);
    } finally {
      setSubmittingMessage(false);
    }
  };

  const resetComposerForm = () => {
    setSelectedTemplateKey('');
    setComposerRecipient('');
    setComposerRecipientName('');
    setComposerSubject('');
    setComposerBody('');
    setTemplateVariables({});
    setComposerError('');
    setComposerSuccess('');
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTemplateError('');

    if (!tmplKey.trim() || !tmplName.trim() || !tmplBody.trim()) {
      const msg = 'Please enter a Template Key, Name, and Body Content.';
      setTemplateError(msg);
      notifyError(msg);
      return;
    }

    setSubmittingTemplate(true);
    try {
      // detect variables from body
      const matches = tmplBody.match(/{{([a-zA-Z0-9_]+)}}/g) || [];
      const extractedVars = Array.from(new Set(matches.map((m) => m.replace(/[{}]/g, ''))));

      const res = await fetch('/api/v1/communications/templates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          templateKey: tmplKey.trim().toUpperCase(),
          channel: tmplChannel,
          name: tmplName.trim(),
          subject: tmplChannel === 'EMAIL' ? tmplSubject.trim() : null,
          bodyContent: tmplBody.trim(),
          variables: extractedVars,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to create template.');
      }

      const msg = `Communication template "${tmplName.trim()}" created successfully!`;
      notifySuccess(msg);
      setIsCreatingTemplate(false);
      setTmplKey('');
      setTmplName('');
      setTmplSubject('');
      setTmplBody('');
      fetchTemplates();
    } catch (err: any) {
      const errMsg = err.message || 'Failed to create template.';
      setTemplateError(errMsg);
      notifyError(errMsg);
    } finally {
      setSubmittingTemplate(false);
    }
  };

  // Filtered dispatches based on local search
  const filteredDispatches = dispatches.filter((d) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const rendered = d.body_rendered || d.body_text || '';
    return (
      d.dispatch_number.toLowerCase().includes(q) ||
      d.recipient.toLowerCase().includes(q) ||
      (d.recipient_name && d.recipient_name.toLowerCase().includes(q)) ||
      (d.subject && d.subject.toLowerCase().includes(q)) ||
      rendered.toLowerCase().includes(q)
    );
  });

  // Processing & Retry state
  const [processingQueue, setProcessingQueue] = useState<boolean>(false);
  const [retryingDispatches, setRetryingDispatches] = useState<boolean>(false);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);

  // Multi-select & Bulk operations
  const [selectedDispatchIds, setSelectedDispatchIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setSelectedDispatchIds(new Set());
  }, [channelFilter, statusFilter, search]);

  const toggleSelectDispatch = (id: string) => {
    setSelectedDispatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedDispatchIds.size === filteredDispatches.length && filteredDispatches.length > 0) {
      setSelectedDispatchIds(new Set());
    } else {
      setSelectedDispatchIds(new Set(filteredDispatches.map((d) => d.id)));
    }
  };

  // Process all queued messages or specific target IDs from queue
  const handleProcessQueue = async (targetIds?: string[]) => {
    setProcessingQueue(true);
    try {
      const res = await fetch('/api/v1/communications/queue/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dispatchIds: targetIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to process queue.');

      notifySuccess(data.message || `Processed ${data.data?.processedCount || 0} queued message(s).`);
      setSelectedDispatchIds(new Set());
      await fetchDispatches();
      if (selectedDispatch && (!targetIds || targetIds.includes(selectedDispatch.id))) {
        setSelectedDispatch((prev) => prev ? { ...prev, status: 'DELIVERED', error_details: undefined } : null);
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to process queue.');
    } finally {
      setProcessingQueue(false);
    }
  };

  // Retry all failed messages or specific target IDs
  const handleRetryFailed = async (targetIds?: string[]) => {
    setRetryingDispatches(true);
    try {
      const res = await fetch('/api/v1/communications/queue/retry-failed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dispatchIds: targetIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to retry messages.');

      notifySuccess(data.message || `Retried ${data.data?.retriedCount || 0} message(s).`);
      setSelectedDispatchIds(new Set());
      await fetchDispatches();
      if (selectedDispatch && (!targetIds || targetIds.includes(selectedDispatch.id))) {
        setSelectedDispatch((prev) => prev ? { ...prev, status: 'DELIVERED', error_details: undefined } : null);
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to retry messages.');
    } finally {
      setRetryingDispatches(false);
    }
  };

  // Process single dispatch from queue
  const handleProcessSingle = async (dispatchId: string) => {
    setActionInProgressId(dispatchId);
    try {
      const res = await fetch(`/api/v1/communications/dispatches/${dispatchId}/process`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to process dispatch.');

      notifySuccess(data.message || 'Message processed from queue successfully.');
      await fetchDispatches();
      if (selectedDispatch?.id === dispatchId) {
        setSelectedDispatch(data.data);
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to process dispatch.');
    } finally {
      setActionInProgressId(null);
    }
  };

  // Retry a single dispatch
  const handleRetrySingle = async (dispatchId: string) => {
    setActionInProgressId(dispatchId);
    try {
      const res = await fetch(`/api/v1/communications/dispatches/${dispatchId}/retry`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to retry dispatch.');

      notifySuccess(data.message || 'Message retried successfully.');
      await fetchDispatches();
      if (selectedDispatch?.id === dispatchId) {
        setSelectedDispatch(data.data);
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to retry dispatch.');
    } finally {
      setActionInProgressId(null);
    }
  };

  // Update dispatch status (e.g. from kanban drag or action menu)
  const handleStatusChange = async (dispatchId: string, newStatus: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED') => {
    try {
      const res = await fetch(`/api/v1/communications/dispatches/${dispatchId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to update status.');

      notifySuccess(`Status updated to ${newStatus}.`);
      await fetchDispatches();
      if (selectedDispatch?.id === dispatchId) {
        setSelectedDispatch(data.data);
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to update status.');
    }
  };

  // Handle Kanban board drag column change
  const handleKanbanColumnsChange = async (newColumns: KanbanColumn[]) => {
    for (const col of newColumns) {
      const targetStatus = col.id as 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED';
      for (const task of col.tasks) {
        const d = dispatches.find((x) => x.id === task.id);
        if (d && d.status !== targetStatus) {
          await handleStatusChange(d.id, targetStatus);
          return;
        }
      }
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedDispatchIds.size === 0) return;
    const selected = filteredDispatches.filter((d) => selectedDispatchIds.has(d.id));
    const rows = selected.map((d) => ({
      'Dispatch #': d.dispatch_number,
      Channel: d.channel,
      Recipient: d.recipient,
      'Recipient Name': d.recipient_name || '',
      Subject: d.subject || '',
      Status: d.status,
      Source: d.source_type || '',
      Timestamp: d.created_at,
    }));
    exportToCSV(`dispatches_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} dispatches to CSV.`);
  };

  const commKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const queuedTasks: KanbanTask[] = [];
    const sentTasks: KanbanTask[] = [];
    const deliveredTasks: KanbanTask[] = [];
    const failedTasks: KanbanTask[] = [];

    filteredDispatches.forEach((d) => {
      const task: KanbanTask = {
        id: d.id,
        title: `${d.dispatch_number} • ${d.channel}`,
        note: `${d.recipient_name || d.recipient} • ${d.subject || 'Message'}`,
        priority: d.status === 'FAILED' ? 'urgent' : d.status === 'QUEUED' ? 'normal' : 'low',
        category: d.channel,
        icon: 'mobile',
        due: new Date(d.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        metadata: {
          dispatch: d,
        },
      };

      if (d.status === 'QUEUED') queuedTasks.push(task);
      else if (d.status === 'SENT') sentTasks.push(task);
      else if (d.status === 'DELIVERED' || d.status === 'OPENED' || d.status === 'CLICKED' || d.status === 'READ') deliveredTasks.push(task);
      else failedTasks.push(task);
    });

    return [
      {
        id: 'QUEUED',
        name: 'Queued Outbox',
        accent: 'amber',
        tasks: queuedTasks,
      },
      {
        id: 'SENT',
        name: 'Sent to Gateway',
        accent: 'blue',
        tasks: sentTasks,
      },
      {
        id: 'DELIVERED',
        name: 'Delivered',
        accent: 'emerald',
        tasks: deliveredTasks,
      },
      {
        id: 'FAILED',
        name: 'Delivery Failures',
        accent: 'slate',
        tasks: failedTasks,
      },
    ];
  }, [filteredDispatches]);

  // Calculate statistics (use server-wide stats when loaded, fallback to filtered/loaded dispatches)
  const totalDispatchesCount = commStats?.totalDispatches ?? dispatches.length;
  const emailsSentCount = commStats?.emailTotal ?? dispatches.filter((d) => d.channel === 'EMAIL').length;
  const whatsappSentCount = commStats?.whatsappTotal ?? dispatches.filter((d) => d.channel === 'WHATSAPP').length;
  const deliveredCount =
    commStats !== null
      ? commStats.delivered + commStats.sent
      : dispatches.filter((d) => ['DELIVERED', 'SENT', 'OPENED', 'CLICKED', 'READ'].includes(d.status)).length;
  const queuedCount = commStats?.queued ?? dispatches.filter((d) => d.status === 'QUEUED').length;
  const failedCount = commStats?.notDelivered ?? dispatches.filter((d) => isFailedOrBouncedStatus(d.status)).length;
  const uniqueOpensCount = commStats?.uniqueOpens ?? dispatches.filter((d) => (d.open_count || 0) > 0 || d.status === 'OPENED' || d.status === 'CLICKED').length;
  const totalOpensCount = commStats?.totalOpens ?? dispatches.reduce((acc, d) => acc + (d.open_count || 0), 0);
  const uniqueClicksCount = commStats?.uniqueClicks ?? dispatches.filter((d) => (d.click_count || 0) > 0 || d.status === 'CLICKED').length;
  const totalClicksCount = commStats?.totalClicks ?? dispatches.reduce((acc, d) => acc + (d.click_count || 0), 0);
  const softBounceCount = commStats?.softBounced ?? dispatches.filter((d) => d.status === 'SOFT_BOUNCED' || d.bounce_type === 'SOFT').length;
  const hardBounceCount = commStats?.hardBounced ?? dispatches.filter((d) => d.status === 'HARD_BOUNCED' || d.bounce_type === 'HARD').length;
  const notDeliveredCount = commStats?.notDelivered ?? dispatches.filter((d) => isFailedOrBouncedStatus(d.status)).length;
  const openRate = commStats?.openRate ?? (emailsSentCount > 0 ? Math.round((uniqueOpensCount / emailsSentCount) * 100) : 0);
  const clickRate = commStats?.clickRate ?? (emailsSentCount > 0 ? Math.round((uniqueClicksCount / emailsSentCount) * 100) : 0);
  const successRate = commStats?.deliveryRate ?? (totalDispatchesCount > 0 ? Math.round((deliveredCount / totalDispatchesCount) * 100) : 100);

  // -------------------------------------------------------------
  // RENDER: FULL PAGE MESSAGE COMPOSER (NO POPUPS)
  // -------------------------------------------------------------
  if (isComposing) {
    return (
      <div className="min-h-screen bg-background text-foreground p-4 sm:p-6 lg:p-8 animate-fadeIn">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsComposing(false);
                  resetComposerForm();
                }}
                className="text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" />
                Back to Dispatches
              </Button>
              <div className="h-4 w-px bg-border" />
              <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" />
                Dispatch New Message
              </h1>
            </div>
            <Badge tone="outline" className="border-primary/40 text-primary bg-primary/10">
              Full Page Composer
            </Badge>
          </div>

          {composerSuccess && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 flex items-center gap-3 shadow-xs animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span className="font-medium text-xs">{composerSuccess}</span>
            </div>
          )}

          {composerError && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 flex items-center gap-3 shadow-xs animate-in fade-in">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0" />
              <span className="font-medium text-xs">{composerError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Form: Configuration & Fields */}
            <div className="lg:col-span-7 bg-card border border-border rounded-xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                  Communication Channel
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setComposerChannel('EMAIL')}
                    className={cn(
                      "flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-all cursor-pointer",
                      composerChannel === 'EMAIL'
                        ? "bg-primary/10 border-primary text-primary shadow-xs"
                        : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Email Dispatch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerChannel('WHATSAPP')}
                    className={cn(
                      "flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-all cursor-pointer",
                      composerChannel === 'WHATSAPP'
                        ? "bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-xs"
                        : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>WhatsApp Dispatch</span>
                  </button>
                </div>
              </div>

              {/* Template Selector */}
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Load Template (Optional)
                </label>
                <select
                  value={selectedTemplateKey}
                  onChange={(e) => handleTemplateSelection(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                >
                  <option value="">-- Custom Blank Message --</option>
                  {templates
                    .filter((t) => t.channel === composerChannel)
                    .map((t) => (
                      <option key={t.id} value={t.template_key}>
                        {t.name} ({t.template_key})
                      </option>
                    ))}
                </select>
              </div>

              {/* Recipient Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                    Recipient Name
                  </label>
                  <Input
                    placeholder="e.g. Acme Corporation / John Doe"
                    value={composerRecipientName}
                    onChange={(e) => setComposerRecipientName(e.target.value)}
                    className="bg-background border-border text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                    {composerChannel === 'EMAIL' ? 'Recipient Email *' : 'WhatsApp Phone (+1234567890) *'}
                  </label>
                  <Input
                    placeholder={composerChannel === 'EMAIL' ? 'billing@client.com' : '+918939308053'}
                    value={composerRecipient}
                    onChange={(e) => setComposerRecipient(e.target.value)}
                    className="bg-background border-border text-xs text-foreground"
                    required
                  />
                </div>
              </div>

              {/* Subject (for Email) */}
              {composerChannel === 'EMAIL' && (
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                    Email Subject
                  </label>
                  <Input
                    placeholder="e.g. Invoice #{{invoice_number}} from Acme Inc"
                    value={composerSubject}
                    onChange={(e) => setComposerSubject(e.target.value)}
                    className="bg-background border-border text-xs text-foreground"
                  />
                </div>
              )}

              {/* Dynamic Template Variable Inputs if any */}
              {Object.keys(templateVariables).length > 0 && (
                <div className="p-3.5 bg-muted/40 rounded-xl border border-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Template Variables
                    </span>
                    <span className="text-[11px] text-muted-foreground">Auto-merges into body preview</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Object.keys(templateVariables).map((vKey) => (
                      <div key={vKey}>
                        <label className="text-[10px] font-mono text-muted-foreground mb-0.5 block">
                          {`{{${vKey}}}`}
                        </label>
                        <Input
                          placeholder={`Value for ${vKey}`}
                          value={templateVariables[vKey]}
                          onChange={(e) =>
                            setTemplateVariables({ ...templateVariables, [vKey]: e.target.value })
                          }
                          className="bg-background border-border text-xs py-1 h-8 text-foreground"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Body Content */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Message Body Content *
                  </label>
                  <span className="text-[11px] text-muted-foreground">Supports variable tokens</span>
                </div>
                <textarea
                  rows={8}
                  placeholder={
                    composerChannel === 'EMAIL'
                      ? 'Hello {{customer_name}},\n\nPlease find attached invoice #{{invoice_number}} for {{amount}}.\n\nThank you for your business!'
                      : 'Hi {{customer_name}}! Your invoice #{{invoice_number}} is ready. Pay here: {{link}}'
                  }
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl p-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  required
                />
              </div>

              {/* Action buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsComposing(false)}
                  className="border-border text-xs text-foreground hover:bg-muted"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSendMessage(undefined, true)}
                  disabled={submittingMessage || !isComposerDirty || !composerRecipient.trim() || !composerBody.trim()}
                  className="border-amber-300 dark:border-amber-700/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-semibold cursor-pointer"
                  title="Place message into the queue without immediate dispatch"
                >
                  <Clock className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                  Queue in Outbox
                </Button>
                <Button
                  type="button"
                  onClick={(e) => handleSendMessage(e, false)}
                  disabled={submittingMessage || !isComposerDirty || !composerRecipient.trim() || !composerBody.trim()}
                  className="btn-save px-5 text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {submittingMessage ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Dispatching...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Send Message Now
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Right Form: Real-time Live Preview */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-card border border-border rounded-xl p-5 shadow-xs sticky top-6 space-y-3.5">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Live Rendered Preview
                  </span>
                  <Badge
                    tone="outline"
                    className={
                      composerChannel === 'EMAIL'
                        ? 'border-blue-500/40 text-blue-600 dark:text-blue-400'
                        : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    }
                  >
                    {composerChannel}
                  </Badge>
                </div>

                {composerChannel === 'EMAIL' ? (
                  // Email Preview Card
                  <div className="bg-muted/30 rounded-xl border border-border p-3.5 space-y-2.5 font-sans">
                    <div className="space-y-1 text-xs border-b border-border pb-2.5">
                      <div className="flex">
                        <span className="w-16 text-muted-foreground font-semibold">To:</span>
                        <span className="text-foreground font-medium">
                          {composerRecipientName ? `${composerRecipientName} <${composerRecipient || '...'}>` : composerRecipient || 'recipient@domain.com'}
                        </span>
                      </div>
                      <div className="flex">
                        <span className="w-16 text-muted-foreground font-semibold">Subject:</span>
                        <span className="text-foreground font-semibold">
                          {composerSubject || '(No subject)'}
                        </span>
                      </div>
                    </div>
                    <div className="pt-1 text-xs leading-relaxed text-foreground whitespace-pre-wrap font-sans min-h-[140px]">
                      {getRenderedPreview() || (
                        <span className="text-muted-foreground italic">Message content will appear here...</span>
                      )}
                    </div>
                    <div className="pt-2 border-t border-border text-[10px] text-muted-foreground flex justify-between">
                      <span>Automated Billing Notification</span>
                      <span>Kanakku Pro</span>
                    </div>
                  </div>
                ) : (
                  // WhatsApp Preview Bubble
                  <div className="bg-muted/30 rounded-xl border border-border p-3.5 space-y-3">
                    <div className="text-xs text-muted-foreground pb-2 border-b border-border flex items-center justify-between">
                      <span>Chat with: {composerRecipient || '+91 8939308053'}</span>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">WhatsApp Official</span>
                    </div>
                    <div className="flex justify-end pt-1">
                      <div className="max-w-[88%] bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-2xl rounded-tr-sm p-3 text-xs text-emerald-950 dark:text-emerald-100 shadow-2xs">
                        <div className="whitespace-pre-wrap leading-relaxed">
                          {getRenderedPreview() || (
                            <span className="text-emerald-700 dark:text-emerald-400/60 italic">WhatsApp message bubble preview...</span>
                          )}
                        </div>
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400 text-right mt-1.5 flex items-center justify-end gap-1 font-medium">
                          <span>Just now</span>
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-lg bg-muted/40 border border-border text-[11px] text-muted-foreground space-y-1">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                    Idempotent Dispatch Protection
                  </div>
                  <div>Every message is assigned a distinct deduplication key to guarantee exactly-once delivery across network retries.</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // RENDER: FULL PAGE TEMPLATE BUILDER (NO POPUPS)
  // -------------------------------------------------------------
  if (isCreatingTemplate) {
    return (
      <div className="min-h-screen bg-background text-foreground p-4 sm:p-6 lg:p-8 animate-fadeIn">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsCreatingTemplate(false)}
                className="text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" />
                Back to Templates
              </Button>
              <div className="h-4 w-px bg-border" />
              <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary" />
                Create Communication Template
              </h1>
            </div>
            <Badge tone="outline" className="border-primary/40 text-primary bg-primary/10">
              Template Studio
            </Badge>
          </div>

          {templateError && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 flex items-center gap-3 shadow-xs animate-in fade-in">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0" />
              <span className="font-medium text-xs">{templateError}</span>
            </div>
          )}

          <div className="bg-card border border-border rounded-xl p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Template Key (Identifier) *
                </label>
                <Input
                  placeholder="e.g. PAYMENT_REMINDER_SMS"
                  value={tmplKey}
                  onChange={(e) => setTmplKey(e.target.value.toUpperCase().replace(/\s+/g, '_'))}
                  className="bg-background border-border text-foreground font-mono text-xs"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Template Display Name *
                </label>
                <Input
                  placeholder="e.g. Overdue Payment Reminder"
                  value={tmplName}
                  onChange={(e) => setTmplName(e.target.value)}
                  className="bg-background border-border text-foreground text-xs"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Delivery Channel *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTmplChannel('EMAIL')}
                    className={cn(
                      "py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer",
                      tmplChannel === 'EMAIL'
                        ? "bg-primary/10 border-primary text-primary shadow-xs"
                        : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setTmplChannel('WHATSAPP')}
                    className={cn(
                      "py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer",
                      tmplChannel === 'WHATSAPP'
                        ? "bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-xs"
                        : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> WhatsApp
                  </button>
                </div>
              </div>
              {tmplChannel === 'EMAIL' && (
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                    Email Subject
                  </label>
                  <Input
                    placeholder="e.g. Reminder: Payment due for Invoice {{invoice_number}}"
                    value={tmplSubject}
                    onChange={(e) => setTmplSubject(e.target.value)}
                    className="bg-background border-border text-foreground text-xs"
                  />
                </div>
              )}
            </div>

            {/* Quick Variable Token Insertion Chips */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 block">
                Insert Merge Tokens (Click to append):
              </label>
              <div className="flex flex-wrap gap-2">
                {[
                  'customer_name',
                  'invoice_number',
                  'amount_due',
                  'due_date',
                  'payment_link',
                  'company_name',
                ].map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => setTmplBody((prev) => `${prev} {{${token}}}`)}
                    className="px-2.5 py-1 rounded-md bg-muted/60 hover:bg-muted border border-border text-primary text-xs font-mono font-medium transition-colors cursor-pointer"
                  >
                    + {`{{${token}}}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Template Body */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                Template Body Content *
              </label>
              <textarea
                rows={9}
                placeholder="Write your template text with {{tokens}}..."
                value={tmplBody}
                onChange={(e) => setTmplBody(e.target.value)}
                className="w-full bg-background border border-border rounded-xl p-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                required
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreatingTemplate(false)}
                className="border-border text-xs text-foreground hover:bg-muted"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateTemplate}
                disabled={submittingTemplate || !isTemplateDirty || !tmplKey.trim() || !tmplName.trim() || !tmplBody.trim()}
                className="btn-save px-5 text-xs font-semibold shadow-xs"
              >
                {submittingTemplate ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1.5" />
                    Save Template
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MAIN VIEW: DISPATCHES & TEMPLATES TABS WITH VIEW MODES
  // -------------------------------------------------------------
  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto text-foreground">
      {/* Top Banner & Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-primary/10 text-primary rounded-lg">
              <Send className="h-5 w-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Communications &amp; Messaging Hub
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Dispatch, track, and automate emails &amp; WhatsApp notifications with variable merging and delivery logs.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenWhatsappSettings}
            className="h-9 gap-1.5 text-xs font-semibold shadow-2xs border-border"
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
            WhatsApp Setup
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCreatingTemplate(true)}
            className="h-9 gap-1.5 text-xs font-semibold shadow-2xs border-border"
          >
            <Plus className="w-3.5 h-3.5 text-primary" />
            New Template
          </Button>
          <Button
            size="sm"
            onClick={() => setIsComposing(true)}
            className="btn-save h-9 gap-1.5 text-xs font-semibold shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            Compose Message
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-1 transition-all hover:shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Dispatches</span>
            <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground font-mono">{totalDispatchesCount}</div>
          <div className="text-[11px] text-muted-foreground">All recorded message deliveries</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-1 transition-all hover:shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Email Messages</span>
            <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Mail className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground font-mono">{emailsSentCount}</div>
          <div className="text-[11px] text-muted-foreground">Dispatched via Gmail SMTP / Brevo / Resend</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-1 transition-all hover:shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">WhatsApp Messages</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground font-mono">{whatsappSentCount}</div>
          <div className="text-[11px] text-muted-foreground">Direct customer chat dispatches</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-1 transition-all hover:shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Delivery Rate</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">{successRate}%</div>
          <div className="text-[11px] text-muted-foreground">Confirmed delivery without bounce</div>
        </div>
      </div>

      {/* Email Engagement & Bounce Analytics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('OPENED')}
          className="text-left p-3 rounded-xl border border-border bg-card hover:border-indigo-400/60 transition-colors cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Opened</span>
            <Eye className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-lg font-bold font-mono text-foreground">
            {uniqueOpensCount} <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">({openRate}%)</span>
          </div>
          <div className="text-[10px] text-muted-foreground">{totalOpensCount} total opens</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('CLICKED')}
          className="text-left p-3 rounded-xl border border-border bg-card hover:border-violet-400/60 transition-colors cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Clicked</span>
            <MousePointerClick className="w-3.5 h-3.5 text-violet-500" />
          </div>
          <div className="text-lg font-bold font-mono text-foreground">
            {uniqueClicksCount} <span className="text-xs font-medium text-violet-600 dark:text-violet-400">({clickRate}%)</span>
          </div>
          <div className="text-[10px] text-muted-foreground">{totalClicksCount} total clicks</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('DELIVERED')}
          className="text-left p-3 rounded-xl border border-border bg-card hover:border-emerald-400/60 transition-colors cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Delivered</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
            {commStats?.delivered ?? dispatches.filter((d) => ['DELIVERED', 'OPENED', 'CLICKED', 'READ'].includes(d.status)).length}
          </div>
          <div className="text-[10px] text-muted-foreground">Accepted by recipient MX</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('SOFT_BOUNCED')}
          className="text-left p-3 rounded-xl border border-border bg-card hover:border-orange-400/60 transition-colors cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Soft Bounce</span>
            <Clock className="w-3.5 h-3.5 text-orange-500" />
          </div>
          <div className="text-lg font-bold font-mono text-orange-600 dark:text-orange-400">{softBounceCount}</div>
          <div className="text-[10px] text-muted-foreground">Temp defer / mailbox full</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('HARD_BOUNCED')}
          className="text-left p-3 rounded-xl border border-border bg-card hover:border-rose-400/60 transition-colors cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Hard Bounce</span>
            <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400">{hardBounceCount}</div>
          <div className="text-[10px] text-muted-foreground">Invalid / rejected address</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('NOT_DELIVERED')}
          className="text-left p-3 rounded-xl border border-border bg-card hover:border-rose-400/60 transition-colors cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Not Delivered</span>
            <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <div className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400">{notDeliveredCount}</div>
          <div className="text-[10px] text-muted-foreground">Failed + all bounces</div>
        </button>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 border-b border-border pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('dispatches')}
          className={cn(
            "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
            activeTab === 'dispatches'
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          )}
        >
          Dispatch Logs &amp; Deliveries ({dispatches.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={cn(
            "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
            activeTab === 'templates'
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          )}
        >
          Message Templates ({templates.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={cn(
            "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer",
            activeTab === 'reports'
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted"
          )}
        >
          Email Reports &amp; Analytics
        </button>
      </div>

      {/* DISPATCHES TAB */}
      {activeTab === 'dispatches' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-card shadow-2xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search recipient, subject, dispatch #..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 bg-background border-border text-xs h-9 text-foreground"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Channel filter */}
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as any)}
                className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary h-9"
              >
                <option value="ALL">All Channels</option>
                <option value="EMAIL">Email</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>

              {/* Status filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary h-9"
              >
                <option value="ALL">All Statuses</option>
                <option value="QUEUED">Queued ({queuedCount})</option>
                <option value="SENT">Sent</option>
                <option value="DELIVERED">Delivered</option>
                <option value="OPENED">Opened ({uniqueOpensCount})</option>
                <option value="CLICKED">Clicked ({uniqueClicksCount})</option>
                <option value="RECEIVED">Received (Inbound)</option>
                <option value="BOUNCED">Bounced ({softBounceCount + hardBounceCount})</option>
                <option value="SOFT_BOUNCED">Soft Bounce ({softBounceCount})</option>
                <option value="HARD_BOUNCED">Hard Bounce ({hardBounceCount})</option>
                <option value="NOT_DELIVERED">Not Delivered ({notDeliveredCount})</option>
                <option value="FAILED">Failed</option>
              </select>

              {/* Process Queue Button */}
              <Button
                variant={queuedCount > 0 ? "primary" : "outline"}
                size="sm"
                onClick={() => handleProcessQueue()}
                disabled={processingQueue || queuedCount === 0}
                className={cn(
                  "h-9 text-xs font-semibold cursor-pointer transition-all gap-1.5",
                  queuedCount > 0
                    ? "bg-amber-600 hover:bg-amber-700 text-white shadow-xs border-amber-600"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
                title={queuedCount > 0 ? `Process ${queuedCount} queued messages now` : "No queued messages"}
              >
                <Play className={cn("w-3.5 h-3.5", queuedCount > 0 ? "fill-white text-white" : "text-muted-foreground", processingQueue && "animate-spin")} />
                <span>Process Queue</span>
                {queuedCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-white/25 text-white">
                    {queuedCount}
                  </span>
                )}
              </Button>

              {/* Retry Failed Button */}
              {failedCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRetryFailed()}
                  disabled={retryingDispatches}
                  className="h-9 text-xs font-semibold border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer shadow-xs transition-all gap-1.5"
                  title={`Retry ${failedCount} failed dispatches`}
                >
                  <RefreshCw className={cn("w-3.5 h-3.5 text-rose-600 dark:text-rose-400", retryingDispatches && "animate-spin")} />
                  <span>Retry Failed</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200">
                    {failedCount}
                  </span>
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={fetchDispatches}
                className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground border-border"
                title="Refresh Dispatches"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>

              {/* View Mode Bar */}
              <ViewModeBar
                viewKey="communications_dispatches"
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                columns={DISPATCH_COLUMNS}
                visibleColumns={visibleColumns}
                onVisibleColumnsChange={setVisibleColumns}
                totalCount={filteredDispatches.length}
              />
            </div>
          </div>

          {/* VIEW: TABLE MODE */}
          {viewMode === 'table' && (
            <div className="rounded-xl border border-border bg-card overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground uppercase text-[11px] font-bold tracking-wider border-b border-border">
                    <tr>
                      <th className="py-3 px-4 w-10">
                        <Checkbox
                          checked={
                            filteredDispatches.length > 0 && selectedDispatchIds.size === filteredDispatches.length
                              ? true
                              : selectedDispatchIds.size > 0
                              ? 'indeterminate'
                              : false
                          }
                          onCheckedChange={toggleSelectAll}
                          aria-label="Select all dispatches"
                        />
                      </th>
                      {visibleColumns.includes('dispatch_number') && (
                        <th className="py-3 px-4">Dispatch #</th>
                      )}
                      {visibleColumns.includes('channel') && (
                        <th className="py-3 px-4">Channel</th>
                      )}
                      {visibleColumns.includes('recipient') && (
                        <th className="py-3 px-4">Recipient</th>
                      )}
                      {visibleColumns.includes('subject') && (
                        <th className="py-3 px-4">Subject / Body</th>
                      )}
                      {visibleColumns.includes('status') && (
                        <th className="py-3 px-4">Status</th>
                      )}
                      {visibleColumns.includes('engagement') && (
                        <th className="py-3 px-4">Opens / Clicks</th>
                      )}
                      {visibleColumns.includes('source_type') && (
                        <th className="py-3 px-4">Source</th>
                      )}
                      {visibleColumns.includes('created_at') && (
                        <th className="py-3 px-4">Timestamp</th>
                      )}
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-muted-foreground">
                          <RefreshCw className="w-5 h-5 mx-auto animate-spin mb-2 text-primary" />
                          Loading dispatches...
                        </td>
                      </tr>
                    ) : filteredDispatches.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-muted-foreground">
                          No message dispatches found matching filters.
                        </td>
                      </tr>
                    ) : (
                      filteredDispatches.map((d) => {
                        const isSelected = selectedDispatchIds.has(d.id);
                        return (
                        <tr
                          key={d.id}
                          className={cn(
                            "hover:bg-muted/40 transition-colors group cursor-pointer text-foreground",
                            isSelected && "bg-primary/5 dark:bg-primary/10"
                          )}
                          onClick={() => setSelectedDispatch(d)}
                        >
                          <td className="py-3 px-4 w-10" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleSelectDispatch(d.id)}
                              aria-label={`Select dispatch ${d.dispatch_number}`}
                            />
                          </td>
                          {visibleColumns.includes('dispatch_number') && (
                            <td className="py-3 px-4 font-mono font-semibold text-foreground">
                              {d.dispatch_number}
                            </td>
                          )}
                          {visibleColumns.includes('channel') && (
                            <td className="py-3 px-4">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                                  d.channel === 'EMAIL'
                                    ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900"
                                    : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900"
                                )}
                              >
                                {d.channel === 'EMAIL' ? (
                                  <Mail className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                ) : (
                                  <MessageSquare className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                )}
                                {d.channel}
                              </span>
                            </td>
                          )}
                          {visibleColumns.includes('recipient') && (
                            <td className="py-3 px-4">
                              <div className="font-semibold text-foreground">
                                {d.recipient_name || d.recipient}
                              </div>
                              {d.recipient_name && (
                                <div className="text-[10px] text-muted-foreground font-mono">{d.recipient}</div>
                              )}
                            </td>
                          )}
                          {visibleColumns.includes('subject') && (
                            <td className="py-3 px-4 max-w-xs truncate">
                              <span className="font-medium text-foreground">
                                {d.subject || '(Direct Message)'}
                              </span>
                              <div className="text-[11px] text-muted-foreground truncate font-mono">
                                {d.body_rendered}
                              </div>
                            </td>
                          )}
                          {visibleColumns.includes('status') && (
                            <td className="py-3 px-4">
                              <span
                                className={cn(
                                  "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] uppercase font-bold border",
                                  getDispatchStatusBadgeClass(d.status)
                                )}
                              >
                                {d.status.replace('_', ' ')}
                              </span>
                            </td>
                          )}
                          {visibleColumns.includes('engagement') && (
                            <td className="py-3 px-4 whitespace-nowrap">
                              {d.channel === 'EMAIL' ? (
                                <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                                  <span className="inline-flex items-center gap-1" title="Email opens">
                                    <Eye className="w-3 h-3 text-indigo-500" />
                                    {d.open_count || 0}
                                  </span>
                                  <span className="inline-flex items-center gap-1" title="Link clicks">
                                    <MousePointerClick className="w-3 h-3 text-violet-500" />
                                    {d.click_count || 0}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">—</span>
                              )}
                            </td>
                          )}
                          {visibleColumns.includes('source_type') && (
                            <td className="py-3 px-4 text-muted-foreground text-[11px]">
                              {d.source_type || 'MANUAL'}
                            </td>
                          )}
                          {visibleColumns.includes('created_at') && (
                            <td className="py-3 px-4 text-muted-foreground text-[11px] whitespace-nowrap">
                              {new Date(d.created_at).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          )}
                          <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end">
                              <RowActionMenu
                                onView={() => setSelectedDispatch(d)}
                                viewLabel="View Dispatch Log"
                                onDelete={() => handleDeleteDispatch(d.id)}
                                deleteLabel="Delete Dispatch Log"
                                deleteConfirmMessage={`Are you sure you want to delete dispatch log #${d.dispatch_number}?`}
                                extraItems={[
                                  ...(d.status === 'QUEUED'
                                    ? [
                                        {
                                          id: 'process',
                                          label: 'Process Now',
                                          icon: <Play className="w-4 h-4 text-amber-600 fill-amber-600" />,
                                          onClick: () => handleProcessSingle(d.id),
                                        },
                                      ]
                                    : []),
                                  ...(isFailedOrBouncedStatus(d.status)
                                    ? [
                                        {
                                          id: 'retry',
                                          label: 'Retry Dispatch',
                                          icon: <RefreshCw className="w-4 h-4 text-primary" />,
                                          onClick: () => handleRetrySingle(d.id),
                                        },
                                      ]
                                    : []),
                                  ...(d.status === 'DELIVERED' || d.status === 'SENT'
                                    ? [
                                        {
                                          id: 'requeue',
                                          label: 'Send to Queue',
                                          icon: <Clock className="w-4 h-4 text-amber-600" />,
                                          onClick: () => handleStatusChange(d.id, 'QUEUED'),
                                        },
                                      ]
                                    : []),
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW: KANBAN MODE (Layro Pro KanbanBoard) */}
          {viewMode === 'kanban' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground px-1 gap-2">
                <span className="font-medium text-foreground">
                  Communication dispatches lifecycle board • Drag cards to change status or click to view
                </span>
                <div className="flex items-center gap-2">
                  {queuedCount > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleProcessQueue()}
                      disabled={processingQueue}
                      className="h-7 text-xs font-semibold text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer gap-1"
                    >
                      <Play className="w-3 h-3 fill-amber-500 text-amber-500" />
                      Process Queued ({queuedCount})
                    </Button>
                  )}
                  {failedCount > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRetryFailed()}
                      disabled={retryingDispatches}
                      className="h-7 text-xs font-semibold text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer gap-1"
                    >
                      <RefreshCw className="w-3 h-3 text-rose-500" />
                      Retry Failed ({failedCount})
                    </Button>
                  )}
                  <span className="font-mono text-[11px] font-semibold">{filteredDispatches.length} Dispatches</span>
                </div>
              </div>
              <KanbanBoard
                columns={commKanbanColumns}
                onChange={handleKanbanColumnsChange}
                addTaskLabel="New Message"
                label="Communications Queue"
                onAddTask={() => setIsComposing(true)}
                onTaskClick={(task) => {
                  const d = dispatches.find((x) => x.id === task.id);
                  if (d) setSelectedDispatch(d);
                }}
              />
            </div>
          )}

          {/* VIEW: ICON / GRID MODE */}
          {viewMode === 'icon' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDispatches.map((d) => (
                <div
                  key={d.id}
                  onClick={() => setSelectedDispatch(d)}
                  className="bg-card border border-border rounded-xl p-4 sm:p-5 hover:border-primary/50 cursor-pointer transition-all space-y-3 hover:shadow-md group shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          "w-8 h-8 rounded-lg flex items-center justify-center border",
                          d.channel === 'EMAIL'
                            ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900"
                            : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900"
                        )}
                      >
                        {d.channel === 'EMAIL' ? (
                          <Mail className="w-4 h-4" />
                        ) : (
                          <MessageSquare className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-mono font-semibold text-foreground">
                          {d.dispatch_number}
                        </div>
                        <div className="text-[10px] text-muted-foreground">{d.channel}</div>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] uppercase font-bold border",
                        getDispatchStatusBadgeClass(d.status)
                      )}
                    >
                      {d.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      {d.recipient_name || d.recipient}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono truncate">{d.recipient}</div>
                  </div>

                  {d.subject && (
                    <div className="text-xs text-primary font-medium truncate">
                      Subject: {d.subject}
                    </div>
                  )}

                  <div className="p-3 bg-muted/30 rounded-xl border border-border text-xs font-mono text-muted-foreground line-clamp-3 leading-relaxed">
                    {d.body_rendered || d.body_text}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                    <div className="flex items-center gap-2">
                      <span>
                        {new Date(d.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {d.status === 'QUEUED' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleProcessSingle(d.id);
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 cursor-pointer"
                        >
                          <Play className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> Process
                        </button>
                      )}
                      {d.status === 'FAILED' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRetrySingle(d.id);
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 cursor-pointer"
                        >
                          <RefreshCw className="w-2.5 h-2.5 text-rose-500" /> Retry
                        </button>
                      )}
                    </div>
                    <span className="text-muted-foreground flex items-center gap-1 group-hover:text-primary transition-colors font-medium">
                      View details <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TEMPLATES TAB */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2">
            <div>
              <h2 className="text-base font-bold text-foreground">System &amp; Custom Templates</h2>
              <p className="text-xs text-muted-foreground">
                Pre-configured message formats with dynamic merge variables.
              </p>
            </div>
            <Button
              onClick={() => setIsCreatingTemplate(true)}
              className="btn-save text-xs h-8 gap-1.5 font-semibold shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Template
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="bg-card border border-border rounded-xl p-5 space-y-3 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border",
                      tmpl.channel === 'EMAIL'
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900"
                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900"
                    )}
                  >
                    {tmpl.channel}
                  </span>
                  {tmpl.is_system && (
                    <span className="px-2 py-0.5 rounded-full bg-muted border border-border text-[9px] font-bold text-muted-foreground uppercase">
                      SYSTEM DEFAULT
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-foreground">{tmpl.name}</h3>
                  <div className="text-xs font-mono text-primary mt-0.5">{tmpl.template_key}</div>
                </div>

                {tmpl.subject && (
                  <div className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Subject: </span>
                    {tmpl.subject}
                  </div>
                )}

                <div className="p-3 bg-muted/30 rounded-xl border border-border text-xs font-mono text-muted-foreground line-clamp-3">
                  {tmpl.body_content}
                </div>

                {tmpl.variables && tmpl.variables.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tmpl.variables.map((v) => (
                      <span
                        key={v}
                        className="px-2 py-0.5 rounded-md bg-muted border border-border text-[10px] text-muted-foreground font-mono"
                      >
                        {`{{${v}}}`}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-border flex items-center justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      handleTemplateSelection(tmpl.template_key);
                      setIsComposing(true);
                    }}
                    className="text-xs text-primary hover:text-primary hover:bg-primary/10 h-8 gap-1 font-semibold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Use in Composer
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EMAIL REPORTS TAB */}
      {activeTab === 'reports' && (
        <EmailReportsSection token={token} companyId={companyId} />
      )}

      {/* DISPATCH DETAILS DRAWER / MODAL */}
      {selectedDispatch && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-card border border-border rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-foreground">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                    selectedDispatch.channel === 'EMAIL'
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900"
                      : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900"
                  )}
                >
                  {selectedDispatch.channel}
                </span>
                <h3 className="text-base font-bold text-foreground font-mono">
                  {selectedDispatch.dispatch_number}
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedDispatch(null)}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
              >
                ✕
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-muted/30 p-4 rounded-xl border border-border">
              <div>
                <span className="text-muted-foreground block font-medium">Recipient:</span>
                <span className="text-foreground font-semibold">
                  {selectedDispatch.recipient_name
                    ? `${selectedDispatch.recipient_name} (${selectedDispatch.recipient})`
                    : selectedDispatch.recipient}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block font-medium">Status:</span>
                <span
                  className={cn(
                    "font-bold text-xs uppercase px-2 py-0.5 rounded-full inline-block mt-0.5 border",
                    getDispatchStatusBadgeClass(selectedDispatch.status)
                  )}
                >
                  {selectedDispatch.status.replace('_', ' ')}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block font-medium">Dispatched At:</span>
                <span className="text-foreground">
                  {new Date(selectedDispatch.created_at).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block font-medium">Source / Provider:</span>
                <span className="text-foreground font-mono">
                  {selectedDispatch.source_type || 'MANUAL'}{selectedDispatch.provider ? ` • ${selectedDispatch.provider}` : ''}
                </span>
              </div>
              {selectedDispatch.channel === 'EMAIL' && (
                <div className="col-span-2 flex flex-wrap items-center gap-4 pt-1 border-t border-border/60">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Eye className="w-3.5 h-3.5 text-indigo-500" />
                    Opens: <strong className="font-mono">{selectedDispatch.open_count || 0}</strong>
                    {selectedDispatch.first_opened_at && (
                      <span className="text-[10px] text-muted-foreground">
                        (first {new Date(selectedDispatch.first_opened_at).toLocaleString()})
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <MousePointerClick className="w-3.5 h-3.5 text-violet-500" />
                    Clicks: <strong className="font-mono">{selectedDispatch.click_count || 0}</strong>
                  </span>
                  {selectedDispatch.bounce_type && (
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {selectedDispatch.bounce_type} BOUNCE
                    </span>
                  )}
                </div>
              )}
              {selectedDispatch.idempotency_key && (
                <div className="col-span-2">
                  <span className="text-muted-foreground block font-medium">Idempotency Key:</span>
                  <span className="text-primary font-mono text-[11px]">
                    {selectedDispatch.idempotency_key}
                  </span>
                </div>
              )}
            </div>

            {(selectedDispatch.error_details || selectedDispatch.bounce_reason) && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200 space-y-1">
                <span className="font-semibold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  {selectedDispatch.bounce_type ? `${selectedDispatch.bounce_type} Bounce Reason:` : 'Delivery Failure Details:'}
                </span>
                <p className="font-mono text-[11px] whitespace-pre-wrap pl-5.5">
                  {selectedDispatch.bounce_reason || selectedDispatch.error_details}
                </p>
              </div>
            )}

            {selectedDispatch.channel === 'EMAIL' && (
              <div className="text-xs space-y-1.5">
                <span className="text-muted-foreground font-semibold block">Delivery &amp; Engagement Timeline:</span>
                {loadingEvents ? (
                  <div className="text-[11px] text-muted-foreground">Loading events...</div>
                ) : dispatchEvents.length === 0 ? (
                  <div className="text-[11px] text-muted-foreground italic">No tracking events recorded yet.</div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {dispatchEvents.map((ev) => (
                      <div key={ev.id} className="flex items-start justify-between gap-2 p-2 rounded-lg bg-muted/30 border border-border text-[11px]">
                        <div className="space-y-0.5 min-w-0">
                          <span className={cn('inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold border', getDispatchStatusBadgeClass(ev.event_type))}>
                            {ev.event_type.replace('_', ' ')}
                          </span>
                          {ev.target_url && (
                            <div className="text-[10px] text-primary font-mono truncate">{ev.target_url}</div>
                          )}
                          {ev.reason && (
                            <div className="text-[10px] text-rose-600 dark:text-rose-400 font-mono">{ev.reason}</div>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                          {new Date(ev.occurred_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedDispatch.subject && (
              <div className="text-xs">
                <span className="text-muted-foreground font-semibold block mb-1">Subject:</span>
                <div className="p-2.5 bg-muted/30 rounded-lg border border-border text-foreground font-medium">
                  {selectedDispatch.subject}
                </div>
              </div>
            )}

            <div className="text-xs">
              <span className="text-muted-foreground font-semibold block mb-1">Rendered Message Body:</span>
              <div className="p-4 bg-muted/30 rounded-xl border border-border text-foreground font-mono whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                {selectedDispatch.body_rendered || selectedDispatch.body_text}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between pt-2 border-t border-border/50 gap-2">
              <div className="flex items-center gap-2">
                {selectedDispatch.status === 'QUEUED' && (
                  <Button
                    size="sm"
                    onClick={() => handleProcessSingle(selectedDispatch.id)}
                    disabled={actionInProgressId === selectedDispatch.id}
                    className="h-8 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-xs gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5 fill-white" />
                    Process Queue Now
                  </Button>
                )}
                {isFailedOrBouncedStatus(selectedDispatch.status) && (
                  <Button
                    size="sm"
                    onClick={() => handleRetrySingle(selectedDispatch.id)}
                    disabled={actionInProgressId === selectedDispatch.id}
                    className="h-8 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer shadow-xs gap-1.5"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5", actionInProgressId === selectedDispatch.id && "animate-spin")} />
                    Retry Dispatch Now
                  </Button>
                )}
                {(selectedDispatch.status === 'DELIVERED' || selectedDispatch.status === 'SENT') && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRetrySingle(selectedDispatch.id)}
                    disabled={actionInProgressId === selectedDispatch.id}
                    className="h-8 text-xs font-semibold border-border text-foreground hover:bg-muted cursor-pointer gap-1.5"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5", actionInProgressId === selectedDispatch.id && "animate-spin")} />
                    Resend / Retry
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (await appConfirm({ title: 'Delete Dispatch Log', message: `Are you sure you want to delete dispatch log #${selectedDispatch.dispatch_number}?`, confirmLabel: 'Delete Log' })) {
                      handleDeleteDispatch(selectedDispatch.id);
                    }
                  }}
                  className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1 text-rose-500" /> Delete Log
                </Button>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedDispatch(null)}
                className="h-8 text-xs border-border text-foreground cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar */}
      {(() => {
        const selectedDispatches = filteredDispatches.filter((d) => selectedDispatchIds.has(d.id));
        const selectedQueued = selectedDispatches.filter((d) => d.status === 'QUEUED');
        const selectedFailed = selectedDispatches.filter((d) => isFailedOrBouncedStatus(d.status));

        return (
          <BulkActionBar
            selectedCount={selectedDispatchIds.size}
            entityLabel="dispatches"
            onClearSelection={() => setSelectedDispatchIds(new Set())}
          >
            {selectedQueued.length > 0 && (
              <BulkActionButton
                variant="default"
                icon={<Play className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
                onClick={() => handleProcessQueue(selectedQueued.map((d) => d.id))}
                disabled={processingQueue}
              >
                Process Queued ({selectedQueued.length})
              </BulkActionButton>
            )}
            {selectedFailed.length > 0 && (
              <BulkActionButton
                variant="default"
                icon={<RefreshCw className="h-3.5 w-3.5 text-rose-400" />}
                onClick={() => handleRetryFailed(selectedFailed.map((d) => d.id))}
                disabled={retryingDispatches}
              >
                Retry Failed ({selectedFailed.length})
              </BulkActionButton>
            )}
            {selectedQueued.length === 0 && selectedFailed.length === 0 && selectedDispatchIds.size > 0 && (
              <BulkActionButton
                variant="default"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => handleRetryFailed(Array.from(selectedDispatchIds))}
                disabled={retryingDispatches}
              >
                Process / Retry ({selectedDispatchIds.size})
              </BulkActionButton>
            )}
            <BulkActionButton
              variant="outline"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={handleBulkExportCSV}
            >
              Export CSV
            </BulkActionButton>
          </BulkActionBar>
        );
      })()}

      {/* WhatsApp Channel Setup Modal */}
      {waSettingsOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-base text-foreground">WhatsApp Channel Setup</h3>
              </div>
              <button
                type="button"
                onClick={() => setWaSettingsOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {waLoading ? (
              <p className="text-xs text-muted-foreground py-6 text-center">Loading WhatsApp settings...</p>
            ) : (
              <form onSubmit={handleSaveWhatsappSettings} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWaMode('WA_ME_LINK')}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      waMode === 'WA_ME_LINK'
                        ? 'border-emerald-500 bg-emerald-500/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted/40'
                    }`}
                  >
                    <div className="font-semibold text-xs">Click-to-Chat (Free)</div>
                    <div className="text-[11px] opacity-80 mt-0.5">Opens wa.me with prefilled invoice link. Zero setup.</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaMode('META_CLOUD')}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      waMode === 'META_CLOUD'
                        ? 'border-emerald-500 bg-emerald-500/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted/40'
                    }`}
                  >
                    <div className="font-semibold text-xs">Meta Cloud API</div>
                    <div className="text-[11px] opacity-80 mt-0.5">Send directly from app via WhatsApp Business API.</div>
                  </button>
                </div>

                {waMode === 'META_CLOUD' && (
                  <div className="space-y-3 border-t border-border pt-3">
                    <div>
                      <label className="font-semibold text-foreground block mb-1">Phone Number ID *</label>
                      <Input
                        value={waPhoneNumberId}
                        onChange={(e) => setWaPhoneNumberId(e.target.value)}
                        placeholder="e.g. 123456789012345"
                        className="text-xs font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-foreground block mb-1">
                        Permanent Access Token {waHasSavedToken ? '(Saved · leave blank to keep)' : '*'}
                      </label>
                      <Input
                        type="password"
                        value={waAccessToken}
                        onChange={(e) => setWaAccessToken(e.target.value)}
                        placeholder={waHasSavedToken ? '••••••••••••••' : 'EAAG...'}
                        className="text-xs font-mono"
                        required={!waHasSavedToken}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-semibold text-foreground block mb-1">WABA ID (optional)</label>
                        <Input
                          value={waBusinessAccountId}
                          onChange={(e) => setWaBusinessAccountId(e.target.value)}
                          placeholder="WhatsApp Business Account ID"
                          className="text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-foreground block mb-1">Default Country Code</label>
                        <Input
                          value={waCountryCode}
                          onChange={(e) => setWaCountryCode(e.target.value)}
                          placeholder="91"
                          className="text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="border-t border-border pt-3 space-y-2">
                  <label className="font-semibold text-foreground block">Send Test WhatsApp</label>
                  <div className="flex gap-2">
                    <Input
                      value={waTestPhone}
                      onChange={(e) => setWaTestPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSendTestWhatsapp}
                      disabled={waTesting}
                      className="shrink-0 text-xs"
                    >
                      {waTesting ? 'Sending...' : 'Send Test'}
                    </Button>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-border">
                  <Button type="button" variant="cancel" size="sm" onClick={() => setWaSettingsOpen(false)}>
                    Close
                  </Button>
                  <Button type="submit" variant="save" size="sm" disabled={waSaving}>
                    {waSaving ? 'Saving...' : 'Save Settings'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
