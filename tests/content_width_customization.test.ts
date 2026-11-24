import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { CONTENT_WIDTH_OPTIONS } from '../src/components/views/SettingsView';

describe('Page Layout Content Width Customization Options', () => {
  it('provides comprehensive content width options beyond only two options', () => {
    expect(CONTENT_WIDTH_OPTIONS.length).toBeGreaterThanOrEqual(7);

    const ids = CONTENT_WIDTH_OPTIONS.map((opt) => opt.id);
    expect(ids).toContain('compact');
    expect(ids).toContain('contained');
    expect(ids).toContain('wide');
    expect(ids).toContain('extra-wide');
    expect(ids).toContain('ultrawide');
    expect(ids).toContain('full');
    expect(ids).toContain('custom');
  });

  it('includes proper pixel labels and badges for each width preset', () => {
    const compact = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'compact');
    expect(compact?.badge).toBe('1024px');

    const contained = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'contained');
    expect(contained?.badge).toBe('1280px');

    const wide = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'wide');
    expect(wide?.badge).toBe('1440px');

    const extraWide = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'extra-wide');
    expect(extraWide?.badge).toBe('1600px');

    const ultrawide = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'ultrawide');
    expect(ultrawide?.badge).toBe('1800px');

    const full = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'full');
    expect(full?.badge).toBe('100% Fluid');

    const custom = CONTENT_WIDTH_OPTIONS.find((o) => o.id === 'custom');
    expect(custom?.badge).toBe('Pixel Precise');
  });

  it('declares corresponding CSS rules in index.css for all content width modes', () => {
    const cssPath = path.resolve(__dirname, '../src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    expect(cssContent).toContain('[data-content-width="full"]');
    expect(cssContent).toContain('[data-content-width="ultrawide"]');
    expect(cssContent).toContain('[data-content-width="extra-wide"]');
    expect(cssContent).toContain('[data-content-width="wide"]');
    expect(cssContent).toContain('[data-content-width="contained"]');
    expect(cssContent).toContain('[data-content-width="compact"]');
    expect(cssContent).toContain('[data-content-width="custom"]');
    expect(cssContent).toContain('--app-content-custom-width');
  });

  it('persists and serializes customContentWidth in backend routes and App.tsx', () => {
    const layoutsPath = path.resolve(__dirname, '../server/routes/layouts.js');
    const layoutsContent = fs.readFileSync(layoutsPath, 'utf-8');
    expect(layoutsContent).toContain('customContentWidth');

    const appPath = path.resolve(__dirname, '../src/App.tsx');
    const appContent = fs.readFileSync(appPath, 'utf-8');
    expect(appContent).toContain('customContentWidth');
    expect(appContent).toContain('--app-content-custom-width');
    expect(appContent).toContain('app-content-custom-width');
  });
});
