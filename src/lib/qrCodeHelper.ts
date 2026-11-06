import QRCode from 'qrcode';

export interface PaymentQrOptions {
  upiId?: string;
  payeeName?: string;
  amount?: number | string;
  note?: string;
  customUrl?: string;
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

  const params = new URLSearchParams();
  params.set('pa', upiId);
  if (options.payeeName && options.payeeName.trim()) {
    params.set('pn', options.payeeName.trim());
  }
  params.set('cu', 'INR');
  if (options.amount && Number(options.amount) > 0) {
    params.set('am', Number(options.amount).toFixed(2));
  }
  if (options.note && options.note.trim()) {
    params.set('tn', options.note.trim());
  }

  return `upi://pay?${params.toString()}`;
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

