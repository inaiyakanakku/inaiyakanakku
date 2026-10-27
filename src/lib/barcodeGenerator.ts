/**
 * Universal Code 128 Barcode Generator (ISO/IEC 15417)
 * Produces razor-sharp SVG elements, SVG strings, and PNG data URLs
 * for product packaging, inventory tracking, and invoice printing.
 */

const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", // 0-9
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", // 10-19
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", // 20-29
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", // 30-39
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", // 40-49
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", // 50-59
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", // 60-69
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", // 70-79
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", // 80-89
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", // 90-99
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112"                               // 100-106
];

const START_B = 104;
const STOP = 106;

export interface BarcodeOptions {
  barWidth?: number; // Width of a single module in px (default 2)
  height?: number; // Height of bars in px (default 50)
  includeText?: boolean; // Show human readable text below bars (default true)
  margin?: number; // Quiet zone padding around barcode (default 10)
  color?: string; // Bar color (default #000000)
  bgColor?: string; // Background color (default #ffffff)
}

/**
 * Encodes an ASCII string into Code 128 (Subset B) pattern sequences
 */
export function encodeCode128(text: string): string[] {
  const cleanText = text.replace(/[^\x20-\x7E]/g, '');
  if (!cleanText) return [];

  const codes: number[] = [START_B];
  let checkSum = START_B;

  for (let i = 0; i < cleanText.length; i++) {
    const code = cleanText.charCodeAt(i) - 32;
    codes.push(code);
    checkSum += code * (i + 1);
  }

  codes.push(checkSum % 103);
  codes.push(STOP);

  return codes.map((c) => CODE128_PATTERNS[c]);
}

/**
 * Generates an SVG string representation of the barcode
 */
export function generateBarcodeSVG(text: string, options: BarcodeOptions = {}): string {
  const {
    barWidth = 2,
    height = 50,
    includeText = true,
    margin = 12,
    color = '#111827',
    bgColor = '#ffffff',
  } = options;

  const patterns = encodeCode128(text);
  if (patterns.length === 0) return '';

  // Calculate total modules
  let totalModules = 0;
  for (const pattern of patterns) {
    for (const char of pattern) {
      totalModules += parseInt(char, 10);
    }
  }

  const svgWidth = totalModules * barWidth + margin * 2;
  const textHeight = includeText ? 18 : 0;
  const svgHeight = height + textHeight + margin * 2;

  let rects = '';
  let currentX = margin;

  for (const pattern of patterns) {
    let isBar = true;
    for (const widthChar of pattern) {
      const w = parseInt(widthChar, 10) * barWidth;
      if (isBar) {
        rects += `<rect x="${currentX}" y="${margin}" width="${w}" height="${height}" fill="${color}" />`;
      }
      currentX += w;
      isBar = !isBar;
    }
  }

  let textElement = '';
  if (includeText) {
    const textY = margin + height + 14;
    textElement = `<text x="${svgWidth / 2}" y="${textY}" text-anchor="middle" font-family="monospace, monospace" font-size="12" font-weight="600" fill="${color}" letter-spacing="2">${text}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}">
    <rect width="${svgWidth}" height="${svgHeight}" fill="${bgColor}" />
    ${rects}
    ${textElement}
  </svg>`;
}

/**
 * Generates a PNG Data URL using HTML Canvas
 */
export function generateBarcodeDataURL(text: string, options: BarcodeOptions = {}): string {
  if (typeof document === 'undefined') {
    // Return SVG data URL fallback in SSR/test environment
    const svg = generateBarcodeSVG(text, options);
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  const {
    barWidth = 2,
    height = 50,
    includeText = true,
    margin = 12,
    color = '#111827',
    bgColor = '#ffffff',
  } = options;

  const patterns = encodeCode128(text);
  if (patterns.length === 0) return '';

  let totalModules = 0;
  for (const pattern of patterns) {
    for (const char of pattern) {
      totalModules += parseInt(char, 10);
    }
  }

  const canvasWidth = totalModules * barWidth + margin * 2;
  const textHeight = includeText ? 18 : 0;
  const canvasHeight = height + textHeight + margin * 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Bars
  ctx.fillStyle = color;
  let currentX = margin;

  for (const pattern of patterns) {
    let isBar = true;
    for (const widthChar of pattern) {
      const w = parseInt(widthChar, 10) * barWidth;
      if (isBar) {
        ctx.fillRect(currentX, margin, w, height);
      }
      currentX += w;
      isBar = !isBar;
    }
  }

  // Text
  if (includeText) {
    ctx.font = '600 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, canvasWidth / 2, margin + height + 14);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Utility to download the barcode as a PNG image file
 */
export function downloadBarcodeImage(text: string, filename?: string, options: BarcodeOptions = {}) {
  const dataUrl = generateBarcodeDataURL(text, options);
  if (!dataUrl) return;

  const safeFilename = (filename || `barcode-${text}`).replace(/[^a-zA-Z0-9_-]/g, '_');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${safeFilename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Generates a clean random SKU/Barcode if none provided
 */
export function generateRandomSku(prefix = 'SKU'): string {
  const randNum = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${randNum}`;
}

export const generateBarcodeDataUrl = generateBarcodeDataURL;
