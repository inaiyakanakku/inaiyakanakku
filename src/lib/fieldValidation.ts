export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function validateEmailValue(value: unknown, required = false): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return required ? 'Email address is required.' : null;
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePhoneValue(value: unknown, required = false): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return required ? 'Phone number is required.' : null;
  }
  if (/[a-zA-Z]/.test(trimmed)) {
    return 'Phone number cannot contain letters.';
  }
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits && /^0+$/.test(digits)) {
    return 'Phone number cannot be all zeros.';
  }
  if (digits.length < 7 || digits.length > 15) {
    return 'Please enter a valid phone number (7 to 15 digits).';
  }
  return null;
}

export function validateGstinValue(value: unknown, required = false): string | null {
  const trimmed = String(value ?? '').trim().toUpperCase();
  if (!trimmed) {
    return required ? 'GSTIN is required.' : null;
  }
  if (trimmed.length !== 15) {
    return 'GSTIN must be exactly 15 characters.';
  }
  if (!GSTIN_REGEX.test(trimmed)) {
    return 'Invalid GSTIN format (e.g. 33AAACA1234A1Z5).';
  }
  return null;
}

export function validateUrlValue(value: unknown, required = false): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return required ? 'URL is required.' : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'URL must start with http:// or https://.';
    }
    return null;
  } catch {
    return 'Please enter a valid URL (e.g. https://example.com).';
  }
}

export function validateIsoDateValue(
  value: unknown,
  { required = false, label = 'Date' }: { required?: boolean; label?: string } = {}
): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return required ? `${label} is required.` : null;
  }
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return `${label} must be in YYYY-MM-DD format.`;
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() + 1 !== m || dt.getDate() !== d) {
    return `${label} is not a valid calendar date.`;
  }
  return null;
}

export function validateMinLengthValue(
  value: unknown,
  minLength: number,
  label: string
): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return `${label} is required.`;
  }
  if (trimmed.length < minLength) {
    return `${label} must be at least ${minLength} characters.`;
  }
  return null;
}

export function validateNumberValue(
  value: unknown,
  {
    required = false,
    min,
    max,
    positiveOnly = false,
    label = 'Value',
  }: { required?: boolean; min?: number; max?: number; positiveOnly?: boolean; label?: string } = {}
): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return required ? `${label} is required.` : null;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return `${label} must be a valid number.`;
  }
  if (positiveOnly && num <= 0) {
    return `${label} must be greater than 0.`;
  }
  if (min !== undefined && num < min) {
    return `${label} must be at least ${min}.`;
  }
  if (max !== undefined && num > max) {
    return `${label} cannot exceed ${max}.`;
  }
  return null;
}
