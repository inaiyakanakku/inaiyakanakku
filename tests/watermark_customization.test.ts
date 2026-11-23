import { describe, it, expect } from 'vitest';
import {
  resolveWatermarkConfig,
  getWatermarkPlacementStyles,
  createTiledTextSvgUri,
  generateWatermarkHtml,
  DEFAULT_WATERMARK_CONFIG,
  DocumentWatermarkConfig,
} from '../src/lib/watermarkHelper';
// @ts-ignore
import { generateServerWatermarkHtml } from '../server/services/documentEngine.js';

describe('Document Watermark Customization System', () => {
  describe('resolveWatermarkConfig', () => {
    it('returns default config when given empty input', () => {
      const cfg = resolveWatermarkConfig(null);
      expect(cfg.showWatermark).toBe(false);
      expect(cfg.watermarkType).toBe('text');
      expect(cfg.watermarkText).toBe('ORIGINAL');
      expect(cfg.watermarkFontSize).toBe(110);
      expect(cfg.watermarkOpacity).toBe(18);
      expect(cfg.watermarkRotation).toBe(-35);
      expect(cfg.watermarkPosition).toBe('center');
      expect(cfg.watermarkLayer).toBe('in-front');
    });

    it('resolves nested branding object', () => {
      const raw = {
        branding: {
          showWatermark: true,
          watermarkType: 'text',
          watermarkText: 'CONFIDENTIAL',
          watermarkFontSize: 72,
          watermarkOpacity: 30,
          watermarkRotation: 45,
          watermarkPosition: 'top-right',
          watermarkLayer: 'behind',
        },
      };
      const cfg = resolveWatermarkConfig(raw);
      expect(cfg.showWatermark).toBe(true);
      expect(cfg.watermarkText).toBe('CONFIDENTIAL');
      expect(cfg.watermarkFontSize).toBe(72);
      expect(cfg.watermarkOpacity).toBe(30);
      expect(cfg.watermarkRotation).toBe(45);
      expect(cfg.watermarkPosition).toBe('top-right');
      expect(cfg.watermarkLayer).toBe('behind');
    });

    it('resolves image watermark settings', () => {
      const raw: DocumentWatermarkConfig = {
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: 'https://example.com/logo.png',
        watermarkImageWidth: 320,
        watermarkGrayscale: true,
        watermarkPosition: 'bottom-center',
      };
      const cfg = resolveWatermarkConfig(raw);
      expect(cfg.showWatermark).toBe(true);
      expect(cfg.watermarkType).toBe('image');
      expect(cfg.watermarkImageUrl).toBe('https://example.com/logo.png');
      expect(cfg.watermarkImageWidth).toBe(320);
      expect(cfg.watermarkGrayscale).toBe(true);
      expect(cfg.watermarkPosition).toBe('bottom-center');
    });
  });

  describe('getWatermarkPlacementStyles', () => {
    it('returns correct CSS coordinates for 9-grid positions', () => {
      const center = getWatermarkPlacementStyles('center', -35);
      expect(center.top).toBe('50%');
      expect(center.left).toBe('50%');
      expect(center.transform).toContain('translate(-50%, -50%) rotate(-35deg)');

      const topLeft = getWatermarkPlacementStyles('top-left', 0);
      expect(topLeft.top).toBe('40px');
      expect(topLeft.left).toBe('40px');
      expect(topLeft.transform).toBe('rotate(0deg)');

      const bottomRight = getWatermarkPlacementStyles('bottom-right', 45);
      expect(bottomRight.bottom).toBe('40px');
      expect(bottomRight.right).toBe('40px');
      expect(bottomRight.transform).toBe('rotate(45deg)');
    });
  });

  describe('createTiledTextSvgUri', () => {
    it('generates a valid data:image/svg+xml URI with escaped text', () => {
      const uri = createTiledTextSvgUri('DRAFT & COPY', '#64748b', 0.2, -45, 'monospace', 'bold');
      expect(uri.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      expect(decodeURIComponent(uri)).toContain('DRAFT &amp; COPY');
      expect(decodeURIComponent(uri)).toContain('fill="#64748b"');
      expect(decodeURIComponent(uri)).toContain('transform="rotate(-45 170 110)"');
    });
  });

  describe('generateWatermarkHtml (Client)', () => {
    it('returns empty string if showWatermark is false', () => {
      const html = generateWatermarkHtml({ showWatermark: false });
      expect(html).toBe('');
    });

    it('generates text watermark markup with layer depth, rotation, and opacity', () => {
      const html = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'PAID',
        watermarkFontSize: 90,
        watermarkColor: '#16a34a',
        watermarkOpacity: 25,
        watermarkRotation: -35,
        watermarkPosition: 'center',
        watermarkLayer: 'in-front',
      });

      expect(html).toContain('data-watermark="text"');
      expect(html).toContain('PAID');
      expect(html).toContain('z-index: 20');
      expect(html).toContain('opacity: 0.25');
      expect(html).toContain('color: #16a34a');
      expect(html).toContain('font-size: 90px');
      expect(html).toContain('translate(-50%, -50%) rotate(-35deg)');
    });

    it('generates image watermark with grayscale filter and behind layer', () => {
      const html = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/custom-stamp.png',
        watermarkImageWidth: 260,
        watermarkGrayscale: true,
        watermarkOpacity: 15,
        watermarkRotation: 0,
        watermarkPosition: 'bottom-right',
        watermarkLayer: 'behind',
      });

      expect(html).toContain('data-watermark="image"');
      expect(html).toContain('z-index: 0');
      expect(html).toContain('opacity: 0.15');
      expect(html).toContain('src="/custom-stamp.png"');
      expect(html).toContain('width: 260px');
      expect(html).toContain('filter: grayscale(100%)');
      expect(html).toContain('bottom: 40px');
      expect(html).toContain('right: 40px');
    });

    it('generates tiled repeating watermark for text', () => {
      const html = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'SAMPLE',
        watermarkPosition: 'tiled',
        watermarkOpacity: 20,
      });

      expect(html).toContain('data-watermark="tiled-text"');
      expect(html).toContain('background-repeat: repeat');
      expect(html).toContain('background-image: url(\'data:image/svg+xml');
    });

    it('generates tiled repeating watermark for image', () => {
      const html = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/logo-tile.png',
        watermarkImageWidth: 180,
        watermarkPosition: 'tiled',
        watermarkOpacity: 12,
      });

      expect(html).toContain('data-watermark="tiled-image"');
      expect(html).toContain('background-repeat: repeat');
      expect(html).toContain('background-image: url(\'/logo-tile.png\')');
      expect(html).toContain('background-size: 180px auto');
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
        watermarkLayer: 'behind',
      });

      expect(html).toContain('data-watermark="text"');
      expect(html).toContain('DUPLICATE');
      expect(html).toContain('z-index: 0');
      expect(html).toContain('opacity: 0.2');
      expect(html).toContain('color: #dc2626');
      expect(html).toContain('translate(-50%, -50%) rotate(-45deg)');
    });

    it('produces parity HTML on the server for image watermarks', () => {
      const html = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: 'https://cdn.example.com/logo.png',
        watermarkImageWidth: 300,
        watermarkGrayscale: true,
        watermarkOpacity: 18,
        watermarkPosition: 'center',
      });

      expect(html).toContain('data-watermark="image"');
      expect(html).toContain('src="https://cdn.example.com/logo.png"');
      expect(html).toContain('width: 300px');
      expect(html).toContain('filter: grayscale(100%)');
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

    it('supports custom width and height settings for image and text watermarks', () => {
      const imgHtml = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/watermark-logo.png',
        watermarkImageWidth: 420,
        watermarkImageHeight: 220,
        watermarkObjectFit: 'cover',
      });
      expect(imgHtml).toContain('width: 420px');
      expect(imgHtml).toContain('height: 220px');
      expect(imgHtml).toContain('object-fit: cover');

      const textHtml = generateWatermarkHtml({
        showWatermark: true,
        watermarkType: 'text',
        watermarkText: 'MULTI LINE WATERMARK',
        watermarkWidth: 500,
        watermarkHeight: 250,
      });
      expect(textHtml).toContain('width: 500px');
      expect(textHtml).toContain('height: 250px');
      expect(textHtml).toContain('white-space: normal');

      const serverImg = generateServerWatermarkHtml({
        showWatermark: true,
        watermarkType: 'image',
        watermarkImageUrl: '/watermark-logo.png',
        watermarkImageWidth: 420,
        watermarkImageHeight: 220,
        watermarkObjectFit: 'cover',
      });
      expect(serverImg).toContain('width: 420px');
      expect(serverImg).toContain('height: 220px');
      expect(serverImg).toContain('object-fit: cover');
    });
  });
});
