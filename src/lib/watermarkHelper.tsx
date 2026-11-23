import React from 'react';

export type WatermarkType = 'text' | 'image';

export type WatermarkPosition =
  | 'center'
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'tiled';

export type WatermarkLayer = 'behind' | 'in-front';

export interface DocumentWatermarkConfig {
  showWatermark?: boolean;
  watermarkType?: WatermarkType;
  // Text options
  watermarkText?: string;
  watermarkFontSize?: number; // e.g. 48, 72, 90, 110, 140
  watermarkFontFamily?: string; // 'monospace', 'sans-serif', 'serif', 'Impact, sans-serif'
  watermarkFontWeight?: string; // 'normal', 'bold', '900'
  watermarkLetterSpacing?: string; // '0px', '4px', '8px', '12px'
  watermarkColor?: string; // '#64748b', '#2563eb', '#e11d48', etc.
  watermarkUppercase?: boolean;
  watermarkWidth?: number | string; // Custom box/container width in px or % (e.g. 300, '100%', 'auto')
  watermarkHeight?: number | string; // Custom box/container height in px or % (e.g. 200, 'auto')
  // Image options
  watermarkImageUrl?: string;
  watermarkImageWidth?: number | string; // e.g. 140, 240, 320, 480, '100%'
  watermarkImageHeight?: number | string; // e.g. 140, 240, 320, 'auto', '100%'
  watermarkObjectFit?: 'contain' | 'cover' | 'fill' | 'scale-down';
  watermarkGrayscale?: boolean;
  // Style & Placement options
  watermarkOpacity?: number; // 0 to 100
  watermarkRotation?: number; // degrees, e.g. -45, -35, 0, 45, 90
  watermarkPosition?: WatermarkPosition;
  watermarkLayer?: WatermarkLayer;
}

export const DEFAULT_WATERMARK_CONFIG: Required<DocumentWatermarkConfig> = {
  showWatermark: false,
  watermarkType: 'text',
  watermarkText: 'ORIGINAL',
  watermarkFontSize: 110,
  watermarkFontFamily: 'monospace',
  watermarkFontWeight: '900',
  watermarkLetterSpacing: '10px',
  watermarkColor: '#64748b',
  watermarkUppercase: true,
  watermarkWidth: 'auto',
  watermarkHeight: 'auto',
  watermarkImageUrl: '',
  watermarkImageWidth: 280,
  watermarkImageHeight: 'auto',
  watermarkObjectFit: 'contain',
  watermarkGrayscale: false,
  watermarkOpacity: 18,
  watermarkRotation: -35,
  watermarkPosition: 'center',
  watermarkLayer: 'in-front',
};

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
    watermarkWidth: b.watermarkWidth !== undefined && b.watermarkWidth !== null && b.watermarkWidth !== '' ? b.watermarkWidth : DEFAULT_WATERMARK_CONFIG.watermarkWidth,
    watermarkHeight: b.watermarkHeight !== undefined && b.watermarkHeight !== null && b.watermarkHeight !== '' ? b.watermarkHeight : DEFAULT_WATERMARK_CONFIG.watermarkHeight,
    watermarkImageUrl: b.watermarkImageUrl || '',
    watermarkImageWidth: b.watermarkImageWidth !== undefined && b.watermarkImageWidth !== null && b.watermarkImageWidth !== '' ? b.watermarkImageWidth : DEFAULT_WATERMARK_CONFIG.watermarkImageWidth,
    watermarkImageHeight: b.watermarkImageHeight !== undefined && b.watermarkImageHeight !== null && b.watermarkImageHeight !== '' ? b.watermarkImageHeight : DEFAULT_WATERMARK_CONFIG.watermarkImageHeight,
    watermarkObjectFit: b.watermarkObjectFit || DEFAULT_WATERMARK_CONFIG.watermarkObjectFit,
    watermarkGrayscale: Boolean(b.watermarkGrayscale),
    watermarkOpacity: resolvedOpacity,
    watermarkRotation: typeof b.watermarkRotation === 'number' ? b.watermarkRotation : DEFAULT_WATERMARK_CONFIG.watermarkRotation,
    watermarkPosition: (b.watermarkPosition as WatermarkPosition) || DEFAULT_WATERMARK_CONFIG.watermarkPosition,
    watermarkLayer: b.watermarkLayer === 'behind' ? 'behind' : 'in-front',
  };
}

/**
 * Returns CSS position styles based on position mode and rotation angle.
 */
