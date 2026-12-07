export type EmailStatus =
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

export function getEmailStatusBadgeClass(status: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'CLICKED':
      return 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-900';
    case 'OPENED':
    case 'READ':
      return 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900';
    case 'RECEIVED':
      return 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-900';
    case 'DELIVERED':
      return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900';
    case 'SENT':
      return 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900';
    case 'QUEUED':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900';
    case 'SOFT_BOUNCED':
      return 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-900';
    case 'HARD_BOUNCED':
    case 'BOUNCED':
    case 'FAILED':
    default:
      return 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900';
  }
}

export function formatEmailStatusLabel(status: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'SOFT_BOUNCED':
      return 'Soft Bounced';
    case 'HARD_BOUNCED':
      return 'Hard Bounced';
    case 'RECEIVED':
      return 'Received';
    case 'CLICKED':
      return 'Clicked';
    case 'OPENED':
      return 'Opened';
    case 'DELIVERED':
      return 'Delivered';
    case 'SENT':
      return 'Sent';
    case 'QUEUED':
      return 'Queued';
    case 'BOUNCED':
      return 'Bounced';
    case 'FAILED':
      return 'Failed';
    default:
      return status || 'Sent';
  }
}

export function isEmailFailedOrBounced(status: string): boolean {
  const s = String(status || '').toUpperCase();
  return s === 'FAILED' || s === 'SOFT_BOUNCED' || s === 'HARD_BOUNCED' || s === 'BOUNCED';
}
