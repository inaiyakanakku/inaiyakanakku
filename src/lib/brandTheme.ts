import { useEffect, useState } from 'react';

export const BRAND_THEME_PRESETS = new Set([
  'indigo',
  'emerald',
  'amber',
  'terracotta',
  'sandalwood',
  'sage',
  'burgundy',
  'sapphire',
  'plum',
  'cyan',
  'violet',
  'rose',
  'obsidian',
  'graphite',
]);

const PRESET_HUES: Array<{ id: string; hue: number; color: [number, number, number] }> = [
  { id: 'indigo', hue: 238, color: [79, 70, 229] },
  { id: 'emerald', hue: 158, color: [5, 150, 105] },
  { id: 'amber', hue: 34, color: [217, 119, 6] },
  { id: 'terracotta', hue: 15, color: [184, 74, 39] },
  { id: 'sandalwood', hue: 29, color: [139, 90, 43] },
  { id: 'sage', hue: 138, color: [77, 124, 91] },
  { id: 'burgundy', hue: 339, color: [136, 41, 75] },
  { id: 'sapphire', hue: 210, color: [29, 91, 155] },
  { id: 'plum', hue: 306, color: [112, 58, 107] },
  { id: 'cyan', hue: 192, color: [8, 145, 178] },
  { id: 'violet', hue: 265, color: [124, 58, 237] },
  { id: 'rose', hue: 346, color: [225, 29, 72] },
  { id: 'obsidian', hue: 220, color: [24, 24, 27] },
  { id: 'graphite', hue: 220, color: [24, 24, 27] },
];

const THEME_META_COLORS: Record<string, { light: string; dark: string }> = {
  indigo: { light: '#4f46e5', dark: '#0f172a' },
  emerald: { light: '#059669', dark: '#0f1c16' },
  amber: { light: '#d97706', dark: '#1d1810' },
  terracotta: { light: '#b84a27', dark: '#140f0d' },
  sandalwood: { light: '#8b5a2b', dark: '#12100d' },
  sage: { light: '#4d7c5b', dark: '#0e1410' },
  burgundy: { light: '#88294b', dark: '#140d10' },
  sapphire: { light: '#1d5b9b', dark: '#0d1219' },
  plum: { light: '#703a6b', dark: '#140f14' },
  cyan: { light: '#0891b2', dark: '#0c1a1f' },
  violet: { light: '#7c3aed', dark: '#181324' },
  rose: { light: '#e11d48', dark: '#1f1016' },
  obsidian: { light: '#18181b', dark: '#09090b' },
  graphite: { light: '#ffffff', dark: '#0b0c0e' },
};

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  return [h * 360, s, max];
}

