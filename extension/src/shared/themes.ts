export type ThemePresetId =
  | 'emerald'
  | 'graphite'
  | 'terracotta'
  | 'sandalwood'
  | 'sage'
  | 'burgundy'
  | 'sapphire'
  | 'plum'
  | 'indigo'
  | 'cyan'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'obsidian';

export type DisplayMode = 'light' | 'dark';

export interface ThemePresetMeta {
  id: ThemePresetId;
  name: string;
  badge: string;
  lightPrimary: string;
  darkPrimary: string;
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  { id: 'emerald', name: 'Emerald Wealth', badge: 'Default', lightPrimary: '#047857', darkPrimary: '#10B981' },
  { id: 'graphite', name: 'Graphite Studio', badge: 'Editorial', lightPrimary: '#18181B', darkPrimary: '#F4F4F5' },
  { id: 'terracotta', name: 'Terracotta Silk', badge: 'Cozy', lightPrimary: '#B84A27', darkPrimary: '#E87A54' },
  { id: 'sandalwood', name: 'Royal Sandalwood', badge: 'Rich', lightPrimary: '#8B5A2B', darkPrimary: '#E0A96D' },
  { id: 'sage', name: 'Sage Meadow', badge: 'Calm', lightPrimary: '#4D7C5B', darkPrimary: '#74B487' },
  { id: 'burgundy', name: 'Velvet Burgundy', badge: 'Regal', lightPrimary: '#88294B', darkPrimary: '#E27396' },
  { id: 'sapphire', name: 'Aegean Sapphire', badge: 'Classic', lightPrimary: '#1D5B9B', darkPrimary: '#60A5FA' },
  { id: 'plum', name: 'Spiced Plum', badge: 'Plush', lightPrimary: '#703A6B', darkPrimary: '#D68FD0' },
  { id: 'indigo', name: 'Cyber Indigo', badge: 'Classic', lightPrimary: '#4F46E5', darkPrimary: '#818CF8' },
  { id: 'cyan', name: 'Ocean Cyan', badge: 'Fresh', lightPrimary: '#0891B2', darkPrimary: '#22D3EE' },
  { id: 'amber', name: 'Sunset Amber', badge: 'Warm', lightPrimary: '#D97706', darkPrimary: '#FBBF24' },
  { id: 'violet', name: 'Royal Amethyst', badge: 'Creative', lightPrimary: '#7C3AED', darkPrimary: '#A78BFA' },
  { id: 'rose', name: 'Rose Quartz', badge: 'Bold', lightPrimary: '#E11D48', darkPrimary: '#FB7185' },
  { id: 'obsidian', name: 'Midnight Obsidian', badge: 'Minimal', lightPrimary: '#09090B', darkPrimary: '#FAFAFA' },
];

export interface ThemePalette {
  isDark: boolean;
  primary: string;
  primaryFg: string;
  primarySoft: string;
  bg: string;
  card: string;
  inputBg: string;
  border: string;
  divider: string;
  text: string;
  muted: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
}

