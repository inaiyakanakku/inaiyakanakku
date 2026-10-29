export interface ButtonThemeOptions {
  saveTheme: string;
  saveCustomHex?: string;
  cancelTheme: string;
  cancelCustomHex?: string;
}

export const SAVE_BUTTON_PRESETS = [
  { id: 'primary', name: 'Brand Primary', bg: 'var(--primary)', hover: 'var(--primary)', text: 'var(--primary-foreground)', border: 'transparent' },
  { id: 'emerald', name: 'Emerald Success', bg: '#059669', hover: '#047857', text: '#ffffff', border: 'transparent' },
  { id: 'indigo', name: 'Cyber Indigo', bg: '#4f46e5', hover: '#4338ca', text: '#ffffff', border: 'transparent' },
  { id: 'purple', name: 'Royal Amethyst', bg: '#7c3aed', hover: '#6d28d9', text: '#ffffff', border: 'transparent' },
  { id: 'navy', name: 'Deep Navy', bg: '#1e3a8a', hover: '#1e40af', text: '#ffffff', border: 'transparent' },
  { id: 'obsidian', name: 'Obsidian Slate', bg: '#0f172a', hover: '#1e293b', text: '#ffffff', border: 'transparent' },
  { id: 'rose', name: 'Rose Quartz', bg: '#e11d48', hover: '#be123c', text: '#ffffff', border: 'transparent' },
  { id: 'custom', name: 'Custom Accent', bg: '#4f46e5', hover: '#4338ca', text: '#ffffff', border: 'transparent' },
];

export const CANCEL_BUTTON_PRESETS = [
  { id: 'outline_neutral', name: 'Subtle Slate Outline', bg: 'transparent', hover: 'rgba(0,0,0,0.05)', text: 'var(--foreground)', border: 'var(--border)' },
  { id: 'tint_matching', name: 'Matching Hue Tint', bg: 'rgba(79, 70, 229, 0.08)', hover: 'rgba(79, 70, 229, 0.15)', text: 'var(--primary)', border: 'rgba(79, 70, 229, 0.25)' },
  { id: 'neutral_solid', name: 'Muted Soft Fill', bg: 'var(--muted)', hover: 'var(--accent)', text: 'var(--foreground)', border: 'transparent' },
  { id: 'ghost_minimal', name: 'Ghost Minimal', bg: 'transparent', hover: 'var(--accent)', text: 'var(--muted-foreground)', border: 'transparent' },
  { id: 'custom', name: 'Custom Outline', bg: 'transparent', hover: 'rgba(0,0,0,0.05)', text: 'var(--foreground)', border: 'var(--border)' },
];

export function applyButtonThemes(opts?: Partial<ButtonThemeOptions>) {
  if (typeof document === 'undefined') return;

  const getStorageItem = (key: string) => {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch {
      return null;
    }
    return null;
  };

  const saveTheme = opts?.saveTheme || getStorageItem('app-save-btn-theme') || 'primary';
  const saveCustom = opts?.saveCustomHex || getStorageItem('app-save-btn-custom') || '#4f46e5';
  const cancelTheme = opts?.cancelTheme || getStorageItem('app-cancel-btn-theme') || 'outline_neutral';
  const cancelCustom = opts?.cancelCustomHex || getStorageItem('app-cancel-btn-custom') || '#e2e8f0';

  const root = document.documentElement;

  // 1. Resolve Save Button Styling
  let saveBg = 'var(--primary)';
  let saveHover = 'var(--primary)';
  let saveText = 'var(--primary-foreground)';
  let saveBorder = 'transparent';

  if (saveTheme === 'custom') {
    saveBg = saveCustom;
    saveHover = saveCustom;
    saveText = '#ffffff';
  } else {
    const found = SAVE_BUTTON_PRESETS.find((p) => p.id === saveTheme);
    if (found) {
      saveBg = found.bg;
      saveHover = found.hover;
      saveText = found.text;
      saveBorder = found.border;
    }
  }

  root.style.setProperty('--btn-save-bg', saveBg);
  root.style.setProperty('--btn-save-hover', saveHover);
  root.style.setProperty('--btn-save-text', saveText);
  root.style.setProperty('--btn-save-border', saveBorder);

  // 2. Resolve Cancel Button Styling
  let cancelBg = 'transparent';
  let cancelHover = 'rgba(0,0,0,0.05)';
  let cancelText = 'var(--foreground)';
  let cancelBorder = 'var(--border)';

  if (cancelTheme === 'custom') {
    cancelBorder = cancelCustom;
  } else if (cancelTheme === 'tint_matching') {
    // derive tint from saveBg
    cancelBg = `${saveBg}15`; // 8% alpha in hex
    cancelHover = `${saveBg}25`;
    cancelText = saveBg.startsWith('#') ? saveBg : 'var(--primary)';
    cancelBorder = `${saveBg}40`;
  } else {
    const found = CANCEL_BUTTON_PRESETS.find((p) => p.id === cancelTheme);
    if (found) {
      cancelBg = found.bg;
      cancelHover = found.hover;
      cancelText = found.text;
      cancelBorder = found.border;
    }
  }

  root.style.setProperty('--btn-cancel-bg', cancelBg);
  root.style.setProperty('--btn-cancel-hover', cancelHover);
  root.style.setProperty('--btn-cancel-text', cancelText);
  root.style.setProperty('--btn-cancel-border', cancelBorder);
}

