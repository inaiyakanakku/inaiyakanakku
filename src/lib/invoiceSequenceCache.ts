export interface CachedInvoiceSequence {
  prefix: string;
  nextNumber: number;
  paddingWidth: number;
}

export function formatSequenceNumber(nextNumber: number, paddingWidth: number): string {
  const width = Math.max(1, Number(paddingWidth) || 4);
  const num = Math.max(1, Number(nextNumber) || 1);
  return String(num).padStart(width, '0');
}

export function readCachedInvoiceSequence(companyId?: string | null): CachedInvoiceSequence | null {
  if (!companyId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`billing_invoice_seq_${companyId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.prefix !== 'string') return null;
    return {
      prefix: parsed.prefix,
      nextNumber: Math.max(1, Number(parsed.nextNumber) || 1),
      paddingWidth: Math.max(1, Number(parsed.paddingWidth) || 4),
    };
  } catch {
    return null;
  }
}

export function writeCachedInvoiceSequence(
  companyId: string | null | undefined,
  seq: {
    prefix?: string | null;
    next_number?: number | string;
    nextNumber?: number;
    padding_width?: number | string;
    paddingWidth?: number;
  } | null | undefined
): CachedInvoiceSequence | null {
  if (!companyId || !seq) return null;
  const normalized: CachedInvoiceSequence = {
    prefix: String(seq.prefix ?? 'INV-'),
    nextNumber: Math.max(1, Number(seq.next_number ?? seq.nextNumber ?? 1) || 1),
    paddingWidth: Math.max(1, Number(seq.padding_width ?? seq.paddingWidth ?? 4) || 4),
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`billing_invoice_seq_${companyId}`, JSON.stringify(normalized));
    } catch {
      // ignore storage quota errors
    }
  }
  return normalized;
}
