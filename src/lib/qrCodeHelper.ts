import QRCode from 'qrcode';

export const SAMPLE_QR_PLACEHOLDER_URL = '/sample-payment-qr.png';
export const FALLBACK_QR_DATA_URL =
  'data:image/png;base64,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';

export interface PaymentQrOptions {
  upiId?: string;
  payeeName?: string;
  amount?: number | string;
  note?: string;
  customUrl?: string;
}

export interface UpiValidationResult {
  isValid: boolean;
  message: string;
  handle?: string;
  username?: string;
  pspName?: string;
}

export const COMMON_PSP_HANDLES: Record<string, string> = {
  okhdfcbank: 'Google Pay (HDFC Bank)',
  okaxis: 'Google Pay (Axis Bank)',
  oksbi: 'Google Pay (State Bank of India)',
  okicici: 'Google Pay (ICICI Bank)',
  paytm: 'Paytm Payments Bank',
  ybl: 'PhonePe (Yes Bank)',
  ibl: 'PhonePe (IndusInd Bank)',
  axl: 'PhonePe (Axis Bank)',
  upi: 'BHIM / NPCI UPI',
  postbank: 'India Post Payments Bank',
  federal: 'Federal Bank',
  barodampay: 'Bank of Baroda',
  sbi: 'State Bank of India',
  icici: 'ICICI Bank',
  hdfcbank: 'HDFC Bank',
  apl: 'Amazon Pay',
  airtel: 'Airtel Payments Bank',
  kotak: 'Kotak Mahindra Bank',
  indus: 'IndusInd Bank',
  pnb: 'Punjab National Bank',
  canara: 'Canara Bank',
  unionbank: 'Union Bank of India',
};

/**
 * Validates whether a given string is a syntactically valid NPCI UPI Virtual Payment Address (VPA).
 * Syntax: username@bankhandle
 */
export function validateUpiId(upiId: string): UpiValidationResult {
  const trimmed = (upiId || '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      message: 'UPI ID cannot be empty.',
    };
  }

  const atParts = trimmed.split('@');
  if (atParts.length !== 2) {
    if (atParts.length === 1 && /^\d{10}$/.test(trimmed)) {
      return {
        isValid: false,
        message: `10-digit mobile number detected. Please append your bank handle (e.g. ${trimmed}@upi or ${trimmed}@okhdfcbank).`,
      };
    }
    return {
      isValid: false,
      message: 'Invalid UPI ID format. UPI ID must be in format username@bankhandle (e.g. 9841788855@upi or merchant@okhdfcbank).',
    };
  }

  const [username, handle] = atParts;
  const usernameRegex = /^[a-zA-Z0-9.\-_]{2,256}$/;
  const handleRegex = /^[a-zA-Z0-9]{2,64}$/;

  if (!usernameRegex.test(username)) {
    return {
      isValid: false,
      message: 'Invalid UPI username. Only letters, numbers, dots, hyphens, and underscores are allowed.',
    };
  }

  if (!handleRegex.test(handle)) {
    return {
      isValid: false,
      message: 'Invalid bank handle after "@". Only letters and numbers are allowed.',
    };
  }

  const lowerHandle = handle.toLowerCase();
  const pspName = COMMON_PSP_HANDLES[lowerHandle] || `@${lowerHandle}`;

  return {
    isValid: true,
    message: `Valid UPI ID (${pspName})`,
    handle: lowerHandle,
    username,
    pspName,
  };
}

/**
 * Compiles a standard Indian NPCI UPI payment URI scheme:
 * upi://pay?pa=<upi_id>&pn=<payee_name>&cu=INR&am=<amount>&tn=<note>
 */
export function buildUpiUri(options: PaymentQrOptions): string {
  if (options.customUrl && options.customUrl.trim()) {
    return options.customUrl.trim();
  }

  const upiId = (options.upiId || '').trim();
  if (!upiId) return '';

  const parts = [`pa=${upiId}`];
  if (options.payeeName && options.payeeName.trim()) {
    parts.push(`pn=${encodeURIComponent(options.payeeName.trim())}`);
  }
  parts.push('cu=INR');
  if (options.amount !== undefined && options.amount !== null && !isNaN(Number(options.amount)) && Number(options.amount) > 0) {
    parts.push(`am=${Number(options.amount).toFixed(2)}`);
  }
  if (options.note && options.note.trim()) {
    parts.push(`tn=${encodeURIComponent(options.note.trim())}`);
  }

  return `upi://pay?${parts.join('&')}`;
}

/**
 * Generates a high-contrast, scannable QR Code PNG as a Data URL
 */
export async function generatePaymentQrCode(
  options: PaymentQrOptions,
  qrConfig?: QRCode.QRCodeToDataURLOptions
): Promise<{ dataUrl: string; rawPayload: string }> {
  const payload = buildUpiUri(options);
  if (!payload) {
    throw new Error('UPI ID or Payment URL is required to generate a QR Code.');
  }

  const defaultOpts: QRCode.QRCodeToDataURLOptions = {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 256,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
    ...qrConfig,
  };

  const dataUrl = await QRCode.toDataURL(payload, defaultOpts);
  return { dataUrl, rawPayload: payload };
}

