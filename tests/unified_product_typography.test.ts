import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

describe('Unified Product Typography & Scale with Template/Preview Isolation', () => {
  const layroCssPath = path.resolve(__dirname, '../src/styles/layro.css');
  const layroCss = fs.readFileSync(layroCssPath, 'utf-8');

  const settingsViewPath = path.resolve(__dirname, '../src/components/views/SettingsView.tsx');
  const settingsView = fs.readFileSync(settingsViewPath, 'utf-8');

  const layoutsRoutePath = path.resolve(__dirname, '../server/routes/layouts.js');
  const layoutsRoute = fs.readFileSync(layoutsRoutePath, 'utf-8');

  const appTsxPath = path.resolve(__dirname, '../src/App.tsx');
  const appTsx = fs.readFileSync(appTsxPath, 'utf-8');

  it('verifies layro.css defines all 9 unified product font-family tokens', () => {
    const expectedFonts = [
      'inter',
      'plus-jakarta',
      'outfit',
      'poppins',
      'roboto',
      'open-sans',
      'montserrat',
      'lato',
      'system-ui',
    ];

    for (const font of expectedFonts) {
      expect(layroCss).toContain(`[data-font="${font}"]`);
    }
  });

  it('verifies layro.css strictly excludes template canvas and invoice previews from product font-family overrides', () => {
    const requiredExclusions = [
      '[data-canvas-paper]',
      '[contenteditable]',
      '[style*="font-family"]',
      '.invoice-template-render-container',
      '.invoice-tab-preview-container',
      '.invoice-template-body-wrap',
      '.swipe-invoice-sheet',
      '[data-template-preview]',
      '[data-document-preview]',
      '[data-pdf-content]',
    ];

    for (const exclusion of requiredExclusions) {
      expect(layroCss).toContain(exclusion);
    }
  });

  it('verifies layro.css specifies unified font-size presets on html root from 13.5px to 19px', () => {
    const expectedScales = [
      ['compact', '13.5px'],
      ['snug', '14px'],
      ['standard', '14.5px'],
      ['normal', '15px'],
      ['medium', '15.5px'],
      ['comfortable', '16px'],
      ['relaxed', '16.5px'],
      ['spacious', '17px'],
      ['large', '17.5px'],
      ['xl', '18px'],
      ['2xl', '18.5px'],
      ['max', '19px'],
    ] as const;

    for (const [preset, px] of expectedScales) {
      expect(layroCss).toContain(`html[data-font-size="${preset}"]`);
      expect(layroCss).toContain(`font-size: ${px};`);
    }
  });

  it('verifies server/routes/layouts.js persists fontSizePreset in theme settings', () => {
    expect(layoutsRoute).toContain("fontSizePreset: 'normal'");
    expect(layoutsRoute).toContain('fontSizePreset: req.body.fontSizePreset');
  });

  it('verifies src/App.tsx initializes, attributes, and passes fontSizePreset', () => {
    expect(appTsx).toContain("localStorage.getItem('app-theme-font-size') || 'normal'");
    expect(appTsx).toContain("document.documentElement.setAttribute('data-font-size', fontSizePreset)");
    expect(appTsx).toContain('fontSizePreset={fontSizePreset}');
    expect(appTsx).toContain('setFontSizePreset={setFontSizePreset}');
  });

  it('verifies SettingsView.tsx provides UI controls for all 9 fonts, 4 font sizes, and template isolation notice', () => {
    // Fonts
    expect(settingsView).toContain("'inter'");
    expect(settingsView).toContain("'plus-jakarta'");
    expect(settingsView).toContain("'outfit'");
    expect(settingsView).toContain("'poppins'");
    expect(settingsView).toContain("'roboto'");
    expect(settingsView).toContain("'open-sans'");
    expect(settingsView).toContain("'montserrat'");
    expect(settingsView).toContain("'lato'");
    expect(settingsView).toContain("'system-ui'");

    // Sizes (13.5px to 19px in 0.5px increments)
    for (const preset of ['compact', 'snug', 'standard', 'normal', 'medium', 'comfortable', 'relaxed', 'spacious', 'large', 'xl', '2xl', 'max']) {
      expect(settingsView).toContain(`'${preset}'`);
    }

    // Isolation notice
    expect(settingsView).toContain('Template &amp; Preview Isolation Active');
    expect(settingsView).toContain('Document Template &amp; Print Preview Fidelity Guarantee');
  });
});
