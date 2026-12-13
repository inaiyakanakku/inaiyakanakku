import type { EmailRecordSourceType } from '@/components/common/RecordEmailsPanel';

export type EmailComposeModule =
  | 'general'
  | 'invoices'
  | 'customers'
  | 'vendors'
  | 'orders'
  | 'quotations'
  | 'payments'
  | 'custom_records';

export interface EmailAttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
  inline?: boolean;
  isExternalLink?: boolean;
  storage?: string;
}

export interface EmailComposeSentDetail {
  sourceType?: EmailRecordSourceType | 'GENERAL' | string | null;
  sourceId?: string | null;
  dispatch?: Record<string, unknown>;
}

export interface OpenEmailComposeOptions {
  /** 'global' (optional context picker) or 'record' (pre-bound to record detail page) */
  entrySource?: 'global' | 'record';
  moduleApiName?: EmailComposeModule | string;
  sourceType?: EmailRecordSourceType | 'GENERAL' | null;
  sourceId?: string | null;
  customModuleId?: string | null;
  customerId?: string | null;
  recordLabel?: string | null;
  defaultRecipientEmail?: string;
  defaultRecipientName?: string;
  defaultToEmails?: string[];
  defaultCcEmails?: string[];
  defaultSubject?: string;
  defaultBodyHtml?: string;
  defaultTemplateKey?: string;
  inReplyTo?: string | null;
  draftId?: string | null;
  onSent?: (detail: EmailComposeSentDetail) => void;
}

export const OPEN_EMAIL_COMPOSE_EVENT = 'app:open-email-compose';
export const EMAIL_SENT_EVENT = 'app:email-compose-sent';

export function openEmailCompose(options: OpenEmailComposeOptions = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenEmailComposeOptions>(OPEN_EMAIL_COMPOSE_EVENT, { detail: options }));
}

export function notifyEmailSent(detail: EmailComposeSentDetail = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<EmailComposeSentDetail>(EMAIL_SENT_EVENT, { detail }));
}

export const EMAIL_ADDRESS_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateComposerEmail(value: string): string | undefined {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean) return 'Email address is required.';
  if (!EMAIL_ADDRESS_REGEX.test(clean)) return 'Enter a valid email address.';
  return undefined;
}

export function extractUnresolvedTokens(textOrHtml: string): string[] {
  const input = String(textOrHtml || '');
  const found = new Set<string>();
  const dollarMatches = input.match(/\$\{\s*[A-Za-z0-9_.-]+\s*\}/g) || [];
  const braceMatches = input.match(/\{\{\s*[A-Za-z0-9_.-]+\s*\}\}/g) || [];
  for (const m of [...dollarMatches, ...braceMatches]) {
    found.add(m.trim());
  }
  return Array.from(found);
}

export function formatEmailAttachmentSize(bytes?: number): string {
  const n = Number(bytes || 0);
  if (!n || Number.isNaN(n)) return 'Link';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const MODULE_CONTEXT_OPTIONS: Array<{
  value: EmailComposeModule;
  sourceType: EmailRecordSourceType | 'GENERAL';
  label: string;
}> = [
  { value: 'general', sourceType: 'GENERAL', label: 'Blank / General Email' },
  { value: 'invoices', sourceType: 'INVOICE', label: 'Invoices' },
  { value: 'customers', sourceType: 'CUSTOMER', label: 'Customers' },
  { value: 'quotations', sourceType: 'QUOTATION', label: 'Quotations' },
  { value: 'orders', sourceType: 'ORDER', label: 'Orders' },
  { value: 'payments', sourceType: 'PAYMENT', label: 'Payments' },
  { value: 'vendors', sourceType: 'VENDOR', label: 'Vendors' },
];