const LIGHT_ACCENTS: Record<ThemePresetId, Partial<ThemePalette> & { primary: string; primaryFg: string; primarySoft: string; bg: string; border: string }> = {
  emerald: { primary: '#047857', primaryFg: '#FFFFFF', primarySoft: '#DCFCE7', bg: '#F4F8F6', border: '#DFEAE4' },
  graphite: { primary: '#18181B', primaryFg: '#FFFFFF', primarySoft: '#F4F4F5', bg: '#FFFFFF', border: '#E4E4E7' },
  terracotta: { primary: '#B84A27', primaryFg: '#FFFFFF', primarySoft: '#FBE7DD', bg: '#FAF5F0', card: '#FFFDFB', inputBg: '#FFFDFB', border: '#EBDAD0', divider: '#F2E6DE', text: '#291A14', muted: '#7A6258' },
  sandalwood: { primary: '#8B5A2B', primaryFg: '#FFFFFF', primarySoft: '#F4E8D6', bg: '#F9F5EE', card: '#FFFDF9', inputBg: '#FFFDF9', border: '#E8DEC9', divider: '#EFE7DA', text: '#261C14', muted: '#786858' },
  sage: { primary: '#4D7C5B', primaryFg: '#FFFFFF', primarySoft: '#E3EFE6', bg: '#F4F7F4', card: '#FCFDFC', inputBg: '#FCFDFC', border: '#D6E4DA', divider: '#E6EFE8', text: '#1B2A20', muted: '#5D7264' },
  burgundy: { primary: '#88294B', primaryFg: '#FFFFFF', primarySoft: '#F6E2E8', bg: '#FAF4F6', card: '#FFFDFD', inputBg: '#FFFDFD', border: '#EBD4DC', divider: '#F3E4E9', text: '#2B151D', muted: '#7B5B66' },
  sapphire: { primary: '#1D5B9B', primaryFg: '#FFFFFF', primarySoft: '#DFECFA', bg: '#F4F7FB', card: '#FCFDFF', inputBg: '#FCFDFF', border: '#D4E1F0', divider: '#E5EEF8', text: '#142336', muted: '#596C84' },
  plum: { primary: '#703A6B', primaryFg: '#FFFFFF', primarySoft: '#F2E5F1', bg: '#FAF6FA', card: '#FFFDFF', inputBg: '#FFFDFF', border: '#E8D9E7', divider: '#F1E6F0', text: '#281827', muted: '#765D74' },
  indigo: { primary: '#4F46E5', primaryFg: '#FFFFFF', primarySoft: '#E0E7FF', bg: '#F5F7FF', border: '#E0E7FF' },
  cyan: { primary: '#0891B2', primaryFg: '#FFFFFF', primarySoft: '#CFFAFE', bg: '#F4FAFC', border: '#D7ECF2' },
  amber: { primary: '#D97706', primaryFg: '#FFFFFF', primarySoft: '#FEF3C7', bg: '#FFFBF4', border: '#F2E4CE' },
  violet: { primary: '#7C3AED', primaryFg: '#FFFFFF', primarySoft: '#EDE9FE', bg: '#F8F6FF', border: '#E5DDFB' },
  rose: { primary: '#E11D48', primaryFg: '#FFFFFF', primarySoft: '#FFE4E6', bg: '#FFF6F7', border: '#F6DCE0' },
  obsidian: { primary: '#09090B', primaryFg: '#FFFFFF', primarySoft: '#F1F5F9', bg: '#F8FAFC', border: '#E2E8F0' },
};

const DARK_ACCENTS: Record<ThemePresetId, Partial<ThemePalette> & { primary: string; primaryFg: string; primarySoft: string; bg: string; card: string; border: string }> = {
  emerald: { primary: '#10B981', primaryFg: '#06281E', primarySoft: '#0F2E24', bg: '#0F1117', card: '#161922', border: '#262C3A' },
  graphite: { primary: '#F4F4F5', primaryFg: '#09090B', primarySoft: '#27272A', bg: '#0B0C0E', card: '#131518', border: '#27272A' },
  terracotta: { primary: '#E87A54', primaryFg: '#260F08', primarySoft: '#331B14', bg: '#140F0D', card: '#1D1512', inputBg: '#261C18', border: '#382822', text: '#F7EFEA', muted: '#B59E94' },
  sandalwood: { primary: '#E0A96D', primaryFg: '#241709', primarySoft: '#302417', bg: '#12100D', card: '#1B1713', inputBg: '#241F1A', border: '#362D23', text: '#F6F1EA', muted: '#B3A494' },
  sage: { primary: '#74B487', primaryFg: '#0E2014', primarySoft: '#1F2E24', bg: '#0E1410', card: '#151E18', inputBg: '#1C2720', border: '#2A3D30', text: '#EDF5EF', muted: '#9AB2A1' },
  burgundy: { primary: '#E27396', primaryFg: '#2B0C16', primarySoft: '#321D25', bg: '#140D10', card: '#1E1418', inputBg: '#271A1F', border: '#422731', text: '#F8EEF1', muted: '#BA9AA5' },
  sapphire: { primary: '#60A5FA', primaryFg: '#0C1E36', primarySoft: '#1B293D', bg: '#0D1219', card: '#141B26', inputBg: '#1B2433', border: '#273852', text: '#EFF5FC', muted: '#99ADC7' },
  plum: { primary: '#D68FD0', primaryFg: '#271225', primarySoft: '#301E2F', bg: '#140F14', card: '#1E161E', inputBg: '#271D27', border: '#3E2B3E', text: '#F7EFF7', muted: '#B69CB4' },
  indigo: { primary: '#818CF8', primaryFg: '#0F172A', primarySoft: '#1E1B4B', bg: '#0F1117', card: '#161922', border: '#272B3B' },
  cyan: { primary: '#22D3EE', primaryFg: '#082F49', primarySoft: '#0E2D38', bg: '#0D1217', card: '#131A22', border: '#233140' },
  amber: { primary: '#FBBF24', primaryFg: '#1C1404', primarySoft: '#2D210B', bg: '#11100C', card: '#191712', border: '#2F2A20' },
  violet: { primary: '#A78BFA', primaryFg: '#1E1033', primarySoft: '#24183E', bg: '#100F17', card: '#171522', border: '#2B273C' },
  rose: { primary: '#FB7185', primaryFg: '#2C0A12', primarySoft: '#35141D', bg: '#120E11', card: '#1B1418', border: '#33242B' },
  obsidian: { primary: '#FAFAFA', primaryFg: '#09090B', primarySoft: '#27272A', bg: '#09090B', card: '#121214', border: '#26262A' },
};

