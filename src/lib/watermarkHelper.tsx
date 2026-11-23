import React from 'react';

export type WatermarkType = 'text' | 'image';

export type WatermarkPosition = 'center' | 'mid' | 'top-center' | '10%' | '20%' | '30%' | string;

export type WatermarkLayer = 'behind';

export interface DocumentWatermarkConfig {
  showWatermark?: boolean;
  watermarkType?: WatermarkType;
  // Text options
  watermarkText?: string;
  watermarkFontSize?: number;
  watermarkFontFamily?: string;
  watermarkFontWeight?: string;
  watermarkLetterSpacing?: string;
  watermarkColor?: string;
  watermarkUppercase?: boolean;
  // Size options (% of page width and height)
  watermarkWidth?: number | string; // e.g. '60%', 80, '100%'
  watermarkHeight?: number | string; // e.g. 'auto', '50%'
  // Image options
  watermarkImageUrl?: string;
  watermarkImageWidth?: number | string;
  watermarkImageHeight?: number | string;
  watermarkObjectFit?: 'contain' | 'cover' | 'fill' | 'scale-down';
  watermarkGrayscale?: boolean;
  // Style & Placement options
  watermarkOpacity?: number; // 0 to 100
  watermarkRotation?: number; // minimal: -35 (diagonal), 0 (horizontal), -45 (slanted)
  watermarkPosition?: WatermarkPosition; // 'center' or 'top-center'
  watermarkLayer?: WatermarkLayer; // always 'behind'
}

export const DEFAULT_WATERMARK_CONFIG: Required<DocumentWatermarkConfig> = {
  showWatermark: false,
  watermarkType: 'text',
  watermarkText: 'ORIGINAL',
  watermarkFontSize: 110,
  watermarkFontFamily: 'monospace',
  watermarkFontWeight: '900',
  watermarkLetterSpacing: '8px',
  watermarkColor: '#64748b',
  watermarkUppercase: true,
  watermarkWidth: '60%',
  watermarkHeight: 'auto',
  watermarkImageUrl: '',
  watermarkImageWidth: '60%',
  watermarkImageHeight: 'auto',
  watermarkObjectFit: 'contain',
  watermarkGrayscale: false,
  watermarkOpacity: 18,
  watermarkRotation: -35,
  watermarkPosition: 'mid',
  watermarkLayer: 'behind',
};

/**
 * Formats a dimension into a valid percentage string ('40%', '60%', etc.) or 'auto'.
 */
export function formatPercentDimension(val: number | string | undefined, defaultVal = '60%'): string {
  if (val === undefined || val === null || val === '') return defaultVal;
  const s = String(val).trim();
  if (s.toLowerCase() === 'auto') return 'auto';
  const num = parseFloat(s);
  if (!isNaN(num)) {
    return `${Math.max(1, Math.min(100, Math.round(num)))}%`;
  }
  return defaultVal;
}

/**
 * Normalizes raw branding settings into a fully-resolved watermark configuration.
 */
