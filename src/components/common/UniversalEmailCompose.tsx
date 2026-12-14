import * as React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  Clock,
  Code2,
  Eye,
  FileText,
  FolderOpen,
  Link2,
  Maximize2,
  Minimize2,
  Paperclip,
  PenTool,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { DateTimePicker } from '@/components/ui/datetime-picker';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TagInput } from '@/components/ui/tag-input';
import { EmailRichTextEditor, type EmailRichTextEditorHandle } from '@/components/common/EmailRichTextEditor';
import {
  MODULE_CONTEXT_OPTIONS,
  OPEN_EMAIL_COMPOSE_EVENT,
  extractUnresolvedTokens,
  formatEmailAttachmentSize,
  notifyEmailSent,
  validateComposerEmail,
  type EmailAttachmentItem,
  type EmailComposeSentDetail,
  type OpenEmailComposeOptions,
} from '@/lib/emailCompose';
import { notifyError, notifySuccess } from '@/lib/notify';

interface SenderAccount {
  email: string;
  name: string;
  replyTo?: string;
  label: string;
  mode?: string;
  isDefault?: boolean;
}

interface ComposeTemplateItem {
  id: string;
  source: string;
  templateKey?: string | null;
  name: string;
  subject: string;
  bodyHtml: string;
  moduleApiName: string;
  description?: string | null;
}

interface MergeFieldToken {
  token: string;
  label: string;
  example?: string;
}

interface MergeFieldGroup {
  group?: string;
  moduleLabel?: string;
  tokens: MergeFieldToken[];
}

interface EmailSignatureItem {
  id: string;
  title: string;
  signer_name?: string | null;
  signer_designation?: string | null;
  image_data?: string | null;
  is_default?: boolean;
}

interface CustomModuleOption {
  id: string;
  api_name: string;
  label_singular: string;
  label_plural: string;
}

interface EmailDraftRow {
  id: string;
  module_api_name?: string;
  source_type?: string | null;
  source_id?: string | null;
  from_email?: string | null;
  to_emails?: string[];
  cc_emails?: string[];
  bcc_emails?: string[];
  subject?: string;
  body_html?: string;
  body_text?: string;
  template_id?: string | null;
  template_source?: string | null;
  attachments?: EmailAttachmentItem[];
  attachments_json?: EmailAttachmentItem[];
  scheduled_at?: string | null;
  updated_at?: string;
}

interface ComposeContextPayload {
  moduleApiName: string;
  sourceType: string;
  recordLabel?: string | null;
  recipientEmail?: string | null;
  recipientName?: string | null;
  customerId?: string | null;
  senderAccounts: SenderAccount[];
  templates: ComposeTemplateItem[];
  mergeFieldGroups: MergeFieldGroup[];
  signatures: EmailSignatureItem[];
  customModules: CustomModuleOption[];
  recipientSuggestions: string[];
  resolvedValues: Record<string, string>;
}

export interface UniversalEmailComposeProps {
  open: boolean;
  token: string;
  companyId: string;
  options?: OpenEmailComposeOptions;
  onClose: () => void;
  onSent?: (detail: EmailComposeSentDetail) => void;
}

const MAX_ATTACHMENT_MB = 10;

