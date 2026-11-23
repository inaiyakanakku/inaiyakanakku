import { describe, it, expect } from 'vitest';
import {
  resolveWatermarkConfig,
  getWatermarkPlacementStyles,
  formatPercentDimension,
  createTiledTextSvgUri,
  generateWatermarkHtml,
  DEFAULT_WATERMARK_CONFIG,
  DocumentWatermarkConfig,
} from '../src/lib/watermarkHelper';
// @ts-ignore
import { generateServerWatermarkHtml } from '../server/services/documentEngine.js';

describe('Document Watermark Customization System (Simplified Transparent Overlay)', () => {
  describe('resolveWatermarkConfig', () => {
    it('returns default config when given empty input', () => {
      const cfg = resolveWatermarkConfig(null);
      expect(cfg.showWatermark).toBe(false);
      expect(cfg.watermarkType).toBe('text');
      expect(cfg.watermarkText).toBe('ORIGINAL');
      expect(cfg.watermarkOpacity).toBe(18);
      expect(cfg.watermarkRotation).toBe(-35);
      expect(cfg.watermarkPosition).toBe('mid');
      expect(cfg.watermarkLayer).toBe('behind');
      expect(cfg.watermarkWidth).toBe('60%');
      expect(cfg.watermarkHeight).toBe('auto');
    });

    it('resolves nested branding object with mid and top offset options (10%, 20%, 30%)', () => {
      const raw = {
        branding: {
          showWatermark: true,
          watermarkType: 'text',
          watermarkText: 'CONFIDENTIAL',
          watermarkOpacity: 30,
          watermarkRotation: -45,
          watermarkPosition: '20%',
          watermarkLayer: 'behind',
          watermarkWidth: '80%',
          watermarkHeight: '50%',
        },
      };
      const cfg = resolveWatermarkConfig(raw);
      expect(cfg.showWatermark).toBe(true);
      expect(cfg.watermarkText).toBe('CONFIDENTIAL');
      expect(cfg.watermarkOpacity).toBe(30);
      expect(cfg.watermarkRotation).toBe(-45);
      expect(cfg.watermarkPosition).toBe('20%');
      expect(cfg.watermarkLayer).toBe('behind');
      expect(cfg.watermarkWidth).toBe('80%');
      expect(cfg.watermarkHeight).toBe('50%');
    });

    it('normalizes legacy top-center to 20% and unsupported values to mid', () => {
      const legacyTop = resolveWatermarkConfig({ branding: { watermarkPosition: 'top-center' } });
      expect(legacyTop.watermarkPosition).toBe('20%');

      const unsupported = resolveWatermarkConfig({ branding: { watermarkPosition: 'bottom-right' } });
      expect(unsupported.watermarkPosition).toBe('mid');
    });

    it('resolves image watermark settings with percentage dimensions', () => {
      const raw: DocumentWatermarkConfig = {
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: 'https://example.com/logo.png',
        watermarkWidth: '70%',
        watermarkGrayscale: true,
        watermarkPosition: '10%',
      };
      const cfg = resolveWatermarkConfig(raw);
      expect(cfg.showWatermark).toBe(true);
      expect(cfg.watermarkType).toBe('image');
      expect(cfg.watermarkImageUrl).toBe('https://example.com/logo.png');
      expect(cfg.watermarkWidth).toBe('70%');
      expect(cfg.watermarkGrayscale).toBe(true);
      expect(cfg.watermarkPosition).toBe('10%');
      expect(cfg.watermarkLayer).toBe('behind');
    });
  });

  describe('formatPercentDimension', () => {
    it('formats numeric, string, and auto dimensions to valid percentage or auto', () => {
      expect(formatPercentDimension(60)).toBe('60%');
      expect(formatPercentDimension('80%')).toBe('80%');
      expect(formatPercentDimension('auto')).toBe('auto');
      expect(formatPercentDimension('')).toBe('60%');
      expect(formatPercentDimension(undefined)).toBe('60%');
      expect(formatPercentDimension(150)).toBe('100%'); // clamped to 100%
      expect(formatPercentDimension(-5)).toBe('1%'); // clamped to min 1%
    });
  });

  describe('getWatermarkPlacementStyles', () => {
    it('returns centered coordinates for mid and center placement', () => {
      const mid = getWatermarkPlacementStyles('mid', -35);
      expect(mid.top).toBe('50%');
      expect(mid.left).toBe('50%');
      expect(mid.transform).toBe('translate(-50%, -50%) rotate(-35deg)');
      expect(mid.transformOrigin).toBe('center center');

      const center = getWatermarkPlacementStyles('center', 0);
      expect(center.top).toBe('50%');
      expect(center.left).toBe('50%');
    });

    it('returns top offset coordinates for top 10%, 20%, 30% placements', () => {
      const top10 = getWatermarkPlacementStyles('10%', 0);
      expect(top10.top).toBe('10%');
      expect(top10.left).toBe('50%');

      const top20 = getWatermarkPlacementStyles('20%', -20);
      expect(top20.top).toBe('20%');
      expect(top20.left).toBe('50%');

      const top30 = getWatermarkPlacementStyles('30%', 15);
      expect(top30.top).toBe('30%');
      expect(top30.left).toBe('50%');
    });
  });

  describe('createTiledTextSvgUri', () => {
    it('generates a valid data:image/svg+xml URI with escaped text', () => {
      const uri = createTiledTextSvgUri('DRAFT & COPY', '#64748b', 0.2, -45, 'monospace', 'bold');
      expect(uri.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      expect(decodeURIComponent(uri)).toContain('DRAFT &amp; COPY');
      expect(decodeURIComponent(uri)).toContain('fill="#64748b"');
    });
  });

  describe('generateWatermarkHtml (Client)', () => {
    it('returns empty string if showWatermark is false', () => {
      const html = generateWatermarkHtml({ showWatermark: false });
      expect(html).toBe('');
    });

    it('generates text watermark markup with layer behind, minimal rotation, and transparent opacity', () => {
      const html = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'PAID',
        watermarkColor: '#16a34a',
        watermarkOpacity: 25,
        watermarkRotation: -35,
        watermarkPosition: 'center',
        watermarkWidth: '80%',
      });

      expect(html).toContain('data-watermark="text"');
      expect(html).toContain('PAID');
      expect(html).toContain('z-index: 15'); // Floating transparent watermark
      expect(html).toContain('opacity: 0.25'); // Transparent
      expect(html).toContain('mix-blend-mode: multiply');
      expect(html).toContain('pointer-events: none');
      expect(html).toContain('fill="#16a34a"');
      expect(html).toContain('width: 80%');
      expect(html).toContain('translate(-50%, -50%) rotate(-35deg)');
    });

    it('generates image watermark with grayscale filter, percentage dimensions, and behind layer', () => {
      const html = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/custom-stamp.png',
        watermarkWidth: '60%',
        watermarkHeight: '40%',
        watermarkGrayscale: true,
        watermarkOpacity: 15,
        watermarkRotation: 0,
        watermarkPosition: '20%',
      });

      expect(html).toContain('data-watermark="image"');
      expect(html).toContain('z-index: 15');
      expect(html).toContain('mix-blend-mode: multiply');
      expect(html).toContain('opacity: 0.15');
      expect(html).toContain('src="/custom-stamp.png"');
      expect(html).toContain('width: 60%');
      expect(html).toContain('height: 40%');
      expect(html).toContain('filter: grayscale(100%)');
      expect(html).toContain('top: 20%');
      expect(html).toContain('left: 50%');
    });
  });

  describe('generateServerWatermarkHtml (Backend Parity)', () => {
    it('returns empty string if showWatermark is disabled', () => {
      const html = generateServerWatermarkHtml({ showWatermark: false });
      expect(html).toBe('');
    });

    it('produces parity HTML on the server for text watermarks', () => {
      const html = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'DUPLICATE',
        watermarkColor: '#dc2626',
        watermarkOpacity: 20,
        watermarkRotation: -45,
        watermarkPosition: 'center',
        watermarkWidth: '70%',
      });

      expect(html).toContain('data-watermark="text"');
      expect(html).toContain('DUPLICATE');
      expect(html).toContain('z-index: 15');
      expect(html).toContain('mix-blend-mode: multiply');
      expect(html).toContain('opacity: 0.2');
      expect(html).toContain('fill="#dc2626"');
      expect(html).toContain('width: 70%');
      expect(html).toContain('translate(-50%, -50%) rotate(-45deg)');
    });

    it('produces parity HTML on the server for image watermarks', () => {
      const html = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: 'https://cdn.example.com/logo.png',
        watermarkWidth: '50%',
        watermarkGrayscale: true,
        watermarkOpacity: 18,
        watermarkPosition: 'center',
      });

      expect(html).toContain('data-watermark="image"');
      expect(html).toContain('src="https://cdn.example.com/logo.png"');
      expect(html).toContain('width: 50%');
      expect(html).toContain('filter: grayscale(100%)');
      expect(html).toContain('z-index: 15');
      expect(html).toContain('mix-blend-mode: multiply');
    });

    it('supports opacity 0% to 100% full range on both client and server', () => {
      // 0% opacity edge case
      const clientZero = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'ZERO',
        watermarkOpacity: 0,
      });
      expect(clientZero).toContain('opacity: 0;');

      const serverZero = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'ZERO',
        watermarkOpacity: 0,
      });
      expect(serverZero).toContain('opacity: 0;');

      // 100% opacity solid
      const clientSolid = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'SOLID',
        watermarkOpacity: 100,
      });
      expect(clientSolid).toContain('opacity: 1;');

      const serverSolid = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'SOLID',
        watermarkOpacity: 100,
      });
      expect(serverSolid).toContain('opacity: 1;');
    });

    it('supports custom percentage width and height settings for image and text watermarks', () => {
      const imgHtml = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/watermark-logo.png',
        watermarkWidth: '80%',
        watermarkHeight: '40%',
      });
      expect(imgHtml).toContain('width: 80%');
      expect(imgHtml).toContain('height: 40%');
      expect(imgHtml).toContain('z-index: 15');
      expect(imgHtml).toContain('mix-blend-mode: multiply');

      const textHtml = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'DOCUMENT DRAFT',
        watermarkWidth: '75%',
        watermarkHeight: '35%',
      });
      expect(textHtml).toContain('width: 75%');
      expect(textHtml).toContain('height: 35%');
      expect(textHtml).toContain('z-index: 15');
      expect(textHtml).toContain('mix-blend-mode: multiply');

      const serverImg = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/watermark-logo.png',
        watermarkWidth: '80%',
        watermarkHeight: '40%',
      });
      expect(serverImg).toContain('width: 80%');
      expect(serverImg).toContain('height: 40%');
      expect(serverImg).toContain('z-index: 15');
      expect(serverImg).toContain('mix-blend-mode: multiply');
    });
  });
});
