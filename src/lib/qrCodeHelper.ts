import QRCode from 'qrcode';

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