export function resolveWatermarkConfig(raw?: any): Required<DocumentWatermarkConfig> {
  const b = raw?.branding || raw || {};

  // Resolve opacity with strict 0-100 clamping and support for 0
  let resolvedOpacity = DEFAULT_WATERMARK_CONFIG.watermarkOpacity;
  if (typeof b.watermarkOpacity === 'number') {
    resolvedOpacity = Math.max(0, Math.min(100, Math.round(b.watermarkOpacity)));
  } else if (b.watermarkOpacity !== undefined && b.watermarkOpacity !== null && !isNaN(Number(b.watermarkOpacity))) {
    resolvedOpacity = Math.max(0, Math.min(100, Math.round(Number(b.watermarkOpacity))));
  }

  // Support 'mid' (Center 50%), or top offset options: '10%', '20%', '30%'
  const rawPos = String(b.watermarkPosition || 'mid').toLowerCase().trim();
  let pos = 'mid';
  if (rawPos === '10%' || rawPos === '10' || rawPos === 'top-10') {
    pos = '10%';
  } else if (rawPos === '20%' || rawPos === '20' || rawPos === 'top-20' || rawPos === 'top-center' || rawPos === 'top') {
    pos = '20%';
  } else if (rawPos === '30%' || rawPos === '30' || rawPos === 'top-30') {
    pos = '30%';
  } else if (/^\d{1,2}%$/.test(rawPos)) {
    pos = rawPos;
  } else {
    pos = 'mid';
  }

  // Minimal rotation: default to -35 if undefined
  const rot = typeof b.watermarkRotation === 'number' ? b.watermarkRotation : DEFAULT_WATERMARK_CONFIG.watermarkRotation;

  const resolvedWidth = b.watermarkWidth !== undefined && b.watermarkWidth !== null && b.watermarkWidth !== ''
    ? b.watermarkWidth
    : (b.watermarkImageWidth || DEFAULT_WATERMARK_CONFIG.watermarkWidth);

  const resolvedHeight = b.watermarkHeight !== undefined && b.watermarkHeight !== null && b.watermarkHeight !== ''
    ? b.watermarkHeight
    : (b.watermarkImageHeight || DEFAULT_WATERMARK_CONFIG.watermarkHeight);

  return {
    showWatermark: Boolean(b.showWatermark),
    watermarkType: b.watermarkType === 'image' ? 'image' : 'text',
    watermarkText: typeof b.watermarkText === 'string' ? b.watermarkText : DEFAULT_WATERMARK_CONFIG.watermarkText,
    watermarkFontSize: typeof b.watermarkFontSize === 'number' ? b.watermarkFontSize : DEFAULT_WATERMARK_CONFIG.watermarkFontSize,
    watermarkFontFamily: b.watermarkFontFamily || DEFAULT_WATERMARK_CONFIG.watermarkFontFamily,
    watermarkFontWeight: b.watermarkFontWeight || DEFAULT_WATERMARK_CONFIG.watermarkFontWeight,
    watermarkLetterSpacing: b.watermarkLetterSpacing || DEFAULT_WATERMARK_CONFIG.watermarkLetterSpacing,
    watermarkColor: b.watermarkColor || DEFAULT_WATERMARK_CONFIG.watermarkColor,
    watermarkUppercase: b.watermarkUppercase !== false,
    watermarkWidth: resolvedWidth,
    watermarkHeight: resolvedHeight,
    watermarkImageUrl: b.watermarkImageUrl || '',
    watermarkImageWidth: resolvedWidth,
    watermarkImageHeight: resolvedHeight,
    watermarkObjectFit: b.watermarkObjectFit || DEFAULT_WATERMARK_CONFIG.watermarkObjectFit,
    watermarkGrayscale: Boolean(b.watermarkGrayscale),
    watermarkOpacity: resolvedOpacity,
    watermarkRotation: rot,
    watermarkPosition: pos,
    watermarkLayer: 'behind', // Always behind document content
  };
}

/**
 * Persists document settings to localStorage for both lowercase and uppercase keys.
 */
export function saveModuleDocumentSettings(moduleKey: string, settings: any) {
  if (!moduleKey || !settings) return;
  const normKey = moduleKey.toLowerCase();
  const upperKey = moduleKey.toUpperCase();
  try {
    const serialized = JSON.stringify(settings);
    localStorage.setItem(`module_document_settings_${normKey}`, serialized);
    localStorage.setItem(`module_document_settings_${upperKey}`, serialized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('module_document_settings_updated', {
          detail: { moduleKey, settings },
        })
      );
    }
  } catch {}
}

/**
 * Loads document settings from localStorage trying both lowercase and uppercase keys.
 */