export function getWatermarkPlacementStyles(
  position: WatermarkPosition,
  rotation: number
): React.CSSProperties {
  switch (position) {
    case 'top-left':
      return {
        top: '40px',
        left: '40px',
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'top left',
      };
    case 'top-center':
      return {
        top: '40px',
        left: '50%',
        transform: `translate(-50%, 0) rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      };
    case 'top-right':
      return {
        top: '40px',
        right: '40px',
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'top right',
      };
    case 'center-left':
      return {
        top: '50%',
        left: '40px',
        transform: `translate(0, -50%) rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      };
    case 'center-right':
      return {
        top: '50%',
        right: '40px',
        transform: `translate(0, -50%) rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      };
    case 'bottom-left':
      return {
        bottom: '40px',
        left: '40px',
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'bottom left',
      };
    case 'bottom-center':
      return {
        bottom: '40px',
        left: '50%',
        transform: `translate(-50%, 0) rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      };
    case 'bottom-right':
      return {
        bottom: '40px',
        right: '40px',
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'bottom right',
      };
    case 'center':
    default:
      return {
        top: '50%',
        left: '50%',
        transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
        transformOrigin: 'center center',
      };
  }
}

/**
 * Generates an SVG Data URI for repeating tiled text watermarks.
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
 * Formats width or height value into valid CSS unit string (px, %, or auto).
 */
export function formatDimensionCss(val: number | string | undefined, defaultVal = 'auto', scale = 1): string {
  if (val === undefined || val === null || val === '') return defaultVal;
  if (typeof val === 'number') {
    return `${Math.round(val * scale)}px`;
  }
  const s = String(val).trim();
  if (s === 'auto' || s === 'inherit' || s === 'initial') return s;
  if (s.endsWith('%') || s.endsWith('vw') || s.endsWith('vh') || s.endsWith('em') || s.endsWith('rem')) return s;
  const num = parseFloat(s);
  if (!isNaN(num)) {
    return `${Math.round(num * scale)}px`;
  }
  return s;
}

/**
 * Generates standalone HTML string for embedding watermarks into print windows,
 * compiled documents, or server PDF exports.
 */
export function generateWatermarkHtml(rawConfig?: any): string {
  const cfg = resolveWatermarkConfig(rawConfig);
  if (!cfg.showWatermark) return '';

  const opacityVal = cfg.watermarkOpacity / 100;
  const zIndexVal = cfg.watermarkLayer === 'behind' ? 0 : 20;

  const imgWidthCss = formatDimensionCss(cfg.watermarkImageWidth, '280px');
  const imgHeightCss = formatDimensionCss(cfg.watermarkImageHeight, 'auto');
  const objectFitCss = cfg.watermarkObjectFit || 'contain';

  if (cfg.watermarkPosition === 'tiled') {
    if (cfg.watermarkType === 'image' && cfg.watermarkImageUrl) {
      return `<div class="watermark-overlay" data-watermark="tiled-image" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: ${zIndexVal}; opacity: ${opacityVal}; background-image: url('${cfg.watermarkImageUrl}'); background-repeat: repeat; background-size: ${imgWidthCss} ${imgHeightCss}; ${cfg.watermarkGrayscale ? 'filter: grayscale(100%);' : ''}"></div>`;
    } else {
      const displayText = cfg.watermarkUppercase ? cfg.watermarkText.toUpperCase() : cfg.watermarkText;
      const tileUri = createTiledTextSvgUri(
        displayText,
        cfg.watermarkColor,
        opacityVal,
        cfg.watermarkRotation,
        cfg.watermarkFontFamily,
        cfg.watermarkFontWeight
      );
      return `<div class="watermark-overlay" data-watermark="tiled-text" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: ${zIndexVal}; background-image: url('${tileUri}'); background-repeat: repeat;"></div>`;
    }
  }

  // Positioned watermark
  const posStyle = getWatermarkPlacementStyles(cfg.watermarkPosition, cfg.watermarkRotation);
  const styleEntries = Object.entries(posStyle)
    .map(([k, v]) => `${k.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${v};`)
    .join(' ');

  if (cfg.watermarkType === 'image' && cfg.watermarkImageUrl) {
    return `<div class="watermark-overlay" data-watermark="image" style="position: absolute; pointer-events: none; z-index: ${zIndexVal}; opacity: ${opacityVal}; ${styleEntries} display: flex; align-items: center; justify-content: center; user-select: none;"><img src="${cfg.watermarkImageUrl}" style="width: ${imgWidthCss}; height: ${imgHeightCss}; max-width: 100%; object-fit: ${objectFitCss}; display: block; ${cfg.watermarkGrayscale ? 'filter: grayscale(100%);' : ''}" /></div>`;
  }

  const displayText = cfg.watermarkUppercase ? cfg.watermarkText.toUpperCase() : cfg.watermarkText;
  const boxWidthStyle = cfg.watermarkWidth && cfg.watermarkWidth !== 'auto' ? `width: ${formatDimensionCss(cfg.watermarkWidth, 'auto')}; max-width: 100%;` : '';
  const boxHeightStyle = cfg.watermarkHeight && cfg.watermarkHeight !== 'auto' ? `height: ${formatDimensionCss(cfg.watermarkHeight, 'auto')};` : '';
  const whiteSpaceStyle = cfg.watermarkWidth && cfg.watermarkWidth !== 'auto' ? 'white-space: normal; text-align: center;' : 'white-space: nowrap;';

  return `<div class="watermark-overlay" data-watermark="text" style="position: absolute; pointer-events: none; z-index: ${zIndexVal}; opacity: ${opacityVal}; color: ${cfg.watermarkColor}; font-size: ${cfg.watermarkFontSize}px; font-family: ${cfg.watermarkFontFamily}; font-weight: ${cfg.watermarkFontWeight}; letter-spacing: ${cfg.watermarkLetterSpacing}; ${boxWidthStyle} ${boxHeightStyle} ${styleEntries} ${whiteSpaceStyle} user-select: none;">${displayText}</div>`;
}

