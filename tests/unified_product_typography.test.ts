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

  it('verifies layro.css defines all 10 supported product font-family tokens with Verdana default and removes old ones', () => {
    const expectedFonts = [
      'inter',
      'roboto',
      'verdana',
      'segoe-ui',
      'ibm-plex-sans',
      'source-sans-3',
      'open-sans',
      'noto-sans',
      'lato',
      'arial',
    ];

    for (const font of expectedFonts) {
      expect(layroCss).toContain(`[data-font="${font}"]`);
    }

    for (const removedFont of ['plus-jakarta', 'outfit', 'poppins', 'montserrat', 'system-ui']) {
      expect(layroCss).not.toContain(`[data-font="${removedFont}"]`);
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

  it('verifies SettingsView.tsx provides UI controls for the 10 supported fonts (Verdana default), 12 font sizes, and template isolation notice', () => {
    // Fonts
    for (const font of ['inter', 'roboto', 'verdana', 'segoe-ui', 'ibm-plex-sans', 'source-sans-3', 'open-sans', 'noto-sans', 'lato', 'arial']) {
      expect(settingsView).toContain(`'${font}'`);
    }
    expect(settingsView).toContain('Verdana (Default)');
    for (const removedFont of ['plus-jakarta', 'outfit', 'poppins', 'montserrat', 'system-ui']) {
      expect(settingsView).not.toContain(`id: '${removedFont}'`);
    }
    expect(appTsx).toContain("return val && supported.has(val) ? val : 'verdana';");
    expect(layoutsRoute).toContain("font_preset: 'verdana'");

    // Sizes (13.5px to 19px in 0.5px increments)
    for (const preset of ['compact', 'snug', 'standard', 'normal', 'medium', 'comfortable', 'relaxed', 'spacious', 'large', 'xl', '2xl', 'max']) {
      expect(settingsView).toContain(`'${preset}'`);
    }

    // Isolation notice
    expect(settingsView).toContain('Template &amp; Preview Isolation Active');
    expect(settingsView).toContain('Document Template &amp; Print Preview Fidelity Guarantee');

    // Appearance & Themes is the first option under General Settings; Preferences and Invoice Default Customer Configuration are removed
    expect(settingsView).toMatch(/group:\s*'General Settings'[\s\S]*?items:\s*\[\s*\{\s*id:\s*'appearance'/);
    expect(settingsView).not.toContain("group: 'Appearance & Themes'");
    expect(settingsView).not.toContain('Invoice Default Customer Configuration');
  });

  it('verifies layro.css re-balances UI font-weight hierarchy while protecting template canvases and previews', () => {
    expect(layroCss).toContain('font-synthesis-weight: none;');
    expect(layroCss).toContain('[data-app-shell] .font-medium:not(');
    expect(layroCss).toContain('[data-app-shell] label:not(');
    expect(layroCss).toContain('[data-app-shell] tbody td .font-semibold:not(');
    expect(layroCss).toContain('[data-font="verdana"] [data-app-shell] .font-semibold:not(');
  });
});
