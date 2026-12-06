export const COLORS = {
  primary: '#047857',
  primaryLight: '#059669',
  primarySoft: '#DCFCE7',
  bg: '#F4F8F6',
  card: '#FFFFFF',
  border: '#DFEAE4',
  text: '#11221C',
  muted: '#5D7068',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
};

export function formatMoney(amount: number | string | null | undefined, currency = '₹'): string {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  const locale = currency === '₹' ? 'en-IN' : 'en-US';
  return `${currency}${safe.toLocaleString(locale, { maximumFractionDigits: 2 })}`;
}

export function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