function hsvToRgb(hDeg: number, s: number, v: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const i = Math.floor(h) % 6;
  const f = h - Math.floor(h);
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  let r = 0;
  let g = 0;
  let b = 0;
  if (i === 0) [r, g, b] = [v, t, p];
  else if (i === 1) [r, g, b] = [q, v, p];
  else if (i === 2) [r, g, b] = [p, v, t];
  else if (i === 3) [r, g, b] = [p, q, v];
  else if (i === 4) [r, g, b] = [t, p, v];
  else [r, g, b] = [v, p, q];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function resolveNearestPresetForHex(customHex: string): string {
  const rgb = parseHexRgb(customHex);
  if (!rgb) return 'indigo';
  const [h, s, v] = rgbToHsv(rgb[0], rgb[1], rgb[2]);
  if (s < 0.16 || v < 0.16) return 'obsidian';

  let bestId = 'indigo';
  let bestDist = Infinity;
  for (const preset of PRESET_HUES) {
    if (preset.id === 'obsidian') continue;
    const rawDiff = Math.abs(h - preset.hue);
    const hueDist = Math.min(rawDiff, 360 - rawDiff);
    if (hueDist < bestDist) {
      bestDist = hueDist;
      bestId = preset.id;
    }
  }
  return bestId;
}

export function resolveEffectiveBrandPreset(themePreset?: string, customPrimary?: string): string {
  const norm = String(themePreset || 'emerald').trim().toLowerCase();
  if (BRAND_THEME_PRESETS.has(norm)) return norm;
  if (norm === 'custom' && customPrimary) return resolveNearestPresetForHex(customPrimary);
  return 'emerald';
}

const toAssetPreset = (preset: string): string => {
  if (preset === 'graphite') return 'obsidian';
  if (preset === 'terracotta' || preset === 'sandalwood') return 'amber';
  if (preset === 'sage') return 'emerald';
  if (preset === 'burgundy') return 'rose';
  if (preset === 'sapphire') return 'cyan';
  if (preset === 'plum') return 'violet';
  return preset;
};

export function getBrandLogoSrc(themePreset?: string, isDark = false, customPrimary?: string): string {
  const preset = toAssetPreset(resolveEffectiveBrandPreset(themePreset, customPrimary));
  const mode = isDark ? 'dark' : 'light';
  return `/themes/logo-${preset}-${mode}.png?v=7`;
}

export function getBrandIconSrc(themePreset?: string, isDark = false, customPrimary?: string): string {
  const preset = toAssetPreset(resolveEffectiveBrandPreset(themePreset, customPrimary));
  const mode = isDark ? 'dark' : 'light';
  return `/themes/icon-${preset}-${mode}.png?v=7`;
}

export function getBrandFaviconSrc(themePreset?: string, isDark = false, size: 16 | 32 = 32, customPrimary?: string): string {
  const preset = toAssetPreset(resolveEffectiveBrandPreset(themePreset, customPrimary));
  const mode = isDark ? 'dark' : 'light';
  return `/themes/favicon-${preset}-${mode}-${size}.png?v=7`;
}

// Dynamic client-side tint cache for arbitrary Custom Brand Colors
const customAssetCache = new Map<string, string>();

async function renderTintedAssetDataUrl(
  baseUrl: string,
  customHex: string,
  isDark: boolean,
  targetSize?: number
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const cacheKey = `${baseUrl}|${customHex.toLowerCase()}|${isDark ? 'd' : 'l'}|${targetSize || 'nat'}`;
  const cached = customAssetCache.get(cacheKey);
  if (cached) return cached;

  const targetRgb = parseHexRgb(customHex);
  if (!targetRgb) return null;
  const [targetHue, targetSat] = rgbToHsv(targetRgb[0], targetRgb[1], targetRgb[2]);

  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = targetSize || img.naturalWidth || 512;
        const h = targetSize || img.naturalHeight || 512;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const isMonochrome = targetSat < 0.14;

        for (let idx = 0; idx < d.length; idx += 4) {
          const a = d[idx + 3];
          if (a === 0) continue;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const [hue, sat, val] = rgbToHsv(r, g, b);

          // Target original emerald green primary channel (hue 75..178)
          if (sat > 0.18 && hue >= 75 && hue <= 178) {
            const newS = isMonochrome ? sat * 0.12 : Math.min(1, Math.max(0.25, sat * (0.45 + 0.55 * targetSat)));
            const newH = isMonochrome ? hue : (targetHue + (hue - 136) * 0.35 + 360) % 360;
            const [nr, ng, nb] = hsvToRgb(newH, newS, val);
            d[idx] = nr;
            d[idx + 1] = ng;
            d[idx + 2] = nb;
          }
        }
        ctx.putImageData(imgData, 0, 0);
        const url = canvas.toDataURL('image/png');
        customAssetCache.set(cacheKey, url);
        resolve(url);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = baseUrl;
  });
}

function upsertHeadLink(selector: string, attrs: Record<string, string>) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

function upsertHeadMeta(selector: string, attrs: Record<string, string>) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

let syncSeq = 0;

/**
 * Keeps browser tab favicon (title image), apple-touch-icon, og:image, and theme-color
 * synchronized with the active theme preset, light/dark display mode, or custom hex color.
 */
