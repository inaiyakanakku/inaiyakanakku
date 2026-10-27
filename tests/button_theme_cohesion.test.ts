import { describe, it, expect } from 'vitest';
import { SAVE_BUTTON_PRESETS, CANCEL_BUTTON_PRESETS, applyButtonThemes } from '../src/lib/theme';

describe('Button & Theme Cohesion Engine', () => {
  it('should define brand primary as the default save button preset', () => {
    const primaryPreset = SAVE_BUTTON_PRESETS.find((p) => p.id === 'primary');
    expect(primaryPreset).toBeDefined();
    expect(primaryPreset?.bg).toBe('var(--primary)');
    expect(primaryPreset?.text).toBe('var(--primary-foreground)');
  });

  it('should provide rich customizable button presets', () => {
    const ids = SAVE_BUTTON_PRESETS.map((p) => p.id);
    expect(ids).toContain('primary');
    expect(ids).toContain('emerald');
    expect(ids).toContain('indigo');
    expect(ids).toContain('purple');
    expect(ids).toContain('navy');
    expect(ids).toContain('rose');
    expect(ids).toContain('custom');
  });

  it('should set CSS custom properties on documentElement when applyButtonThemes is invoked', () => {
    // Mock document if jsdom/happy-dom is present or create a mock element
    const styleMap = new Map<string, string>();
    const fakeDoc = {
      documentElement: {
        style: {
          setProperty: (key: string, val: string) => styleMap.set(key, val),
        },
      },
    };

    // Temporarily point global document if running in node test environment
    const originalDoc = (global as any).document;
    (global as any).document = fakeDoc;

    try {
      applyButtonThemes({
        saveTheme: 'primary',
        cancelTheme: 'outline_neutral',
      });

      expect(styleMap.get('--btn-save-bg')).toBe('var(--primary)');
      expect(styleMap.get('--btn-save-text')).toBe('var(--primary-foreground)');
      expect(styleMap.get('--btn-cancel-bg')).toBe('transparent');

      // Test custom save color
      applyButtonThemes({
        saveTheme: 'custom',
        saveCustomHex: '#ff4500',
      });

      expect(styleMap.get('--btn-save-bg')).toBe('#ff4500');
      expect(styleMap.get('--btn-save-text')).toBe('#ffffff');

      // Test emerald preset
      applyButtonThemes({
        saveTheme: 'emerald',
      });
      expect(styleMap.get('--btn-save-bg')).toBe('#059669');
    } finally {
      (global as any).document = originalDoc;
    }
  });
});
