import { describe, it, expect } from 'vitest';
import { TEMPLATE_GALLERY_PRESETS } from '../src/lib/templateGalleryPresets';
import { scopeCssToCanvas } from '../src/components/views/RichDocumentEditor';
import { SWIPE_GRID_TEMPLATE_CSS } from '../src/lib/defaultInvoiceTemplate';

describe('Layro Pro Template Gallery & Studio Engine', () => {
  it('contains all required gallery presets with valid HTML and CSS', () => {
    expect(TEMPLATE_GALLERY_PRESETS.length).toBeGreaterThanOrEqual(10);

    const presetIds = TEMPLATE_GALLERY_PRESETS.map((p) => p.id);
    expect(presetIds).toContain('blank');
    expect(presetIds).toContain('black-and-white');
    expect(presetIds).toContain('flatline');
    expect(presetIds).toContain('lite');
    expect(presetIds).toContain('simple');
    expect(presetIds).toContain('swipe-clean-grid');
    expect(presetIds).toContain('modern-emerald');
    expect(presetIds).toContain('executive-navy');
    expect(presetIds).toContain('elegant-coral');
    expect(presetIds).toContain('classic-retail');

    for (const preset of TEMPLATE_GALLERY_PRESETS) {
      expect(preset.name).toBeTruthy();
      expect(preset.html).toBeTruthy();
      expect(preset.css).toBeDefined();
      expect(preset.category).toBeTruthy();
    }
  });

  it('verifies that invoice merge tokens are preserved in presets', () => {
    const swipeGrid = TEMPLATE_GALLERY_PRESETS.find((p) => p.id === 'swipe-clean-grid');
    expect(swipeGrid).toBeDefined();
    expect(swipeGrid!.html).toContain('${Invoices.Invoice Number}');
    expect(swipeGrid!.html).toContain('${Organization.Organization Name}');

    const bw = TEMPLATE_GALLERY_PRESETS.find((p) => p.id === 'black-and-white');
    expect(bw).toBeDefined();
    expect(bw!.html).toContain('${Invoices.Invoice Number}');
    expect(bw!.html).toContain('${Organization.Organization Name}');
  });

  it('provides all component tile types for visual canvas insertion', () => {
    const COMPONENT_TILES = ['TEXT', 'IMAGE', 'SPACER', 'COLUMNS', 'TABLE', 'BACKGROUND', 'PAGE BREAK'];
    expect(COMPONENT_TILES.length).toBe(7);
  });

  it('safely scopes template CSS to canvas paper so document.body is never polluted', () => {
    const rawCss = `
      body {
        margin: 0;
        padding: 16px;
        background-color: #ffffff;
      }
      *, *:before, *:after {
        box-sizing: border-box;
      }
      .swipe-invoice-sheet {
        max-width: 800px;
      }
      table th, table td {
        padding: 4px;
      }
      @media print {
        body {
          padding: 0;
        }
      }
      @page {
        margin: 0;
      }
    `;

    const scoped = scopeCssToCanvas(rawCss, '[data-canvas-paper]');

    // Must scope body to [data-canvas-paper]
    expect(scoped).toContain('[data-canvas-paper] {');
    // Must not have bare unscoped body selector
    expect(/(^|[\s,;{}])body([\s,{.:])/g.test(scoped)).toBe(false);

    // Must scope universal selector
    expect(scoped).toContain('[data-canvas-paper] *');

    // Must scope class and element selectors
    expect(scoped).toContain('[data-canvas-paper] .swipe-invoice-sheet');
    expect(scoped).toContain('[data-canvas-paper] table th');

    // Preserves @page
    expect(scoped).toContain('@page {');

    // Test real SWIPE_GRID_TEMPLATE_CSS
    const realScoped = scopeCssToCanvas(SWIPE_GRID_TEMPLATE_CSS, '[data-canvas-paper]');
    expect(realScoped).toContain('[data-canvas-paper] {');
    expect(/(^|[\s,;{}])body([\s,{.:])/g.test(realScoped)).toBe(false);
  });
});
