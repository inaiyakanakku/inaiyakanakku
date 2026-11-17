import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  EDITOR_ZOOM_PRESETS,
  computeEditorPaperLayout,
  unscaleRectByZoom,
  scopeCssToCanvas,
} from '../src/components/views/RichDocumentEditor';

describe('Template Editor Canvas Space & Zoom Scaling', () => {
  it('expands A4 editing paper seamlessly across wide screens at comfortable 115% default zoom', () => {
    const layout = computeEditorPaperLayout({
      basePaperWidthPx: 794,
      basePaperMinHeightPx: 1123,
      orientation: 'PORTRAIT',
      isThermalRoll: false,
      canvasWidthMode: 'expanded',
      containerWidthPx: 1400,
      zoomPercent: 115,
      measuredPaperHeightPx: 1123,
    });

    expect(layout.zoomScale).toBeCloseTo(1.15, 5);
    // Unscaled width widens beyond 794px (~1200px) so narrow table columns get generous space
    expect(layout.paperWidthPx).toBeGreaterThan(1100);
    // Stage fits container width cleanly without creating horizontal overflow
    expect(layout.stageWidthPx).toBeLessThanOrEqual(1400);
    expect(layout.stageMinHeightPx).toBe(Math.round(1123 * 1.15));
  });

  it('caps expanded portrait width at 1280px and supports exact A4 (794px) toggle', () => {
    const ultrawide = computeEditorPaperLayout({
      basePaperWidthPx: 794,
      basePaperMinHeightPx: 1123,
      orientation: 'PORTRAIT',
      isThermalRoll: false,
      canvasWidthMode: 'expanded',
      containerWidthPx: 2200,
      zoomPercent: 100,
    });
    expect(ultrawide.paperWidthPx).toBe(1280);

    const actual = computeEditorPaperLayout({
      basePaperWidthPx: 794,
      basePaperMinHeightPx: 1123,
      orientation: 'PORTRAIT',
      isThermalRoll: false,
      canvasWidthMode: 'actual',
      containerWidthPx: 1600,
      zoomPercent: 100,
    });
    expect(actual.paperWidthPx).toBe(794);
    expect(actual.stageWidthPx).toBe(794);
  });

  it('preserves thermal roll layout widths while still allowing zoom scaling', () => {
    const thermal = computeEditorPaperLayout({
      basePaperWidthPx: 302,
      basePaperMinHeightPx: 500,
      orientation: 'PORTRAIT',
      isThermalRoll: true,
      canvasWidthMode: 'expanded',
      containerWidthPx: 1400,
      zoomPercent: 150,
    });

    expect(thermal.paperWidthPx).toBe(302);
    expect(thermal.stageWidthPx).toBe(453);
    expect(thermal.stageMinHeightPx).toBe(750);
  });

  it('unscales overlay rectangles accurately under zoom transforms and scopes sheet rules', () => {
    expect(EDITOR_ZOOM_PRESETS).toContain(115);

    const rect = unscaleRectByZoom(
      { top: 245, left: 330, width: 460, height: 115 },
      { top: 130, left: 100 },
      1.15
    );
    expect(rect.top).toBeCloseTo(100, 5);
    expect(rect.left).toBeCloseTo(200, 5);
    expect(rect.width).toBeCloseTo(400, 5);
    expect(rect.height).toBeCloseTo(100, 5);

    const scoped = scopeCssToCanvas('.swipe-invoice-sheet { max-width: 800px; }', '[data-canvas-paper]');
    expect(scoped).toContain('[data-canvas-paper] .swipe-invoice-sheet');

    const editorSrc = fs.readFileSync(path.resolve('src/components/views/RichDocumentEditor.tsx'), 'utf8');
    expect(editorSrc).toContain('const [zoomLevel, setZoomLevel] = useState<number>(100);');
    expect(editorSrc).toContain("const [canvasWidthMode, setCanvasWidthMode] = useState<'expanded' | 'actual'>('actual');");
    expect(editorSrc).toContain("pageSize = 'A4'");
    expect(editorSrc).toContain('Reset to Wide (100%)');
  });

  it('defaults template canvas paper layout to authoritative A4 size view (794px width)', () => {
    // Verifies that with default actual mode and base A4 size, paper layout matches A4 dimensions
    const defaultA4Layout = computeEditorPaperLayout({
      basePaperWidthPx: 794,
      basePaperMinHeightPx: 1123,
      orientation: 'PORTRAIT',
      isThermalRoll: false,
      canvasWidthMode: 'actual',
      containerWidthPx: 1400,
      zoomPercent: 100,
      measuredPaperHeightPx: 1123,
    });

    expect(defaultA4Layout.paperWidthPx).toBe(794);
    expect(defaultA4Layout.paperMinHeightPx).toBe(1123);
    expect(defaultA4Layout.stageWidthPx).toBe(794);
    expect(defaultA4Layout.zoomScale).toBe(1.0);
  });
});