export function loadModuleDocumentSettings(moduleKey?: string): any | null {
  if (!moduleKey) moduleKey = 'invoices';
  const normKey = moduleKey.toLowerCase();
  const upperKey = moduleKey.toUpperCase();
  try {
    const raw = localStorage.getItem(`module_document_settings_${upperKey}`) ||
                localStorage.getItem(`module_document_settings_${normKey}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

/**
 * Returns CSS position styles placed at horizontal mid (left: 50%) with customizable
 * top vertical coordinate ('mid' / 50%, or top options '10%', '20%', '30%').
 */
export function getWatermarkPlacementStyles(
  position: WatermarkPosition | string,
  rotation: number
): React.CSSProperties {
  const normPos = String(position || 'mid').toLowerCase().trim();
  let topVal = '50%';
  if (normPos === '10%' || normPos === '10' || normPos === 'top-10') {
    topVal = '10%';
  } else if (normPos === '20%' || normPos === '20' || normPos === 'top-20' || normPos === 'top-center' || normPos === 'top') {
    topVal = '20%';
  } else if (normPos === '30%' || normPos === '30' || normPos === 'top-30') {
    topVal = '30%';
  } else if (/^\d{1,2}%$/.test(normPos)) {
    topVal = normPos;
  } else if (normPos === 'mid' || normPos === 'center' || normPos === '50%') {
    topVal = '50%';
  }

  return {
    top: topVal,
    left: '50%',
    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
    transformOrigin: 'center center',
  };
}

/**
 * Formats width or height value into valid CSS unit string (kept for backward compatibility).
 */
export function formatDimensionCss(val: number | string | undefined, defaultVal = '60%', _scale = 1): string {
  return formatPercentDimension(val, defaultVal);
}

/**
 * Generates an SVG Data URI for repeating tiled text watermarks (kept for backward compatibility).
 */
export function createTiledTextSvgUri(
  text: string,
  color: string,
  opacity: number,
  rotation: number,
  fontFamily: string,
  fontWeight: string
): string {
  const safeText = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220" viewBox="0 0 340 220"><text x="170" y="110" fill="${color}" fill-opacity="${opacity}" font-family="${fontFamily}" font-size="36" font-weight="${fontWeight}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${rotation} 170 110)">${safeText}</text></svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Generates standalone HTML string for embedding watermarks into print windows,
 * compiled documents, or server PDF exports.
 * Always placed behind document content with transparent opacity.
 */
export function generateWatermarkHtml(rawConfig?: any): string {
  const cfg = resolveWatermarkConfig(rawConfig);
  if (!cfg.showWatermark) return '';

  const opacityVal = cfg.watermarkOpacity / 100;
  const zIndexVal = 15; // Floating transparent watermark overlay with mix-blend-mode multiply

  const posStyle = getWatermarkPlacementStyles(cfg.watermarkPosition, cfg.watermarkRotation);
  const styleEntries = Object.entries(posStyle)
    .map(([k, v]) => `${k.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${v};`)
    .join(' ');

  const widthVal = formatPercentDimension(cfg.watermarkType === 'image' ? (cfg.watermarkImageWidth || cfg.watermarkWidth) : cfg.watermarkWidth, '60%');
  const rawHeight = cfg.watermarkType === 'image' ? (cfg.watermarkImageHeight || cfg.watermarkHeight) : cfg.watermarkHeight;
  const heightVal = rawHeight && String(rawHeight).toLowerCase() !== 'auto' ? formatPercentDimension(rawHeight, 'auto') : 'auto';

  if (cfg.watermarkType === 'image' && cfg.watermarkImageUrl) {
    const grayFilter = cfg.watermarkGrayscale ? 'filter: grayscale(100%);' : '';
    return `<div class="watermark-overlay" data-watermark="image" style="position: absolute; ${styleEntries} width: ${widthVal}; height: ${heightVal}; pointer-events: none; z-index: ${zIndexVal}; opacity: ${opacityVal}; mix-blend-mode: multiply; display: flex; align-items: center; justify-content: center; user-select: none;"><img src="${cfg.watermarkImageUrl}" style="width: 100%; height: 100%; max-width: 100%; object-fit: contain; display: block; mix-blend-mode: multiply; ${grayFilter}" /></div>`;
  }

  const displayText = cfg.watermarkUppercase ? cfg.watermarkText.toUpperCase() : cfg.watermarkText;
  const safeText = displayText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const aspectStyle = cfg.watermarkType === 'text' && heightVal === 'auto' ? 'aspect-ratio: 1000 / 260;' : '';

  return `<div class="watermark-overlay" data-watermark="text" style="position: absolute; ${styleEntries} width: ${widthVal}; height: ${heightVal}; ${aspectStyle} pointer-events: none; z-index: ${zIndexVal}; opacity: ${opacityVal}; mix-blend-mode: multiply; display: flex; align-items: center; justify-content: center; user-select: none;">
    <svg viewBox="0 0 1000 260" style="width: 100%; height: 100%; overflow: visible;" xmlns="http://www.w3.org/2000/svg">
      <text x="500" y="140" text-anchor="middle" dominant-baseline="middle" fill="${cfg.watermarkColor}" font-family="${cfg.watermarkFontFamily}" font-weight="${cfg.watermarkFontWeight}" letter-spacing="${cfg.watermarkLetterSpacing}" font-size="140">${safeText}</text>
    </svg>
  </div>`;
}

/**
 * Universal React Watermark component used across Invoice Preview, Template Canvas,
 * and Document Settings Live Preview.
 * Floating transparent watermark overlay with mix-blend-mode multiply.
 */
export function DocumentWatermarkDisplay({
  config,
  scale = 1,
  className = '',
}: {
  config?: any;
  scale?: number;
  className?: string;
}) {
  const cfg = resolveWatermarkConfig(config);
  if (!cfg.showWatermark) return null;

  const opacityVal = cfg.watermarkOpacity / 100;
  const zIndexVal = 15; // Floating transparent watermark overlay with mix-blend-mode multiply

  const posStyle = getWatermarkPlacementStyles(cfg.watermarkPosition, cfg.watermarkRotation);

  const widthVal = formatPercentDimension(cfg.watermarkType === 'image' ? (cfg.watermarkImageWidth || cfg.watermarkWidth) : cfg.watermarkWidth, '60%');
  const rawHeight = cfg.watermarkType === 'image' ? (cfg.watermarkImageHeight || cfg.watermarkHeight) : cfg.watermarkHeight;
  const heightVal = rawHeight && String(rawHeight).toLowerCase() !== 'auto' ? formatPercentDimension(rawHeight, 'auto') : 'auto';

  if (cfg.watermarkType === 'image' && cfg.watermarkImageUrl) {
    return (
      <div
        data-document-watermark="true"
        className={`absolute pointer-events-none select-none overflow-visible flex items-center justify-center ${className}`}
        style={{
          ...posStyle,
          width: widthVal,
          height: heightVal,
          zIndex: zIndexVal,
          opacity: opacityVal,
          mixBlendMode: 'multiply',
          pointerEvents: 'none',
        }}
      >
        <img
          src={cfg.watermarkImageUrl}
          alt="Watermark"
          style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            objectFit: 'contain',
            mixBlendMode: 'multiply',
            filter: cfg.watermarkGrayscale ? 'grayscale(100%)' : undefined,
          }}
        />
      </div>
    );
  }

  const displayText = cfg.watermarkUppercase ? cfg.watermarkText.toUpperCase() : cfg.watermarkText;

  return (
    <div
      data-document-watermark="true"
      className={`absolute pointer-events-none select-none overflow-visible flex items-center justify-center ${className}`}
      style={{
        ...posStyle,
        width: widthVal,
        height: heightVal,
        aspectRatio: cfg.watermarkType === 'text' && heightVal === 'auto' ? '1000 / 260' : undefined,
        zIndex: zIndexVal,
        opacity: opacityVal,
        mixBlendMode: 'multiply',
        pointerEvents: 'none',
      }}
    >
      <svg viewBox="0 0 1000 260" style={{ width: '100%', height: '100%', overflow: 'visible' }} xmlns="http://www.w3.org/2000/svg">
        <text
          x="500"
          y="140"
          textAnchor="middle"
          dominantBaseline="middle"
          fill={cfg.watermarkColor}
          fontFamily={cfg.watermarkFontFamily}
          fontWeight={cfg.watermarkFontWeight}
          letterSpacing={cfg.watermarkLetterSpacing}
          fontSize="140"
        >
          {displayText}
        </text>
      </svg>
    </div>
  );
}