export async function syncDocumentThemeBranding({
  theme = 'light',
  themePreset = 'emerald',
  customPrimary = '#059669',
}: {
  theme?: string;
  themePreset?: string;
  customPrimary?: string;
}) {
  if (typeof document === 'undefined') return;
  const seq = ++syncSeq;
  const isDark = theme === 'dark';
  const effectivePreset = resolveEffectiveBrandPreset(themePreset, customPrimary);

  let fav16 = getBrandFaviconSrc(effectivePreset, isDark, 16);
  let fav32 = getBrandFaviconSrc(effectivePreset, isDark, 32);
  let icon512 = getBrandIconSrc(effectivePreset, isDark);

  if (themePreset === 'custom' && customPrimary) {
    const baseIcon = `/themes/icon-emerald-${isDark ? 'dark' : 'light'}.png`;
    const [custom16, custom32, custom512] = await Promise.all([
      renderTintedAssetDataUrl(baseIcon, customPrimary, isDark, 16),
      renderTintedAssetDataUrl(baseIcon, customPrimary, isDark, 32),
      renderTintedAssetDataUrl(baseIcon, customPrimary, isDark, 512),
    ]);
    if (seq !== syncSeq) return;
    if (custom16) fav16 = custom16;
    if (custom32) fav32 = custom32;
    if (custom512) icon512 = custom512;
  }

  upsertHeadLink('link[rel="icon"][sizes="16x16"]', {
    rel: 'icon',
    sizes: '16x16',
    type: 'image/png',
    href: fav16,
  });
  upsertHeadLink('link[rel="icon"][sizes="32x32"]', {
    rel: 'icon',
    sizes: '32x32',
    type: 'image/png',
    href: fav32,
  });
  upsertHeadLink('link[rel="icon"][sizes="512x512"]', {
    rel: 'icon',
    sizes: '512x512',
    type: 'image/png',
    href: icon512,
  });
  upsertHeadLink('link[rel="shortcut icon"]', {
    rel: 'shortcut icon',
    type: 'image/png',
    href: fav32,
  });
  upsertHeadLink('link[rel="apple-touch-icon"]', {
    rel: 'apple-touch-icon',
    sizes: '512x512',
    href: icon512,
  });
  upsertHeadMeta('meta[property="og:image"]', {
    property: 'og:image',
    content: icon512,
  });

  const metaPalette = THEME_META_COLORS[effectivePreset] || THEME_META_COLORS.indigo;
  const themeColor =
    themePreset === 'custom' && parseHexRgb(customPrimary) && !isDark
      ? customPrimary
      : isDark
      ? metaPalette.dark
      : metaPalette.light;
  upsertHeadMeta('meta[name="theme-color"]', {
    name: 'theme-color',
    content: themeColor,
  });
}

/**
 * React hook resolving themed logo & icon URLs (with async exact hex tinting when themePreset === 'custom').
 */
export function useThemeBrandAssets({
  themePreset = 'emerald',
  isDark = false,
  customPrimary = '#059669',
}: {
  themePreset?: string;
  isDark?: boolean;
  customPrimary?: string;
}) {
  const baseLogo = getBrandLogoSrc(themePreset, isDark, customPrimary);
  const baseIcon = getBrandIconSrc(themePreset, isDark, customPrimary);
  const [logoSrc, setLogoSrc] = useState(baseLogo);
  const [iconSrc, setIconSrc] = useState(baseIcon);

  useEffect(() => {
    setLogoSrc(baseLogo);
    setIconSrc(baseIcon);
    if (themePreset !== 'custom' || !customPrimary) return;

    let cancelled = false;
    const mode = isDark ? 'dark' : 'light';
    Promise.all([
      renderTintedAssetDataUrl(`/themes/logo-emerald-${mode}.png`, customPrimary, isDark),
      renderTintedAssetDataUrl(`/themes/icon-emerald-${mode}.png`, customPrimary, isDark, 512),
    ]).then(([tintedLogo, tintedIcon]) => {
      if (cancelled) return;
      if (tintedLogo) setLogoSrc(tintedLogo);
      if (tintedIcon) setIconSrc(tintedIcon);
    });

    return () => {
      cancelled = true;
    };
  }, [baseLogo, baseIcon, themePreset, isDark, customPrimary]);

  return { logoSrc, iconSrc };
}