/**
 * Universal React Watermark component used across Invoice Preview, Template Canvas,
 * and Document Settings Live Preview.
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
  const zIndexVal = cfg.watermarkLayer === 'behind' ? 0 : 20;

  const imgWidthCss = formatDimensionCss(cfg.watermarkImageWidth, '280px', scale);
  const imgHeightCss = formatDimensionCss(cfg.watermarkImageHeight, 'auto', scale);
  const objectFitCss = cfg.watermarkObjectFit || 'contain';

  if (cfg.watermarkPosition === 'tiled') {
    if (cfg.watermarkType === 'image' && cfg.watermarkImageUrl) {
      return (
        <div
          data-document-watermark="true"
          className={`absolute inset-0 pointer-events-none select-none overflow-hidden ${className}`}
          style={{
            zIndex: zIndexVal,
            opacity: opacityVal,
            backgroundImage: `url('${cfg.watermarkImageUrl}')`,
            backgroundRepeat: 'repeat',
            backgroundSize: `${imgWidthCss} ${imgHeightCss}`,
            filter: cfg.watermarkGrayscale ? 'grayscale(100%)' : undefined,
          }}
        />
      );
    }

    const displayText = cfg.watermarkUppercase ? cfg.watermarkText.toUpperCase() : cfg.watermarkText;
    const tileUri = createTiledTextSvgUri(
      displayText,
      cfg.watermarkColor,
      opacityVal,
      cfg.watermarkRotation,
      cfg.watermarkFontFamily,
      cfg.watermarkFontWeight
    );

    return (
      <div
        data-document-watermark="true"
        className={`absolute inset-0 pointer-events-none select-none overflow-hidden ${className}`}
        style={{
          zIndex: zIndexVal,
          backgroundImage: `url('${tileUri}')`,
          backgroundRepeat: 'repeat',
        }}
      />
    );
  }

  // Discrete single positioned watermark
  const posStyle = getWatermarkPlacementStyles(cfg.watermarkPosition, cfg.watermarkRotation);

  if (cfg.watermarkType === 'image' && cfg.watermarkImageUrl) {
    return (
      <div
        data-document-watermark="true"
        className={`absolute pointer-events-none select-none overflow-visible flex items-center justify-center ${className}`}
        style={{
          zIndex: zIndexVal,
          opacity: opacityVal,
          ...posStyle,
        }}
      >
        <img
          src={cfg.watermarkImageUrl}
          alt="Watermark"
          style={{
            width: imgWidthCss,
            height: imgHeightCss,
            maxWidth: '100%',
            objectFit: objectFitCss,
            filter: cfg.watermarkGrayscale ? 'grayscale(100%)' : undefined,
          }}
        />
      </div>
    );
  }

  const displayText = cfg.watermarkUppercase ? cfg.watermarkText.toUpperCase() : cfg.watermarkText;
  const scaledFontSize = Math.max(12, Math.round(cfg.watermarkFontSize * scale));
  const boxWidthStyle = cfg.watermarkWidth && cfg.watermarkWidth !== 'auto' ? { width: formatDimensionCss(cfg.watermarkWidth, 'auto', scale), maxWidth: '100%' } : {};
  const boxHeightStyle = cfg.watermarkHeight && cfg.watermarkHeight !== 'auto' ? { height: formatDimensionCss(cfg.watermarkHeight, 'auto', scale) } : {};
  const whiteSpaceStyle = cfg.watermarkWidth && cfg.watermarkWidth !== 'auto' ? 'normal' : 'nowrap';

  return (
    <div
      data-document-watermark="true"
      className={`absolute pointer-events-none select-none overflow-visible flex items-center justify-center ${className}`}
      style={{
        zIndex: zIndexVal,
        opacity: opacityVal,
        color: cfg.watermarkColor,
        fontSize: `${scaledFontSize}px`,
        fontFamily: cfg.watermarkFontFamily,
        fontWeight: cfg.watermarkFontWeight,
        letterSpacing: cfg.watermarkLetterSpacing,
        ...boxWidthStyle,
        ...boxHeightStyle,
        ...posStyle,
        whiteSpace: whiteSpaceStyle as any,
        textAlign: 'center',
      }}
    >
      {displayText}
    </div>
  );
}
