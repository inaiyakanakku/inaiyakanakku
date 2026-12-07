import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  BRAND_THEME_PRESETS,
  getBrandLogoSrc,
  getBrandIconSrc,
  getBrandFaviconSrc,
  resolveNearestPresetForHex,
} from '../src/lib/brandTheme';

describe('Per-Theme Brand Logos & Title Images', () => {
  it('1. Maintains dedicated light and dark logo, icon, and favicon files on disk for all 14 theme presets', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    expect(Array.from(BRAND_THEME_PRESETS)).toEqual([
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

    for (const preset of BRAND_THEME_PRESETS) {
      for (const isDark of [false, true]) {
        const logoRel = getBrandLogoSrc(preset, isDark).replace(/^\//, '').split('?')[0];
        const iconRel = getBrandIconSrc(preset, isDark).replace(/^\//, '').split('?')[0];
        const fav32Rel = getBrandFaviconSrc(preset, isDark, 32).replace(/^\//, '').split('?')[0];
        const fav16Rel = getBrandFaviconSrc(preset, isDark, 16).replace(/^\//, '').split('?')[0];

        for (const rel of [logoRel, iconRel, fav32Rel, fav16Rel]) {
          const fullPath = path.join(publicDir, rel);
          expect(fs.existsSync(fullPath), `Missing theme asset: ${fullPath}`).toBe(true);
          expect(fs.statSync(fullPath).size).toBeGreaterThan(200);
        }
      }
    }
  });

  it('2. Resolves custom brand colors to nearest harmonized preset fallback cleanly', () => {
    expect(resolveNearestPresetForHex('#e11d48')).toBe('rose');
    expect(resolveNearestPresetForHex('#059669')).toBe('emerald');
    expect(resolveNearestPresetForHex('#0891b2')).toBe('cyan');
    expect(resolveNearestPresetForHex('#7c3aed')).toBe('violet');
    expect(resolveNearestPresetForHex('#18181b')).toBe('obsidian');
    expect(getBrandLogoSrc('custom', true, '#e11d48').split('?')[0]).toBe('/themes/logo-rose-dark.png');
    expect(getBrandFaviconSrc('custom', false, 32, '#059669').split('?')[0]).toBe('/themes/favicon-emerald-light-32.png');
  });
});
