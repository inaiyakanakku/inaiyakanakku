import { validateGSTIN } from './gst.js';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmailInput(value, { required = false } = {}) {
  const trimmed = String(value ?? '').trim().toLowerCase();
  if (!trimmed) {
    return required ? { valid: false, error: 'Email address is required.' } : { valid: true, value: null };
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  return { valid: true, value: trimmed };
}

export function validatePhoneInput(value, { required = false } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return required ? { valid: false, error: 'Phone number is required.' } : { valid: true, value: null };
  }
  if (/[a-zA-Z]/.test(raw)) {
    return { valid: false, error: 'Phone number cannot contain letters.' };
  }
  const normalized = raw.replace(/[^0-9+]/g, '');
  const digits = normalized.replace(/[^0-9]/g, '');
  if (digits && /^0+$/.test(digits)) {
    return { valid: false, error: 'Phone number cannot be all zeros.' };
  }
  if (digits.length < 7 || digits.length > 15) {
    return { valid: false, error: 'Please enter a valid phone number (7 to 15 digits).' };
  }
  return { valid: true, value: normalized };
}

export function validateOptionalGstinInput(value, { required = false } = {}) {
  const trimmed = String(value ?? '').trim().toUpperCase();
  if (!trimmed) {
    return required ? { valid: false, error: 'GSTIN is required.' } : { valid: true, value: null };
  }
  const check = validateGSTIN(trimmed);
  if (!check.valid) {
    return { valid: false, error: check.error };
  }
  return { valid: true, value: check.gstin };
}

export function validateUrlInput(value, { required = false } = {}) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return required ? { valid: false, error: 'URL is required.' } : { valid: true, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL must start with http:// or https://.' };
    }
    return { valid: true, value: trimmed };
  } catch {
    return { valid: false, error: 'Please enter a valid URL starting with http:// or https://.' };
  }
}
