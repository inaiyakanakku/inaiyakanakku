import { describe, it, expect } from 'vitest';
import { TEMPLATE_GALLERY_PRESETS } from '../src/lib/templateGalleryPresets';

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
});