export function UniversalEmailCompose({
  open,
  token,
  companyId,
  options = {},
  onClose,
  onSent,
}: UniversalEmailComposeProps) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const onSentRef = React.useRef(onSent);
  onSentRef.current = onSent;
  const optionsOnSentRef = React.useRef(options.onSent);
  optionsOnSentRef.current = options.onSent;

  const editorRef = React.useRef<EmailRichTextEditorHandle>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const entrySource = options.entrySource || (options.sourceId ? 'record' : 'global');

  // Window state (desktop floating / maximized / minimized; full-screen responsive on mobile)
  const [minimized, setMinimized] = React.useState(false);
  const [maximized, setMaximized] = React.useState(false);

  // Module & record context (auto-locked for 'record', selectable for 'global')
  const [moduleApiName, setModuleApiName] = React.useState<string>(
    options.moduleApiName || 'general'
  );
  const [sourceType, setSourceType] = React.useState<string>(
    options.sourceType || (options.sourceId ? 'INVOICE' : 'GENERAL')
  );
  const [sourceId, setSourceId] = React.useState<string | null>(options.sourceId || null);
  const [customModuleId, setCustomModuleId] = React.useState<string | null>(
    options.customModuleId || null
  );
  const [recordLabel, setRecordLabel] = React.useState<string | null>(options.recordLabel || null);
  const [recordOptions, setRecordOptions] = React.useState<ComboboxOption[]>([]);
  const [loadingRecords, setLoadingRecords] = React.useState(false);

  // Compose context loaded from backend
  const [contextData, setContextData] = React.useState<ComposeContextPayload | null>(null);
  const [loadingContext, setLoadingContext] = React.useState(false);
  const [drafts, setDrafts] = React.useState<EmailDraftRow[]>([]);

  // Email composition fields
  const [draftId, setDraftId] = React.useState<string | null>(options.draftId || null);
  const [fromEmail, setFromEmail] = React.useState<string>('');
  const [toEmails, setToEmails] = React.useState<string[]>([]);
  const [ccEmails, setCcEmails] = React.useState<string[]>([]);
  const [bccEmails, setBccEmails] = React.useState<string[]>([]);
  const [showCc, setShowCc] = React.useState(false);
  const [showBcc, setShowBcc] = React.useState(false);
  const [subject, setSubject] = React.useState<string>(options.defaultSubject || '');
  const [bodyHtml, setBodyHtml] = React.useState<string>(options.defaultBodyHtml || '');
  const [bodyText, setBodyText] = React.useState<string>('');
  const [attachments, setAttachments] = React.useState<EmailAttachmentItem[]>([]);
  const [selectedTemplate, setSelectedTemplate] = React.useState<{
    id?: string | null;
    source?: string | null;
    templateKey?: string | null;
    name?: string | null;
  } | null>(null);

  // Pickers, dialogs & drag state
  const [templatePickerOpen, setTemplatePickerOpen] = React.useState(false);
  const [templateSearch, setTemplateSearch] = React.useState('');
  const [pendingTemplateReplace, setPendingTemplateReplace] =
    React.useState<ComposeTemplateItem | null>(null);

  const [mergePickerOpen, setMergePickerOpen] = React.useState(false);
  const [mergeSearch, setMergeSearch] = React.useState('');
  const [driveOpen, setDriveOpen] = React.useState(false);
  const [driveFileName, setDriveFileName] = React.useState('');
  const [driveFileUrl, setDriveFileUrl] = React.useState('');
  const [scheduleOpen, setScheduleOpen] = React.useState(false);
  const [scheduleDate, setScheduleDate] = React.useState<Date | null>(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setSeconds(0, 0);
    return d;
  });
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [previewDevice, setPreviewDevice] = React.useState<'desktop' | 'mobile'>('desktop');
  const [unresolvedConfirmOpen, setUnresolvedConfirmOpen] = React.useState(false);
  const [pendingScheduledIso, setPendingScheduledIso] = React.useState<string | null>(null);

  const [uploadingFiles, setUploadingFiles] = React.useState(false);
  const [dragOver, setDragOver] = React.useState(false);
  const [savingDraft, setSavingDraft] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [lastSavedLabel, setLastSavedLabel] = React.useState<string | null>(null);

  const appliedDefaultTplRef = React.useRef(false);
  const openKeyRef = React.useRef('');

  // Sync incoming open options when modal opens fresh
  React.useEffect(() => {
    if (!open) return;
    const key = `${options.sourceType || 'GENERAL'}:${options.sourceId || ''}:${options.defaultTemplateKey || ''}:${options.draftId || ''}:${Date.now()}`;
    openKeyRef.current = key;
    appliedDefaultTplRef.current = false;

    setMinimized(false);
    setModuleApiName(options.moduleApiName || 'general');
    setSourceType(options.sourceType || (options.sourceId ? 'INVOICE' : 'GENERAL'));
    setSourceId(options.sourceId || null);
    setCustomModuleId(options.customModuleId || null);
    setRecordLabel(options.recordLabel || null);
    setDraftId(options.draftId || null);

    const initialTo = options.defaultToEmails?.length
      ? options.defaultToEmails
      : options.defaultRecipientEmail
        ? [options.defaultRecipientEmail]
        : [];
    setToEmails(Array.from(new Set(initialTo.map((e) => e.trim()).filter(Boolean))));
    const initialCc = options.defaultCcEmails || [];
    setCcEmails(initialCc);
    setBccEmails([]);
    setShowCc(initialCc.length > 0);
    setShowBcc(false);
    setSubject(options.defaultSubject || '');
    setBodyHtml(options.defaultBodyHtml || '');
    setBodyText('');
    setAttachments([]);
    setSelectedTemplate(null);
    setLastSavedLabel(null);
    setPendingTemplateReplace(null);
    setUnresolvedConfirmOpen(false);
    setPendingScheduledIso(null);
  }, [
    open,
    options.moduleApiName,
    options.sourceType,
    options.sourceId,
    options.customModuleId,
    options.recordLabel,
    options.draftId,
    options.defaultRecipientEmail,
    options.defaultSubject,
    options.defaultBodyHtml,
    options.defaultTemplateKey,
    options.defaultToEmails,
    options.defaultCcEmails,
  ]);

  // Fetch compose context whenever (open, moduleApiName, sourceType, sourceId) changes
  const fetchContext = React.useCallback(async () => {
    if (!open || !token || !companyId) return;
    setLoadingContext(true);
    try {
      const qs = new URLSearchParams();
      if (moduleApiName) qs.set('moduleApiName', moduleApiName);
      if (sourceType) qs.set('sourceType', sourceType);
      if (sourceId) qs.set('sourceId', sourceId);

      const [ctxRes, draftsRes] = await Promise.all([
        fetch(`/api/v1/communications/compose/context?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
        }),
        fetch(`/api/v1/communications/drafts?status=DRAFT`, {
          headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
        }),
      ]);

      const ctxJson = await ctxRes.json().catch(() => ({}));
      const draftsJson = await draftsRes.json().catch(() => ({}));

      if (ctxRes.ok && ctxJson?.data) {
        const payload = ctxJson.data as ComposeContextPayload;
        setContextData(payload);
        if (payload.recordLabel) setRecordLabel(payload.recordLabel);

        setFromEmail((prev) => prev || payload.senderAccounts?.[0]?.email || '');

        if (payload.recipientEmail) {
          setToEmails((prev) =>
            prev.length === 0 ? [payload.recipientEmail as string] : prev
          );
        }

        // Auto-apply defaultTemplateKey once on open if supplied (e.g. Email Invoice)
        if (
          options.defaultTemplateKey &&
          !appliedDefaultTplRef.current &&
          !options.defaultBodyHtml
        ) {
          appliedDefaultTplRef.current = true;
          const matched = payload.templates?.find(
            (t) => t.templateKey === options.defaultTemplateKey
          );
          if (matched) {
            await resolveAndApplyTemplate(matched, {
              mod: payload.moduleApiName,
              st: payload.sourceType,
              sid: sourceId,
              silent: true,
            });
          }
        }
      }
      if (draftsRes.ok && Array.isArray(draftsJson?.data)) {
        setDrafts(draftsJson.data);
      }
    } catch {
      // preserve UI cleanly if transient error
    } finally {
      setLoadingContext(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token, companyId, moduleApiName, sourceType, sourceId]);

  React.useEffect(() => {
    fetchContext();
  }, [fetchContext]);

  // Searchable records loader for Global Compose optional context selector
  React.useEffect(() => {
    if (!open || !token || !companyId || entrySource !== 'global') return;
    if (!sourceType || sourceType === 'GENERAL') {
      setRecordOptions([]);
      return;
    }
    let cancelled = false;
    setLoadingRecords(true);
    const qs = new URLSearchParams({ sourceType });
    if (customModuleId) qs.set('moduleId', customModuleId);

    fetch(`/api/v1/notifications/records-search?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
    })
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return;
        const rows = Array.isArray(j?.data) ? j.data : [];
        setRecordOptions(
          rows.map((row: { id: string; label: string }) => ({
            value: String(row.id),
            label: String(row.label),
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setRecordOptions([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRecords(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, token, companyId, entrySource, sourceType, customModuleId]);

  const resolveAndApplyTemplate = async (
    tpl: ComposeTemplateItem,
    override?: { mod?: string; st?: string; sid?: string | null; silent?: boolean }
  ) => {
    try {
      const res = await fetch('/api/v1/communications/compose/resolve-template', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify({
          templateId: tpl.id,
          templateSource: tpl.source,
          templateKey: tpl.templateKey,
          moduleApiName: override?.mod ?? moduleApiName,
          sourceType: override?.st ?? sourceType,
          sourceId: override?.sid !== undefined ? override.sid : sourceId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data) {
        throw new Error(json?.error?.message || 'Could not resolve template');
      }
      setSubject(json.data.subject || tpl.subject || '');
      const resolvedHtml = json.data.bodyHtml || tpl.bodyHtml || '';
      setBodyHtml(resolvedHtml);
      setBodyText(json.data.bodyText || '');
      editorRef.current?.setContent(resolvedHtml);
      setSelectedTemplate({
        id: tpl.id,
        source: tpl.source,
        templateKey: tpl.templateKey || null,
        name: tpl.name,
      });
      if (json.data.recipientEmail) {
        setToEmails((prev) =>
          prev.length === 0 ? [json.data.recipientEmail] : prev
        );
      }
      if (!override?.silent) {
        notifySuccess(`Loaded template "${tpl.name}"`);
      }
    } catch (err) {
      if (!override?.silent) {
        notifyError(err instanceof Error ? err.message : 'Failed to load template.');
      }
    }
  };

  const handleTemplateSelectClick = (tpl: ComposeTemplateItem) => {
    setTemplatePickerOpen(false);
    const hasTypedSubject = Boolean(subject.trim());
    const cleanText = bodyText.trim() || bodyHtml.replace(/<[^>]+>/g, '').trim();
    if (hasTypedSubject || cleanText) {
      setPendingTemplateReplace(tpl);
      return;
    }
    void resolveAndApplyTemplate(tpl);
  };

  const uploadAttachmentFile = async (file: File, inline = false): Promise<EmailAttachmentItem | null> => {
    if (file.size > MAX_ATTACHMENT_MB * 1024 * 1024) {
      notifyError(`"${file.name}" exceeds the ${MAX_ATTACHMENT_MB} MB attachment limit.`);
      return null;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/v1/communications/attachments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Company-Id': companyId,
      },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        inline,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.data) {
      throw new Error(json?.error?.message || `Failed to upload ${file.name}`);
    }
    return json.data as EmailAttachmentItem;
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const list = Array.from(files || []);
    if (list.length === 0) return;
    setUploadingFiles(true);
    try {
      const uploaded: EmailAttachmentItem[] = [];
      for (const file of list) {
        const item = await uploadAttachmentFile(file, false);
        if (item) uploaded.push(item);
      }
      if (uploaded.length > 0) {
        setAttachments((prev) => [...prev, ...uploaded]);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Attachment upload failed.');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleInlineImageUpload = async (file: File): Promise<string | null> => {
    try {
      const saved = await uploadAttachmentFile(file, true);
      return saved?.url || null;
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Image upload failed.');
      return null;
    }
  };

  const handleAddDriveLink = () => {
    const url = driveFileUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      notifyError('Please enter a valid Google Drive URL starting with https://');
      return;
    }
    const name = driveFileName.trim() || 'Google Drive Document';
    const item: EmailAttachmentItem = {
      id: `drive_${Date.now()}`,
      name,
      mimeType: 'application/vnd.google-apps.file',
      size: 0,
      url,
      isExternalLink: true,
    };
    setAttachments((prev) => [...prev, item]);
    editorRef.current?.insertHtml(
      `<p><a href="${url.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">📎 ${name}</a></p>`
    );
    setDriveFileName('');
    setDriveFileUrl('');
    setDriveOpen(false);
    notifySuccess('Google Drive file attached to email.');
  };

  const handleInsertMergeToken = (tokenText: string) => {
    const normalizedKey = tokenText.replace(/^\$\{|\}$|^\{\{|\}\}$/g, '').trim().toLowerCase();
    const resolvedVal =
      contextData?.resolvedValues?.[normalizedKey] ||
      contextData?.resolvedValues?.[normalizedKey.split('.').slice(1).join('.')];
    if (resolvedVal) {
      editorRef.current?.insertText(resolvedVal);
    } else {
      editorRef.current?.insertText(tokenText);
    }
    setMergePickerOpen(false);
  };

  const handleInsertSignature = (sig: EmailSignatureItem) => {
    const lines = [
      '<p>Best regards,<br/>',
      sig.signer_name ? `<strong>${sig.signer_name}</strong>` : `<strong>${sig.title}</strong>`,
      sig.signer_designation ? `<br/>${sig.signer_designation}` : '',
      '</p>',
    ];
    if (sig.image_data && /^(https?:|data:image\/)/i.test(sig.image_data)) {
      lines.push(`<p><img src="${sig.image_data}" alt="${sig.title}" style="max-height:56px;" /></p>`);
    }
    editorRef.current?.insertHtml(lines.join(''));
    setMergePickerOpen(false);
  };

  const handleInsertPaymentButton = () => {
    const url = contextData?.resolvedValues?.['invoice.payment_url'] || '${Invoice.payment_url}';
    editorRef.current?.insertHtml(
      `<p style="margin:14px 0;"><a href="${url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-weight:600;font-size:14px;padding:10px 20px;border-radius:8px;text-decoration:none;">View Invoice &amp; Pay</a></p>`
    );
    setMergePickerOpen(false);
  };

  const handleSaveDraft = async () => {
    if (!token || !companyId) return;
    setSavingDraft(true);
    try {
      const currentHtml = editorRef.current?.getHtml() ?? bodyHtml;
      const currentText = editorRef.current?.getText() ?? bodyText;
      const payload = {
        moduleApiName,
        sourceType: sourceType === 'GENERAL' ? null : sourceType,
        sourceId: sourceId || null,
        fromEmail: fromEmail || null,
        toEmails,
        ccEmails,
        bccEmails,
        subject,
        bodyHtml: currentHtml,
        bodyText: currentText,
        templateId: selectedTemplate?.id || null,
        templateSource: selectedTemplate?.source || null,
        attachments,
      };
      const url = draftId
        ? `/api/v1/communications/drafts/${encodeURIComponent(draftId)}`
        : '/api/v1/communications/drafts';
      const method = draftId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data) {
        throw new Error(json?.error?.message || 'Failed to save draft.');
      }
      setDraftId(json.data.id);
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastSavedLabel(`Saved ${timeStr}`);
      notifySuccess('Draft saved');
      void fetchContext();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleLoadDraft = (d: EmailDraftRow) => {
    setDraftId(d.id);
    if (d.module_api_name) setModuleApiName(d.module_api_name);
    if (d.source_type) setSourceType(d.source_type);
    if (d.source_id !== undefined) setSourceId(d.source_id || null);
    if (d.from_email) setFromEmail(d.from_email);
    setToEmails(Array.isArray(d.to_emails) ? d.to_emails : []);
    const loadedCc = Array.isArray(d.cc_emails) ? d.cc_emails : [];
    const loadedBcc = Array.isArray(d.bcc_emails) ? d.bcc_emails : [];
    setCcEmails(loadedCc);
    setBccEmails(loadedBcc);
    setShowCc(loadedCc.length > 0);
    setShowBcc(loadedBcc.length > 0);
    setSubject(d.subject || '');
    const loadedHtml = d.body_html || '';
    setBodyHtml(loadedHtml);
    setBodyText(d.body_text || '');
    editorRef.current?.setContent(loadedHtml);
    setAttachments(
      Array.isArray(d.attachments)
        ? d.attachments
        : Array.isArray(d.attachments_json)
          ? d.attachments_json
          : []
    );
    setLastSavedLabel('Draft loaded');
  };

  const handleDiscardDraft = async () => {
    if (draftId) {
      await fetch(`/api/v1/communications/drafts/${encodeURIComponent(draftId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      }).catch(() => {});
    }
    setDraftId(null);
    setSubject('');
    setBodyHtml('');
    setBodyText('');
    setAttachments([]);
    onCloseRef.current();
  };

  const currentHtmlForValidation = editorRef.current?.getHtml() ?? bodyHtml;
  const unresolvedTokens = React.useMemo(
    () => extractUnresolvedTokens(`${subject}\n${bodyHtml}`),
    [subject, bodyHtml]
  );

  const performSend = async (scheduledAtIso?: string | null, forceUnresolved = false) => {
    if (toEmails.length === 0) {
      notifyError('Please add at least one valid recipient email address.');
      return;
    }
    const invalidRecipient = [...toEmails, ...ccEmails, ...bccEmails].find((em) =>
      Boolean(validateComposerEmail(em))
    );
    if (invalidRecipient) {
      notifyError(`Invalid email address: ${invalidRecipient}`);
      return;
    }

    const htmlPayload = editorRef.current?.getHtml() ?? currentHtmlForValidation;
    const textPayload = editorRef.current?.getText() ?? bodyText;
    const cleanText = textPayload.trim() || htmlPayload.replace(/<[^>]+>/g, '').trim();
    if (!cleanText && !subject.trim()) {
      notifyError('Please enter a subject or message before sending.');
      return;
    }

    const activeUnresolved = extractUnresolvedTokens(`${subject}\n${htmlPayload}`);
    if (activeUnresolved.length > 0 && !forceUnresolved) {
      setPendingScheduledIso(scheduledAtIso || null);
      setUnresolvedConfirmOpen(true);
      return;
    }

    setSending(true);
    try {
      const selectedSender = contextData?.senderAccounts?.find((s) => s.email === fromEmail);
      const res = await fetch('/api/v1/communications/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
        body: JSON.stringify({
          channel: 'EMAIL',
          recipient: toEmails[0],
          to: toEmails,
          recipientName: contextData?.recipientName || options.defaultRecipientName || '',
          fromEmail: fromEmail || null,
          fromName: selectedSender?.name || '',
          cc: ccEmails,
          bcc: bccEmails,
          inReplyTo: options.inReplyTo || null,
          subject: subject.trim() || '(No Subject)',
          bodyText: textPayload,
          bodyHtml: htmlPayload,
          templateKey: selectedTemplate?.templateKey || null,
          templateId: selectedTemplate?.id || null,
          templateSource: selectedTemplate?.source || null,
          draftId: draftId || null,
          scheduledAt: scheduledAtIso || null,
          attachments,
          moduleApiName,
          sourceType: sourceType === 'GENERAL' ? null : sourceType,
          sourceId: sourceId || null,
          customerId: options.customerId || contextData?.customerId || null,
          resolvedSnapshot: selectedTemplate
            ? {
                templateId: selectedTemplate.id || null,
                templateSource: selectedTemplate.source || null,
                templateKey: selectedTemplate.templateKey || null,
                templateName: selectedTemplate.name || null,
                moduleApiName,
                subject: subject.trim(),
                unresolvedTokens: activeUnresolved,
                resolvedAt: new Date().toISOString(),
              }
            : null,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to send email.');
      }

      if (scheduledAtIso) {
        notifySuccess('Email scheduled for delivery');
      } else if (json.emailSent || json?.data?.status === 'DELIVERED' || json?.data?.status === 'SENT') {
        notifySuccess(`Email sent to ${toEmails.join(', ')}`);
      } else {
        notifyError(json.emailError || 'Email logged, delivery failed or queued.');
      }

      const detail: EmailComposeSentDetail = {
        sourceType,
        sourceId,
        dispatch: json.data,
      };
      notifyEmailSent(detail);
      optionsOnSentRef.current?.(detail);
      onSentRef.current?.(detail);
      onCloseRef.current();
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to dispatch email.');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  const moduleSelectOptions: ComboboxOption[] = [
    ...MODULE_CONTEXT_OPTIONS.map((m) => ({
      value: m.value,
      label: m.label,
    })),
    ...(contextData?.customModules || []).map((cm) => ({
      value: `custom:${cm.id}:${cm.api_name}`,
      label: cm.label_plural || cm.label_singular,
      hint: 'Custom module',
    })),
  ];

  const activeModuleSelectValue =
    sourceType === 'CUSTOM_RECORD' && customModuleId
      ? `custom:${customModuleId}:${moduleApiName}`
      : moduleApiName;

  const handleGlobalModuleChange = (val: string | undefined) => {
    if (!val) return;
    setSourceId(null);
    setRecordLabel(null);
    if (val.startsWith('custom:')) {
      const [, cmId, apiName] = val.split(':');
      setCustomModuleId(cmId);
      setModuleApiName(apiName || 'custom_records');
      setSourceType('CUSTOM_RECORD');
    } else {
      const matched = MODULE_CONTEXT_OPTIONS.find((m) => m.value === val);
      setCustomModuleId(null);
      setModuleApiName(val);
      setSourceType(matched?.sourceType || 'GENERAL');
    }
  };

  const filteredTemplates = (contextData?.templates || []).filter((tpl) => {
    if (!templateSearch.trim()) return true;
    const q = templateSearch.toLowerCase();
    return (
      tpl.name.toLowerCase().includes(q) ||
      (tpl.subject || '').toLowerCase().includes(q) ||
      (tpl.description || '').toLowerCase().includes(q)
    );
  });

  // Compact docked minimized pill
  if (minimized) {
    return (
      <div
        role="region"
        aria-label="Minimized email composer"
        className="fixed right-5 bottom-4 z-[65] flex w-80 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-slate-900 shadow-lg"
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Send className="h-4 w-4 shrink-0 text-blue-600" />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900">
              {subject.trim() || 'New Email'}
            </div>
            <div className="truncate text-[11px] text-slate-500">
              {toEmails.length > 0 ? toEmails.join(', ') : 'Draft in progress'}
            </div>
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Restore email composer"
            onClick={() => setMinimized(false)}
            className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close email composer"
            onClick={() => onCloseRef.current()}
            className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const panelSizeClass = maximized
    ? 'inset-3 sm:inset-5 md:inset-8'
    : 'inset-0 sm:inset-auto sm:right-6 sm:bottom-0 sm:w-[min(860px,calc(100vw-3rem))] sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-t-2xl sm:rounded-b-none';

  return (
    <>
      {/* Subtle Light Backdrop when maximized or mobile */}
      <div
        className={`fixed inset-0 z-[60] bg-slate-900/20 backdrop-blur-[1px] transition-opacity ${
          maximized ? 'block' : 'block sm:hidden'
        }`}
        onClick={() => (maximized ? setMaximized(false) : undefined)}
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label="New Email"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer?.files?.length) {
            void handleFilesSelected(e.dataTransfer.files);
          }
        }}
        className={`fixed z-[65] flex flex-col overflow-hidden border border-slate-200 bg-white text-slate-900 shadow-2xl ${panelSizeClass} ${
          maximized ? 'rounded-2xl' : ''
        }`}
      >
        {/* Top Window Header */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
              <Send className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-[14px] font-semibold tracking-tight text-slate-900">New Email</h2>
            {recordLabel && sourceType !== 'GENERAL' && (
              <span className="hidden truncate rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-block">
                {recordLabel}
              </span>
            )}
            {lastSavedLabel && (
              <span className="text-[11px] text-slate-400">{lastSavedLabel}</span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {drafts.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="mr-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Drafts ({drafts.length})
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 bg-white">
                  {drafts.map((d) => (
                    <DropdownMenuItem
                      key={d.id}
                      onSelect={() => handleLoadDraft(d)}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span className="truncate text-xs font-medium text-slate-800">
                        {d.subject?.trim() || '(No Subject)'}
                      </span>
                      <span className="truncate text-[11px] text-slate-500">
                        {Array.isArray(d.to_emails) && d.to_emails.length > 0
                          ? d.to_emails.join(', ')
                          : 'No recipients'}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <button
              type="button"
              aria-label="Minimize email composer"
              onClick={() => setMinimized(true)}
              className="hidden h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 sm:grid"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={maximized ? 'Restore size' : 'Maximize email composer'}
              onClick={() => setMaximized((v) => !v)}
              className="hidden h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 sm:grid"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Close email composer"
              onClick={() => onCloseRef.current()}
              className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Optional Module & Record Context Selector in Global Compose */}
        {entrySource === 'global' && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/40 px-4 py-1.5 text-xs">
            <span className="text-[11px] font-medium text-slate-500">Context</span>
            <div className="w-48">
              <Combobox
                size="sm"
                options={moduleSelectOptions}
                value={activeModuleSelectValue}
                onValueChange={handleGlobalModuleChange}
                searchPlaceholder="Select module…"
              />
            </div>
            {sourceType && sourceType !== 'GENERAL' && (
              <div className="min-w-[210px] flex-1 sm:max-w-xs">
                <Combobox
                  size="sm"
                  options={recordOptions}
                  value={sourceId || ''}
                  onValueChange={(val) => setSourceId(val || null)}
                  placeholder={loadingRecords ? 'Loading records…' : 'Link specific record (optional)…'}
                  searchPlaceholder="Search records…"
                  emptyText="No matching records."
                />
              </div>
            )}
          </div>
        )}

        {/* Section A: From, To (multi-chip), CC, BCC */}
        <div className="divide-y divide-slate-100 border-b border-slate-200 px-4">
          {/* From */}
          <div className="flex items-center gap-3 py-1.5">
            <label htmlFor="compose-from-select" className="w-14 shrink-0 text-xs font-medium text-slate-500">
              From
            </label>
            <select
              id="compose-from-select"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              className="h-7 flex-1 cursor-pointer bg-transparent text-[13px] text-slate-800 outline-none"
            >
              {(contextData?.senderAccounts || []).length === 0 ? (
                <option value="">Default Company Email</option>
              ) : (
                contextData?.senderAccounts.map((acc) => (
                  <option key={acc.email} value={acc.email}>
                    {acc.label}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* To + CC/BCC collapse toggle */}
          <div className="flex items-start gap-3 py-1.5">
            <span className="mt-1.5 w-14 shrink-0 text-xs font-medium text-slate-500">To</span>
            <div className="min-w-0 flex-1 [&_label]:sr-only [&_[role=group]]:min-h-8 [&_[role=group]]:border-0 [&_[role=group]]:bg-transparent [&_[role=group]]:p-0 [&_[role=group]]:shadow-none [&_[role=group]]:ring-0">
              <TagInput
                label="To recipients"
                value={toEmails}
                onChange={setToEmails}
                validate={validateComposerEmail}
                normalize={(s) => s.trim().toLowerCase()}
                suggestions={contextData?.recipientSuggestions || []}
                placeholder="Add recipients…"
              />
            </div>
            <div className="mt-1 flex shrink-0 items-center gap-2 text-xs font-medium text-slate-500">
              {!showCc && (
                <button
                  type="button"
                  onClick={() => setShowCc(true)}
                  className="hover:text-blue-600"
                >
                  CC
                </button>
              )}
              {!showBcc && (
                <button
                  type="button"
                  onClick={() => setShowBcc(true)}
                  className="hover:text-blue-600"
                >
                  BCC
                </button>
              )}
            </div>
          </div>

          {/* CC (collapsed by default) */}
          {showCc && (
            <div className="flex items-start gap-3 py-1.5">
              <span className="mt-1.5 w-14 shrink-0 text-xs font-medium text-slate-500">CC</span>
              <div className="min-w-0 flex-1 [&_label]:sr-only [&_[role=group]]:min-h-8 [&_[role=group]]:border-0 [&_[role=group]]:bg-transparent [&_[role=group]]:p-0 [&_[role=group]]:shadow-none [&_[role=group]]:ring-0">
                <TagInput
                  label="CC recipients"
                  value={ccEmails}
                  onChange={setCcEmails}
                  validate={validateComposerEmail}
                  normalize={(s) => s.trim().toLowerCase()}
                  suggestions={contextData?.recipientSuggestions || []}
                  placeholder="Add CC recipients…"
                />
              </div>
              <button
                type="button"
                aria-label="Hide CC"
                onClick={() => {
                  setCcEmails([]);
                  setShowCc(false);
                }}
                className="mt-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* BCC (collapsed by default) */}
          {showBcc && (
            <div className="flex items-start gap-3 py-1.5">
              <span className="mt-1.5 w-14 shrink-0 text-xs font-medium text-slate-500">BCC</span>
              <div className="min-w-0 flex-1 [&_label]:sr-only [&_[role=group]]:min-h-8 [&_[role=group]]:border-0 [&_[role=group]]:bg-transparent [&_[role=group]]:p-0 [&_[role=group]]:shadow-none [&_[role=group]]:ring-0">
                <TagInput
                  label="BCC recipients"
                  value={bccEmails}
                  onChange={setBccEmails}
                  validate={validateComposerEmail}
                  normalize={(s) => s.trim().toLowerCase()}
                  suggestions={contextData?.recipientSuggestions || []}
                  placeholder="Add BCC recipients…"
                />
              </div>
              <button
                type="button"
                aria-label="Hide BCC"
                onClick={() => {
                  setBccEmails([]);
                  setShowBcc(false);
                }}
                className="mt-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Section B (top): Subject + Use template link */}
          <div className="flex items-center gap-3 py-1.5">
            <label htmlFor="compose-subject-input" className="w-14 shrink-0 text-xs font-medium text-slate-500">
              Subject
            </label>
            <input
              id="compose-subject-input"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Write a clear subject line…"
              className="h-7 min-w-0 flex-1 bg-transparent text-[13.5px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
            />

            {/* Optional Use template Popover */}
            <Popover open={templatePickerOpen} onOpenChange={setTemplatePickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>{selectedTemplate?.name ? 'Change template' : 'Use template'}</span>
                  <ChevronDown className="h-3 w-3 opacity-75" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 bg-white p-2.5 text-slate-900">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={templateSearch}
                      onChange={(e) => setTemplateSearch(e.target.value)}
                      placeholder="Search email templates…"
                      className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>

                  <div className="max-h-60 space-y-1 overflow-y-auto">
                    {loadingContext ? (
                      <div className="py-4 text-center text-xs text-slate-400">
                        Loading templates…
                      </div>
                    ) : filteredTemplates.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-400">
                        No templates found for this module.
                      </div>
                    ) : (
                      filteredTemplates.map((tpl) => (
                        <button
                          key={`${tpl.source}:${tpl.id}`}
                          type="button"
                          onClick={() => handleTemplateSelectClick(tpl)}
                          className={`flex w-full flex-col items-start rounded-md px-2.5 py-2 text-left transition-colors hover:bg-blue-50/70 ${
                            selectedTemplate?.id === tpl.id ? 'bg-blue-50 ring-1 ring-inset ring-blue-200' : ''
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-slate-800">
                              {tpl.name}
                            </span>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-500">
                              {tpl.moduleApiName}
                            </span>
                          </div>
                          {tpl.subject && (
                            <span className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                              {tpl.subject}
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Unresolved placeholder warning */}
        {unresolvedTokens.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-1.5 text-xs text-amber-800">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Unresolved merge fields:{' '}
                <strong className="font-medium">{unresolvedTokens.slice(0, 4).join(', ')}</strong>
                {unresolvedTokens.length > 4 ? ` (+${unresolvedTokens.length - 4} more)` : ''}
              </span>
            </div>
          </div>
        )}

        {/* Section B (main): Rich-Text Editor + Drag & Drop Overlay + Attachment Chips */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-2.5">
          {dragOver && (
            <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-blue-400 bg-blue-50/90 text-xs font-semibold text-blue-700">
              Drop files here to attach to email
            </div>
          )}

          <EmailRichTextEditor
            ref={editorRef}
            value={bodyHtml}
            minHeight={maximized ? 360 : 215}
            maxHeight={maximized ? 520 : 340}
            onUploadInlineImage={handleInlineImageUpload}
            onChange={(html, text) => {
              setBodyHtml(html);
              setBodyText(text);
            }}
          />

          {/* Attachment Previews Strip */}
          {attachments.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                >
                  <Paperclip className="h-3 w-3 shrink-0 text-slate-400" />
                  <a
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="max-w-[180px] truncate font-medium hover:text-blue-600 hover:underline"
                    title={att.name}
                  >
                    {att.name}
                  </a>
                  <span className="text-[11px] text-slate-400">
                    ({att.isExternalLink ? 'Drive' : formatEmailAttachmentSize(att.size)})
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() =>
                      setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section C: Compact Bottom Action Bar */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {/* Hidden Local Attachment File Picker */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={uploadingFiles}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 disabled:opacity-50"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span>{uploadingFiles ? 'Uploading…' : 'Attach file'}</span>
            </button>

            {/* Add from Google Drive */}
            <Popover open={driveOpen} onOpenChange={setDriveOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Add from Drive</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 bg-white p-3 text-slate-900">
                <div className="space-y-2 text-xs">
                  <div className="font-semibold text-slate-800">Attach from Google Drive</div>
                  <input
                    type="text"
                    value={driveFileName}
                    onChange={(e) => setDriveFileName(e.target.value)}
                    placeholder="Document title (e.g. Signed Contract.pdf)"
                    className="h-8 w-full rounded border border-slate-200 px-2.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="url"
                    value={driveFileUrl}
                    onChange={(e) => setDriveFileUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="h-8 w-full rounded border border-slate-200 px-2.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <div className="flex justify-end gap-1.5 pt-1">
                    <Button size="sm" variant="ghost" onClick={() => setDriveOpen(false)}>
                      Cancel
                    </Button>
                    <Button size="sm" variant="primary" onClick={handleAddDriveLink}>
                      Attach Link
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* Insert Merge Field / Signature / Payment Link */}
            <Popover open={mergePickerOpen} onOpenChange={setMergePickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Insert Field</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 bg-white p-2.5 text-slate-900">
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={mergeSearch}
                      onChange={(e) => setMergeSearch(e.target.value)}
                      placeholder="Filter merge fields…"
                      className="w-full bg-transparent text-xs focus:outline-none"
                    />
                  </div>

                  {/* Quick Content Insertions: Payment Link & Signatures */}
                  <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-2">
                    {moduleApiName === 'invoices' && (
                      <button
                        type="button"
                        onClick={handleInsertPaymentButton}
                        className="flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                      >
                        <Link2 className="h-3 w-3" /> Payment Button
                      </button>
                    )}
                    {(contextData?.signatures || []).slice(0, 2).map((sig) => (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => handleInsertSignature(sig)}
                        className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                      >
                        <PenTool className="h-3 w-3" /> {sig.title || 'Signature'}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {(contextData?.mergeFieldGroups || []).map((grp, idx) => {
                      const matching = grp.tokens.filter((t) => {
                        if (!mergeSearch.trim()) return true;
                        const q = mergeSearch.toLowerCase();
                        return t.label.toLowerCase().includes(q) || t.token.toLowerCase().includes(q);
                      });
                      if (matching.length === 0) return null;
                      return (
                        <div key={grp.group || grp.moduleLabel || idx}>
                          <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            {grp.group || grp.moduleLabel || 'Fields'}
                          </div>
                          <div className="space-y-0.5">
                            {matching.map((tok) => (
                              <button
                                key={tok.token}
                                type="button"
                                onClick={() => handleInsertMergeToken(tok.token)}
                                className="flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-slate-100"
                              >
                                <span className="truncate text-xs text-slate-700">{tok.label}</span>
                                <code className="ml-2 shrink-0 text-[10px] text-blue-600">{tok.token}</code>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* Preview Dialog Trigger */}
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
          </div>

          {/* Right Group: Save/Discard Draft + Unified Send / Schedule Split Control */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardDraft}
              aria-label="Discard draft"
              title="Discard draft"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={savingDraft}
              onClick={handleSaveDraft}
              className="flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingDraft ? 'Saving…' : 'Save draft'}</span>
            </button>

            {/* Grouped Send + Schedule Send Control */}
            <Popover open={scheduleOpen} onOpenChange={setScheduleOpen}>
              <PopoverAnchor asChild>
                <div className="inline-flex items-center overflow-hidden rounded-lg bg-blue-600 text-white shadow-sm">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void performSend(null, false)}
                    className="flex h-8 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{sending ? 'Sending…' : 'Send'}</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Schedule send"
                    title="Schedule send"
                    disabled={sending}
                    onClick={() => setScheduleOpen(true)}
                    className="grid h-8 w-7 cursor-pointer place-items-center border-l border-blue-500/70 transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="More send options"
                        disabled={sending}
                        className="grid h-8 w-7 cursor-pointer place-items-center border-l border-blue-500/70 transition-colors hover:bg-blue-700 disabled:opacity-60"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52 bg-white">
                      <DropdownMenuItem onSelect={() => void performSend(null, false)}>
                        <Send className="mr-2 h-3.5 w-3.5" /> Send now
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setScheduleOpen(true)}>
                        <CalendarClock className="mr-2 h-3.5 w-3.5" /> Schedule send…
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={handleSaveDraft}>
                        <Save className="mr-2 h-3.5 w-3.5" /> Save to drafts
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </PopoverAnchor>

              <PopoverContent align="end" className="w-72 bg-white p-3 text-slate-900">
                <div className="space-y-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />
                    <span>Schedule Delivery</span>
                  </div>
                  <DateTimePicker
                    mode="datetime"
                    value={scheduleDate}
                    onValueChange={setScheduleDate}
                    minDate={new Date()}
                    size="sm"
                  />
                  <div className="flex justify-end gap-1.5 pt-1">
                    <Button size="sm" variant="ghost" onClick={() => setScheduleOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!scheduleDate || sending}
                      onClick={() => {
                        if (!scheduleDate) return;
                        setScheduleOpen(false);
                        void performSend(scheduleDate.toISOString(), false);
                      }}
                    >
                      Confirm Schedule
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </footer>
      </section>

      {/* Template Overwrite Confirmation Dialog */}
      <Dialog
        open={Boolean(pendingTemplateReplace)}
        onOpenChange={(v) => {
          if (!v) setPendingTemplateReplace(null);
        }}
      >
        <DialogContent
          title="Replace current email content?"
          description={`Applying "${pendingTemplateReplace?.name || ''}" will replace the current subject and message body. Recipients, CC/BCC, and attachments will be preserved.`}
          size="sm"
          className="bg-white text-slate-900"
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPendingTemplateReplace(null)}>
              Keep Current
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const tpl = pendingTemplateReplace;
                setPendingTemplateReplace(null);
                if (tpl) void resolveAndApplyTemplate(tpl);
              }}
            >
              Replace Content
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Unresolved Merge Fields Confirmation Dialog */}
      <Dialog open={unresolvedConfirmOpen} onOpenChange={setUnresolvedConfirmOpen}>
        <DialogContent
          title="Unresolved placeholders detected"
          description="Some merge fields still appear as raw placeholders because matching record fields were empty or missing. Review them before sending, or send anyway."
          size="sm"
          className="bg-white text-slate-900"
        >
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
            {unresolvedTokens.join(', ')}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setUnresolvedConfirmOpen(false)}>
              Review Email
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const iso = pendingScheduledIso;
                setUnresolvedConfirmOpen(false);
                void performSend(iso, true);
              }}
            >
              Send Anyway
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Email Live Preview Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent
          title="Email Preview"
          description="Rendered preview of how this email will appear in the recipient's inbox."
          size="lg"
          className="bg-white text-slate-900"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5 text-xs text-slate-600">
                <div>
                  <span className="font-medium text-slate-500">From:</span>{' '}
                  {fromEmail || 'Default sender'}
                </div>
                <div>
                  <span className="font-medium text-slate-500">To:</span>{' '}
                  {toEmails.length > 0 ? toEmails.join(', ') : '(None)'}
                </div>
                {ccEmails.length > 0 && (
                  <div>
                    <span className="font-medium text-slate-500">CC:</span> {ccEmails.join(', ')}
                  </div>
                )}
                <div>
                  <span className="font-medium text-slate-500">Subject:</span>{' '}
                  <strong className="text-slate-900">{subject.trim() || '(No Subject)'}</strong>
                </div>
              </div>

              <Tabs
                value={previewDevice}
                onValueChange={(v) => setPreviewDevice(v as 'desktop' | 'mobile')}
              >
                <TabsList>
                  <TabsTrigger value="desktop">Desktop</TabsTrigger>
                  <TabsTrigger value="mobile">Mobile</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-100 p-4">
              <div
                className={`overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 text-[14px] leading-relaxed text-slate-900 shadow-sm ${
                  previewDevice === 'mobile' ? 'w-[360px]' : 'w-full'
                } max-h-[55vh]`}
              >
                <div
                  dangerouslySetInnerHTML={{
                    __html: bodyHtml || '<p class="text-slate-400">No message content yet.</p>',
                  }}
                />
                {attachments.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Attachments ({attachments.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {attachments.map((a) => (
                        <span
                          key={a.id}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Global host mounted in App.tsx so any navigation trigger or record detail panel
 * can open the Universal Email Composer via `openEmailCompose(options)`.
 */
export function UniversalEmailComposerHost({
  token,
  companyId,
  initialOptions,
}: {
  token: string;
  companyId: string;
  initialOptions?: OpenEmailComposeOptions;
}) {
  const [open, setOpen] = React.useState(Boolean(initialOptions));
  const [composeOptions, setComposeOptions] = React.useState<OpenEmailComposeOptions>(initialOptions || {});

  React.useEffect(() => {
    if (initialOptions) {
      setComposeOptions(initialOptions);
      setOpen(true);
    }
  }, [initialOptions]);

  React.useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<OpenEmailComposeOptions>;
      setComposeOptions(custom.detail || {});
      setOpen(true);
    };
    window.addEventListener(OPEN_EMAIL_COMPOSE_EVENT, handler);
    return () => window.removeEventListener(OPEN_EMAIL_COMPOSE_EVENT, handler);
  }, []);

  if (!token || !companyId) return null;

  return (
    <UniversalEmailCompose
      open={open}
      token={token}
      companyId={companyId}
      options={composeOptions}
      onClose={() => setOpen(false)}
    />
  );
}
