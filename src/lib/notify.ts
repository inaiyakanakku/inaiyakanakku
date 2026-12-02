// Unified Notification Dispatcher for Billing Application
// Dispatches custom window events listened to by the global Toast Container in App.tsx

export type NotificationType = 'success' | 'error' | 'info' | 'warning';

export interface NotificationPayload {
  id?: string;
  message: string;
  description?: string;
  type: NotificationType;
  duration?: number;
}

/**
 * Sanitizes technical stack traces, database exceptions, and unhandled code errors into
 * warm, reassuring, customer-friendly messages with recovery guidance.
 */
export function sanitizeErrorMessage(rawMessage: string, rawDesc?: string): { message: string; description?: string } {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return {
      message: 'Sorry for the inconvenience!',
      description: rawDesc || 'Something went sideways on our end. Please try again in a moment.',
    };
  }

  const trimmed = rawMessage.trim();

  // Specifically detect payload/413 size limits or Request Entity Too Large
  if (/entity too large|payload too large|413|Unexpected token 'R'|Request En/i.test(trimmed)) {
    return {
      message: 'Template Content Too Large',
      description:
        rawDesc ||
        'The template content or embedded images exceeded size limits. Large images have been automatically compressed. Please try saving again.',
    };
  }

  // Pattern matching raw internal errors, stack dumps, or technical strings
  const isTechnicalError =
    /TypeError|ReferenceError|SyntaxError|Unhandled|Babel|failed to fetch|networkerror|cannot read propert|is not a function|internal server error|500|502|503|504|econnrefused|pglite|postgres|duplicate key|violates foreign key|constraint|token < in JSON|JSON\.parse|is not valid JSON|Unexpected token/i.test(
      trimmed
    );

  if (isTechnicalError) {
    return {
      message: 'Sorry for the inconvenience!',
      description:
        rawDesc ||
        'We hit a brief bump completing that request. Please try again in a moment or refresh.',
    };
  }

  // Friendly human readable business/validation errors:
  return {
    message: trimmed,
    description: rawDesc,
  };
}

let lastDispatchedKey = '';
let lastDispatchedAt = 0;

export function notify(payload: NotificationPayload) {
  if (typeof window !== 'undefined') {
    const dedupKey = `${payload.type}::${payload.message}::${payload.description || ''}`;
    const now = Date.now();
    if (dedupKey === lastDispatchedKey && now - lastDispatchedAt < 1500) {
      return;
    }
    lastDispatchedKey = dedupKey;
    lastDispatchedAt = now;

    const detail: NotificationPayload = {
      id: payload.id || `notif-${now}-${Math.random().toString(36).slice(2, 7)}`,
      message: payload.message,
      description: payload.description,
      type: payload.type,
      duration: payload.duration ?? (payload.type === 'error' ? 4500 : 3500),
    };
    window.dispatchEvent(new CustomEvent('billing:notify', { detail }));
  }
}

export function notifySuccess(message: string, description?: string, duration?: number) {
  notify({ message, description, type: 'success', duration });
}

export function notifyError(message: string, description?: string, duration?: number) {
  const sanitized = sanitizeErrorMessage(message, description);
  notify({ message: sanitized.message, description: sanitized.description, type: 'error', duration });
}

export function notifyWarning(message: string, description?: string, duration = 4500) {
  notify({ message, description, type: 'warning', duration });
}