export function buildThemePalette(
  preset: ThemePresetId = 'emerald',
  mode: DisplayMode = 'light'
): ThemePalette {
  const safePreset: ThemePresetId = LIGHT_ACCENTS[preset] ? preset : 'emerald';
  if (mode === 'dark') {
    const d = DARK_ACCENTS[safePreset];
    return {
      isDark: true,
      primary: d.primary,
      primaryFg: d.primaryFg,
      primarySoft: d.primarySoft,
      bg: d.bg,
      card: d.card,
      inputBg: d.inputBg ?? '#1D212B',
      border: d.border,
      divider: d.border,
      text: d.text ?? '#F3F4F6',
      muted: d.muted ?? '#9CA3AF',
      danger: '#F87171',
      dangerSoft: '#3B181C',
      warning: '#FBBF24',
      warningSoft: '#382810',
      info: '#38BDF8',
      infoSoft: '#0E293B',
    };
  }
  const l = LIGHT_ACCENTS[safePreset];
  return {
    isDark: false,
    primary: l.primary,
    primaryFg: l.primaryFg,
    primarySoft: l.primarySoft,
    bg: l.bg,
    card: l.card ?? '#FFFFFF',
    inputBg: l.inputBg ?? '#FFFFFF',
    border: l.border,
    divider: l.divider ?? '#EEF4F1',
    text: l.text ?? '#11221C',
    muted: l.muted ?? '#5D7068',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    info: '#0284C7',
    infoSoft: '#E0F2FE',
  };
}

export function applyPaletteToRoot(palette: ThemePalette): void {
  const root = document.documentElement;
  root.style.setProperty('--bg', palette.bg);
  root.style.setProperty('--card', palette.card);
  root.style.setProperty('--input-bg', palette.inputBg);
  root.style.setProperty('--border', palette.border);
  root.style.setProperty('--divider', palette.divider);
  root.style.setProperty('--text', palette.text);
  root.style.setProperty('--muted', palette.muted);
  root.style.setProperty('--primary', palette.primary);
  root.style.setProperty('--primary-fg', palette.primaryFg);
  root.style.setProperty('--primary-soft', palette.primarySoft);
  root.style.setProperty('--danger', palette.danger);
  root.style.setProperty('--danger-soft', palette.dangerSoft);
  root.style.setProperty('--warning', palette.warning);
  root.style.setProperty('--warning-soft', palette.warningSoft);
  root.style.setProperty('--info', palette.info);
  root.style.setProperty('--info-soft', palette.infoSoft);
  root.dataset.themeMode = palette.isDark ? 'dark' : 'light';
}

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