export interface FreezeScreenThemeOptions {
  colorPreset: string;
  colorHex?: string;
  opacity: number;
  blur: string;
}

export const FREEZE_COLOR_PRESETS = [
  { id: 'obsidian', name: 'Obsidian Black', hex: '#000000', desc: 'Classic high focus dark blocker' },
  { id: 'slate', name: 'Charcoal Slate', hex: '#0f172a', desc: 'Modern software dark neutral' },
  { id: 'navy', name: 'Midnight Navy', hex: '#0a192f', desc: 'Enterprise deep indigo tone' },
  { id: 'primary', name: 'Brand Hue Tint', hex: 'var(--primary)', desc: 'Matched to current brand accent' },
  { id: 'frosted', name: 'Frosted Light', hex: '#ffffff', desc: 'High-key frosted white overlay' },
  { id: 'custom', name: 'Custom Hex', hex: '#000000', desc: 'Custom corporate color' },
];

export const FREEZE_BLUR_PRESETS = [
  { id: 'none', name: 'None (0px)', value: '0px' },
  { id: 'subtle', name: 'Subtle (2px)', value: '2px' },
  { id: 'medium', name: 'Balanced (4px)', value: '4px' },
  { id: 'strong', name: 'Strong (8px)', value: '8px' },
  { id: 'glass', name: 'Frosted (14px)', value: '14px' },
];

export function hexToRgba(hex: string, opacity: number): string {
  if (!hex) return `rgba(0, 0, 0, ${opacity})`;
  if (hex.startsWith('var(')) {
    return `color-mix(in srgb, ${hex} ${Math.round(opacity * 100)}%, transparent)`;
  }
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  if (clean.length === 6) {
    const num = parseInt(clean, 16);
    if (!isNaN(num)) {
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    }
  }
  return `rgba(0, 0, 0, ${opacity})`;
}

export function applyFreezeScreenTheme(opts?: Partial<FreezeScreenThemeOptions>) {
  if (typeof document === 'undefined') return;

  const getStorageItem = (key: string) => {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch {
      return null;
    }
    return null;
  };

  const colorPreset = opts?.colorPreset || getStorageItem('app-freeze-preset') || 'obsidian';
  const customHex = opts?.colorHex || getStorageItem('app-freeze-color') || '#000000';
  const opacity = typeof opts?.opacity === 'number'
    ? opts.opacity
    : parseFloat(getStorageItem('app-freeze-opacity') || '0.45');
  const blurPreset = opts?.blur || getStorageItem('app-freeze-blur') || 'medium';

  // 1. Resolve base color
  let baseColor = '#000000';
  if (colorPreset === 'custom') {
    baseColor = customHex;
  } else if (colorPreset === 'primary') {
    baseColor = 'var(--primary)';
  } else {
    const found = FREEZE_COLOR_PRESETS.find((p) => p.id === colorPreset);
    if (found) baseColor = found.hex;
  }

  // 2. Resolve blur
  const blurVal = FREEZE_BLUR_PRESETS.find((b) => b.id === blurPreset)?.value || '4px';

  // 3. Compute overlay RGBA
  const overlayBg = hexToRgba(baseColor, opacity);

  const root = document.documentElement;
  root.style.setProperty('--freeze-base-color', baseColor);
  root.style.setProperty('--freeze-opacity', opacity.toString());
  root.style.setProperty('--freeze-blur', blurVal);
  root.style.setProperty('--freeze-overlay-bg', overlayBg);
}

