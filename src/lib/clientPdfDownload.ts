// `html2canvas-pro` and `jspdf` are lazy-loaded only when fallback canvas PDF rendering runs.

export interface ClientPdfRenderOptions {
  pageSize?: string;
  orientation?: string;
}

export interface DownloadGeneratedDocumentPdfParams {
  token?: string;
  filename: string;
  generatePayload: Record<string, any>;
  pageSize?: string;
  orientation?: string;
  fallbackHtml?: string;
  sourceElement?: HTMLElement | null;
}

const PDF_PAGE_MM: Record<string, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  A5: { w: 148, h: 210 },
  LETTER: { w: 215.9, h: 279.4 },
  THERMAL_58MM: { w: 58, h: 200 },
  THERMAL_80MM: { w: 80, h: 297 },
};

/**
 * Triggers a clean browser file download for a binary Blob without popup blockers.
 */
export function triggerBlobDownload(blob: Blob, filenameWithExt: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filenameWithExt;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

/**
 * Resolves PDF page size & CSS capture viewport width matching server Print Preview geometry.
 */
export function resolvePdfPageGeometry(pageSize = 'A4', orientation = 'PORTRAIT') {
  const key = String(pageSize || 'A4').toUpperCase();
  const orient = String(orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'landscape' : 'portrait';
  const base = PDF_PAGE_MM[key] || PDF_PAGE_MM.A4;
  const isThermal = key.includes('THERMAL');
  const widthMm = orient === 'landscape' && !isThermal ? base.h : base.w;
  const heightMm = orient === 'landscape' && !isThermal ? base.w : base.h;
  const cssWidthPx = isThermal
    ? Math.round((widthMm / 25.4) * 96)
    : orient === 'landscape'
      ? 1123
      : 794;
  return { key, orient, isThermal, widthMm, heightMm, cssWidthPx };
}

/**
 * Sanitizes and normalizes document HTML layout markup:
 * 1. Resets fixed desktop table widths (e.g. 1266px) to 100% fixed layout so right page margins are never clipped.
 * 2. Enforces overflow containment on table cells (td, th) so columns never bleed across borders.
 * 3. Removes stray empty toolbar font spans.
 * 4. Sizes and clamps image-text blocks (logo 54x54, text wrapping cleanly with word-break).
 */
function findMatchingDiv(html: string, startIndex: number): number {
  let depth = 0;
  let i = startIndex;
  const len = html.length;
  while (i < len) {
    if (html.startsWith('<div', i)) {
      depth++;
      i += 4;
    } else if (html.startsWith('</div>', i)) {
      depth--;
      if (depth === 0) {
        return i + 6;
      }
      i += 6;
    } else {
      i++;
    }
  }
  return -1;
}

/**
 * Sanitizes and normalizes document HTML layout markup:
 * 1. Resets fixed desktop table widths (e.g. 1266px) to 100% fixed layout so right page margins are never clipped.
 * 2. Enforces overflow containment on table cells (td, th) so columns never bleed across borders.
 * 3. Removes stray empty toolbar font spans.
 * 4. Sizes and clamps image-text blocks (logo 54x54, text wrapping cleanly with word-break).
 */
export function sanitizeDocumentHtml(rawHtml: string): string {
  let s = String(rawHtml || '');

  // 0. Strip dangerous XSS tags, inline event handlers, and javascript:/vbscript:/data:text/html URIs
  s = s
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<(iframe|object|embed|applet|base|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?:iframe|object|embed|applet|base|meta)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[\s\S]*?\2/gi, '$1=$2#$2');

  // 1. Sanitize all table elements: force 100% width, table-layout fixed, max-width 100%
  // Preserving borders, backgrounds, margins, padding, and border-radius.
  // Tables with border-radius or explicit separate collapse KEEP border-collapse: separate; border-spacing: 0;
  // so rounded corners and outer table borders are never stripped by Chromium collapse algorithms.
  s = s.replace(/<table\b([^>]*)>/gi, (_match: string, attrs: string) => {
    const styleMatch = attrs.match(/(?:^|\s)style\s*=\s*(["\x27])([\s\S]*?)\1/i);
    const originalStyle = styleMatch ? styleMatch[2] : '';
    const cleanAttrs = attrs.replace(/(?:^|\s)style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();

    const isSeparateOrRounded = /border-collapse\s*:\s*separate/i.test(originalStyle) || /(?:^|;)\s*border-radius\s*:\s*[1-9]/i.test(originalStyle) || /data-border-radius\s*=\s*["']?[1-9]/i.test(attrs);
    const collapseRule = isSeparateOrRounded ? 'border-collapse: separate; border-spacing: 0;' : 'border-collapse: collapse;';

    let cleanedStyle = originalStyle
      .replace(/(?:^|;)\s*width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*max-width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*table-layout\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*box-sizing\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*border-collapse\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*border-spacing\s*:\s*[^;]+/gi, '');

    if (!/data-custom-bg=["']true["']/i.test(attrs)) {
      cleanedStyle = cleanedStyle.replace(/(?:^|;)\s*background(?:-color)?\s*:\s*(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\)|#f8fafc|rgb\(250,\s*250,\s*250\))\s*(?:!important)?/gi, '; background-color: transparent');
    }

    cleanedStyle = cleanedStyle.trim().replace(/^;+|;+$/g, '');

    if (cleanedStyle) cleanedStyle += '; ';

    const combinedStyle = `width: 100%; max-width: 100%; table-layout: fixed; box-sizing: border-box; ${collapseRule} ${cleanedStyle}`.trim();
    return `<table ${cleanAttrs} style="${combinedStyle}">`;
  });

  // 2. Sanitize td/th cells: ensure overflow: visible (to prevent clipping cell borders) and word-break: break-word
  s = s.replace(/<(td|th)\b([^>]*)>/gi, (_match: string, tag: string, attrs: string) => {
    let cleanAttrs = attrs;
    const isCustomBg = /data-custom-bg=["']true["']/i.test(attrs) || /data-alt-row=["']true["']/i.test(attrs);
    if (/(?:^|\s)style\s*=\s*(["\x27])/i.test(cleanAttrs)) {
      cleanAttrs = cleanAttrs.replace(/(?:^|\s)style\s*=\s*(["\x27])([\s\S]*?)\1/i, (_m: string, q: string, styleBody: string) => {
        let cleaned = styleBody
          .replace(/overflow\s*:\s*hidden;?/gi, '')
          .replace(/word-break\s*:\s*[^;]+;?/gi, '')
          .replace(/overflow-wrap\s*:\s*[^;]+;?/gi, '');
        if (!isCustomBg) {
          cleaned = cleaned.replace(/(?:^|;)\s*background(?:-color)?\s*:\s*(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\))\s*(?:!important)?/gi, '; background-color: transparent');
        }
        cleaned = cleaned.trim();
        const sep = cleaned && !cleaned.endsWith(';') ? '; ' : (cleaned ? ' ' : '');
        return ` style=${q}${cleaned}${sep}overflow: visible; word-break: break-word; overflow-wrap: break-word; box-sizing: border-box; vertical-align: top;${q}`;
      });
    } else {
      cleanAttrs += ' style="overflow: visible; word-break: break-word; overflow-wrap: break-word; box-sizing: border-box; vertical-align: top;"';
    }
    cleanAttrs = cleanAttrs.trim();
    return `<${tag} ${cleanAttrs}>`;
  });

  // 2b. Sanitize tr rows: ensure transparent background unless marked with data-custom-bg="true" or data-alt-row="true"
  s = s.replace(/<tr\b([^>]*)>/gi, (match: string, attrs: string) => {
    if (/data-custom-bg=["']true["']/i.test(attrs) || /data-alt-row=["']true["']/i.test(attrs)) return match;
    let cleanAttrs = attrs;
    if (/(?:^|\s)style\s*=\s*(["\x27])/i.test(cleanAttrs)) {
      cleanAttrs = cleanAttrs.replace(/(?:^|\s)style\s*=\s*(["\x27])([\s\S]*?)\1/i, (_m: string, q: string, styleBody: string) => {
        const cleaned = styleBody
          .replace(/(?:^|;)\s*background(?:-color)?\s*:\s*(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\))\s*(?:!important)?/gi, '; background-color: transparent')
          .trim();
        return ` style=${q}${cleaned}${q}`;
      });
      return `<tr ${cleanAttrs.trim()}>`;
    }
    return match;
  });

  // 3. Remove stray empty spans (from font toolbar changes)
  s = s.replace(/<span\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/span>/gi, '');

  // 4. Transform [data-block="image-text"] blocks with structural div boundary isolation
  const marker = 'data-block="image-text"';
  let result = '';
  let curr = 0;

  while (curr < s.length) {
    const idx = s.indexOf(marker, curr);
    if (idx === -1) {
      result += s.slice(curr);
      break;
    }

    const blockStart = s.lastIndexOf('<div', idx);
    if (blockStart === -1) {
      result += s.slice(curr, idx + marker.length);
      curr = idx + marker.length;
      continue;
    }

    result += s.slice(curr, blockStart);

    const blockEnd = findMatchingDiv(s, blockStart);
    if (blockEnd === -1) {
      result += s.slice(blockStart);
      break;
    }

    const blockHtml = s.slice(blockStart, blockEnd);
    const tagEnd = blockHtml.indexOf('>');
    let openTag = blockHtml.slice(0, tagEnd + 1);
    const innerHtml = blockHtml.slice(tagEnd + 1, blockHtml.length - 6);

    const styleMatch = openTag.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
    const originalStyle = styleMatch ? styleMatch[2] : '';
    const padAttrMatch = openTag.match(/data-component-padding\s*=\s*(["\x27])([\s\S]*?)\1/i);
    const attrPad = padAttrMatch ? padAttrMatch[2].trim() : '';

    // Extract any existing padding rules from originalStyle
    let padTop = '';
    let padRight = '';
    let padBottom = '';
    let padLeft = '';
    let padGeneral = '';

    const ptMatch = originalStyle.match(/(?:^|;)\s*padding-top\s*:\s*([^;!]+)/i);
    const prMatch = originalStyle.match(/(?:^|;)\s*padding-right\s*:\s*([^;!]+)/i);
    const pbMatch = originalStyle.match(/(?:^|;)\s*padding-bottom\s*:\s*([^;!]+)/i);
    const plMatch = originalStyle.match(/(?:^|;)\s*padding-left\s*:\s*([^;!]+)/i);
    const padMatch = originalStyle.match(/(?:^|;)\s*padding\s*:\s*([^;!]+)/i);

    if (ptMatch) padTop = ptMatch[1].trim();
    if (prMatch) padRight = prMatch[1].trim();
    if (pbMatch) padBottom = pbMatch[1].trim();
    if (plMatch) padLeft = plMatch[1].trim();
    if (padMatch) padGeneral = padMatch[1].trim();

    // If data-component-padding is provided, it takes authoritative priority
    if (attrPad) {
      const parts = attrPad.split(/\s+/).filter(Boolean);
      if (parts.length === 4) {
        padTop = parts[0];
        padRight = parts[1];
        padBottom = parts[2];
        padLeft = parts[3];
        padGeneral = '';
      } else if (parts.length === 2) {
        padTop = parts[0];
        padRight = parts[1];
        padBottom = parts[0];
        padLeft = parts[1];
        padGeneral = '';
      } else if (parts.length === 1) {
        padGeneral = parts[0];
        padTop = '';
        padRight = '';
        padBottom = '';
        padLeft = '';
      }
    }

    let paddingCss = '';
    if (padTop || padRight || padBottom || padLeft) {
      paddingCss = `padding-top: ${padTop || '0px'} !important; padding-right: ${padRight || '0px'} !important; padding-bottom: ${padBottom || '0px'} !important; padding-left: ${padLeft || '0px'} !important; `;
    } else if (padGeneral) {
      paddingCss = `padding: ${padGeneral} !important; `;
    }

    // Preserve custom styles (background, margin, border, border-radius)
    let preservedStyle = originalStyle
      .replace(/(?:^|;)\s*display\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*flex-direction\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*align-items\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*gap\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*max-width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*min-width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*box-sizing\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*overflow\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*padding(?:-top|-right|-bottom|-left)?\s*:\s*[^;]+/gi, '')
      .trim();
    if (preservedStyle && !preservedStyle.endsWith(';')) preservedStyle += '; ';
    else if (preservedStyle) preservedStyle += ' ';

    let cleanOpen = openTag.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
    if (cleanOpen.endsWith('>')) cleanOpen = cleanOpen.slice(0, -1).trim();
    cleanOpen += ` style="display: flex; flex-direction: row; align-items: flex-start; gap: 10px; width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box !important; overflow: hidden; ${paddingCss}${preservedStyle}">`;

    let cleanInner = innerHtml.replace(/<span\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/span>/gi, '');

    // Image container div: match first child div that contains img, preserve custom width/flex or fallback to 54px
    const isCustomResizedBlock = /data-custom-resized\s*=\s*["']true["']/i.test(openTag) || /data-custom-width\s*=/i.test(innerHtml);
    let resolvedImageWidth = '54px';
    cleanInner = cleanInner.replace(/(<div\b)([^>]*)(>[\s\S]*?<img\b)/i, (_m2: string, divStart: string, attrs: string, divEnd: string) => {
      const styleM = attrs.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
      const origStyle = styleM ? styleM[2] : '';
      const wMatch = origStyle.match(/(?:^|;)\s*width\s*:\s*([^;!]+)/i);
      const flexMatch = origStyle.match(/(?:^|;)\s*flex\s*:\s*([^;!]+)/i);

      let colWidth = '54px';
      let colFlex = '0 0 54px';
      if (wMatch && wMatch[1].trim() !== 'auto') {
        colWidth = wMatch[1].trim();
        colFlex = flexMatch ? flexMatch[1].trim() : `0 0 ${colWidth}`;
      } else if (flexMatch) {
        colFlex = flexMatch[1].trim();
        const fParts = colFlex.split(/\s+/);
        if (fParts[2] && fParts[2] !== '0%' && fParts[2] !== 'auto') {
          colWidth = fParts[2];
        }
      }
      resolvedImageWidth = colWidth;

      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      return `${divStart} ${cleanAttrs} data-image-col="true" style="flex: ${colFlex}; width: ${colWidth}; max-width: ${colWidth}; min-width: 0; height: auto; max-height: none; box-sizing: border-box; overflow: hidden; align-self: flex-start;"${divEnd}`;
    });

    // Image tag: preserve custom resized dimensions if explicitly set, otherwise bound safely inside column
    cleanInner = cleanInner.replace(/(<img\b)([^>]*)(>)/i, (_m2: string, imgStart: string, attrs: string, imgEnd: string) => {
      const imgStyleM = attrs.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
      const origImgStyle = imgStyleM ? imgStyleM[2] : '';
      const imgW = origImgStyle.match(/(?:^|;)\s*width\s*:\s*([^;!]+)/i)?.[1]?.trim();
      const imgH = origImgStyle.match(/(?:^|;)\s*height\s*:\s*([^;!]+)/i)?.[1]?.trim();
      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      if (isCustomResizedBlock || (imgW && imgW !== 'auto')) {
        return `${imgStart} ${cleanAttrs} style="max-width: 100%; max-height: none; width: ${imgW || '100%'}; height: ${imgH || 'auto'}; object-fit: contain; display: block; margin: 0; float: none;"${imgEnd}`;
      }
      return `${imgStart} ${cleanAttrs} style="max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block; margin: 0; float: none;"${imgEnd}`;
    });

    // Text container div: match the sibling div following the image column, clean old style
    cleanInner = cleanInner.replace(/(<\/div>\s*<\/div>\s*<div\b)([^>]*)(>)/i, (_m2: string, divStart: string, attrs: string, divEnd: string) => {
      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      const textMaxW = isCustomResizedBlock ? `calc(100% - ${resolvedImageWidth} - 12px)` : '100%';
      return `${divStart} ${cleanAttrs} data-text-col="true" style="flex: 1 1 0%; min-width: 0; width: auto; max-width: ${textMaxW}; word-break: break-word; overflow-wrap: break-word; overflow: hidden; box-sizing: border-box;"${divEnd}`;
    });

    // Strip display: inline !important inside text container so text wraps cleanly within column
    cleanInner = cleanInner.replace(/display:\s*inline\s*!important/gi, 'display: inline; word-break: break-word; overflow-wrap: break-word; white-space: normal;');

    result += `${cleanOpen}${cleanInner}</div>`;
    curr = blockEnd;
  }

  s = result;

  // 5. Enforce component-level padding for all elements carrying data-component-padding attribute
  s = s.replace(/<([a-zA-Z0-9_-]+)\b([^>]*data-component-padding\s*=\s*(["\x27])([\s\S]*?)\3[^>]*)>/gi, (match: string, tag: string, attrs: string, _q: string, padVal: string) => {
    const rawPad = String(padVal || '').trim();
    if (!rawPad) return match;

    const parts = rawPad.split(/\s+/).filter(Boolean);
    let padStyles = '';
    if (parts.length === 4) {
      padStyles = `padding-top: ${parts[0]} !important; padding-right: ${parts[1]} !important; padding-bottom: ${parts[2]} !important; padding-left: ${parts[3]} !important;`;
    } else if (parts.length === 2) {
      padStyles = `padding-top: ${parts[0]} !important; padding-right: ${parts[1]} !important; padding-bottom: ${parts[0]} !important; padding-left: ${parts[1]} !important;`;
    } else if (parts.length === 1) {
      padStyles = `padding: ${parts[0]} !important;`;
    } else {
      padStyles = `padding: ${rawPad} !important;`;
    }

    const styleMatch = attrs.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
    if (styleMatch) {
      let existingStyle = styleMatch[2]
        .replace(/(?:^|;)\s*padding(?:-top|-right|-bottom|-left)?\s*:\s*[^;]+/gi, '')
        .replace(/(?:^|;)\s*box-sizing\s*:\s*[^;]+/gi, '')
        .trim();
      if (existingStyle && !existingStyle.endsWith(';')) existingStyle += ';';
      const newStyle = `style="${existingStyle ? existingStyle + ' ' : ''}${padStyles} box-sizing: border-box !important;"`;
      const cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/i, newStyle);
      return `<${tag} ${cleanAttrs}>`;
    } else {
      return `<${tag} ${attrs} style="${padStyles} box-sizing: border-box !important;">`;
    }
  });

  // Ensure inner elements in company text wrap properly everywhere
  s = s.replace(/display:\s*inline\s*!important/gi, 'display: inline; word-break: break-word; overflow-wrap: break-word; white-space: normal;');

  return s;
}

/**
 * Injects print-preview CSS parity overrides & same-origin <base> into compiled document HTML before client capture.
 */
export function prepareHtmlForClientPdfCapture(rawHtml: string, opts: ClientPdfRenderOptions = {}): string {
  const { widthMm, cssWidthPx, isThermal } = resolvePdfPageGeometry(opts.pageSize, opts.orientation);
  // Strip <script> tags during static capture so external/inline script handlers don't interfere
  const raw = sanitizeDocumentHtml(String(rawHtml || '').replace(/<script\b[\s\S]*?<\/script>/gi, ''));
  const isSwipeSheet = /swipe-invoice-sheet/i.test(raw);
  let pageMarginCss = isThermal ? '3mm' : isSwipeSheet ? '0' : '24px';
  const docMarginMatch = raw.match(/--document-margin\s*:\s*([^;}\s]+)/i);
  const pageMarginMatch = raw.match(/@page\s*\{[^}]*?margin\s*:\s*([^;}]+)[;}]/i);
  if (docMarginMatch) {
    const val = docMarginMatch[1].trim();
    if (val !== '0' && val !== '0px' && val !== '0mm') {
      pageMarginCss = val;
    }
  } else if (pageMarginMatch) {
    const val = pageMarginMatch[1].trim();
    if (val !== '0' && val !== '0px' && val !== '0mm') {
      pageMarginCss = val;
    }
  }

  const originBase =
    typeof window !== 'undefined' && window.location?.origin
      ? `<base href="${window.location.origin}/">`
      : '';

  // Strip external blocking Google Fonts stylesheets and @import rules so capture never stalls;
  // all 30 bundled template TTF fonts are loaded from same-origin /fonts/template-fonts.css.
  const sanitizedRaw = raw
    .replace(/<link\b[^>]*fonts\.googleapis\.com[^>]*>/gi, '')
    .replace(/@import\s+(?:url\(\s*)?["']?https?:\/\/fonts\.googleapis\.com[^;)\n"']*["']?\s*\)?\s*;?/gi, '');

  const parityCss = `
    <link rel="stylesheet" href="/fonts/template-fonts.css" />
    <style id="antigravity-client-pdf-parity">
      *, *::before, *::after { box-sizing: border-box !important; }
      html {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        width: ${cssWidthPx}px !important;
        overflow-x: hidden !important;
      }
      body {
        position: relative !important;
        margin: 0 auto !important;
        padding: ${pageMarginCss} !important;
        background: #ffffff !important;
        width: ${cssWidthPx}px !important;
        max-width: ${cssWidthPx}px !important;
        box-sizing: border-box !important;
        overflow-x: hidden !important;
      }
      .swipe-invoice-sheet {
        width: 100% !important;
        max-width: 100% !important;
        min-height: 0 !important;
        height: auto !important;
        margin: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: flex-start !important;
        box-sizing: border-box !important;
      }
      .swipe-invoice-sheet .footer-sign-row {
        margin-top: auto !important;
      }
      .bank-subgrid {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 3px 12px !important;
        font-size: 10px !important;
      }
      .bank-entry {
        display: flex !important;
        gap: 4px !important;
        overflow: hidden !important;
      }
      .b-lbl {
        font-weight: 600 !important;
        color: #1e293b !important;
        white-space: nowrap !important;
        flex-shrink: 0 !important;
      }
      .b-val {
        color: #334155 !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      th,
      .items-grid-table th,
      table[data-line-items="true"] th,
      thead th {
        white-space: nowrap !important;
        word-break: normal !important;
        overflow-wrap: normal !important;
        vertical-align: middle !important;
      }
      p:not([style*="margin"]),
      h1:not([style*="margin"]),
      h2:not([style*="margin"]),
      h3:not([style*="margin"]),
      h4:not([style*="margin"]) {
        margin: 0;
      }
      p:empty { display: none !important; margin: 0 !important; }
      [data-component-padding] {
        box-sizing: border-box !important;
      }
      table,
      table[data-block="table"],
      table[data-line-items="true"],
      [data-block],
      [data-block="table"],
      [data-block="line-items"],
      [data-block="totals"],
      [data-block="columns"],
      [data-block="image-text"],
      [data-block="text"],
      .items-grid-table,
      .header-grid,
      .totals-bank-grid,
      .footer-sign-row {
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        box-sizing: border-box !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
      }
      table {
        width: 100% !important;
        max-width: 100% !important;
        table-layout: fixed !important;
        box-sizing: border-box !important;
      }
      table:not([data-block="table"]:not([data-line-items="true"])) {
        border-collapse: collapse;
      }
      table[data-block="table"]:not([data-line-items="true"]) {
        border-collapse: collapse;
      }
      table[data-border-radius]:not([data-border-radius="0"]):not([data-border-radius=""]),
      table[style*="border-radius"]:not([style*="border-radius: 0"]):not([style*="border-radius:0"]):not([style*="border-radius: 0px"]):not([style*="border-radius:0px"]) {
        border-collapse: separate !important;
        border-spacing: 0 !important;
        overflow: hidden !important;
      }
      table[data-line-items="true"] {
        border-collapse: collapse !important;
        margin-bottom: 0 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]),
      table[data-line-items="true"][data-border-style="grid"],
      table[data-line-items="true"][data-border-style="vertical"],
      table[data-line-items="true"][data-border-style="outline"] {
        border-collapse: collapse !important;
        margin-bottom: 0 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) {
        border-top: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) {
        border-right: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-bottom="false"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-bottom="false"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-bottom="false"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-bottom="false"]) {
        border-bottom: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) {
        border-left: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > tbody > tr > td:first-child {
        border-left: 1px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > tbody > tr > td:last-child {
        border-right: 1px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th {
        border-top: 1px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="false"],
      table[data-line-items="true"][data-border-style="horizontal"],
      table[data-line-items="true"][data-border-style="borderless"] {
        border: none !important;
      }
      table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:first-child {
        border-left: none !important;
      }
      table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:last-child {
        border-right: none !important;
      }
      table[data-line-items="true"][data-outer-border="false"] > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="horizontal"] > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="borderless"] > thead > tr:first-child > th {
        border-top: none !important;
      }
      table[data-outer-top="false"],
      table[data-line-items="true"][data-outer-top="false"],
      table[data-outer-top="false"] > thead,
      table[data-outer-top="false"] > thead > tr:first-child,
      table[data-outer-top="false"] thead th,
      table[data-line-items="true"][data-outer-top="false"] > thead > tr:first-child > th,
      table[data-outer-top="false"] > tbody:first-child > tr:first-child > td,
      table[data-outer-top="false"] > tbody:first-child > tr:first-child > th,
      table[data-line-items="true"][style*="border-top: none"],
      table[data-line-items="true"][style*="border-top:none"],
      table[data-line-items="true"][style*="border-top: 0"],
      table[data-line-items="true"][style*="border-top: none"] thead th,
      table[data-line-items="true"][style*="border-top:none"] thead th,
      table[data-line-items="true"][style*="border-top: 0"] thead th {
        border-top: none !important;
      }
      table[data-outer-right="false"],
      table[data-line-items="true"][data-outer-right="false"],
      table[data-outer-right="false"] > thead > tr > th:last-child,
      table[data-outer-right="false"] > tbody > tr > td:last-child,
      table[data-line-items="true"][data-outer-right="false"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-outer-right="false"] > tbody > tr > td:last-child {
        border-right: none !important;
      }
      table[data-outer-bottom="false"],
      table[data-line-items="true"][data-outer-bottom="false"] {
        border-bottom: none !important;
      }
      table[data-outer-bottom="false"][data-outer-border="true"] > tbody > tr:last-child > td {
        border-bottom: none !important;
      }
      table[data-outer-left="false"],
      table[data-line-items="true"][data-outer-left="false"],
      table[data-outer-left="false"] > thead > tr > th:first-child,
      table[data-outer-left="false"] > tbody > tr > td:first-child,
      table[data-line-items="true"][data-outer-left="false"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-outer-left="false"] > tbody > tr > td:first-child {
        border-left: none !important;
      }
      table[data-h-lines="false"] tbody td,
      table[data-border-style="vertical"] tbody td,
      table[data-border-style="outline"] tbody td,
      table[data-border-style="borderless"] tbody td {
        border-bottom: none !important;
      }
      table[data-header-line="false"] thead th {
        border-bottom: none !important;
      }
      table[data-v-lines="false"] th:not(:last-child),
      table[data-v-lines="false"] td:not(:last-child),
      table[data-border-style="horizontal"] th:not(:last-child),
      table[data-border-style="horizontal"] td:not(:last-child),
      table[data-border-style="outline"] th:not(:last-child),
      table[data-border-style="outline"] td:not(:last-child),
      table[data-border-style="borderless"] th:not(:last-child),
      table[data-border-style="borderless"] td:not(:last-child) {
        border-right: none !important;
      }
      td, th {
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        white-space: normal !important;
        overflow: visible !important;
        vertical-align: top;
      }
      .grid-col,
      .company-col,
      .customer-col,
      .invoice-meta-col,
      [data-col="true"],
      [data-block="columns"] > div,
      [data-block="image-text"] > div {
        min-width: 0 !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        overflow: hidden !important;
        vertical-align: top;
      }
      .company-col {
        flex: 0 0 35% !important;
        width: 35% !important;
        max-width: 35% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .customer-col {
        flex: 0 0 38% !important;
        width: 38% !important;
        max-width: 38% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .invoice-meta-col {
        flex: 0 0 27% !important;
        width: 27% !important;
        max-width: 27% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .company-brand,
      [data-block="image-text"] {
        display: flex !important;
        flex-direction: row !important;
        align-items: flex-start !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        gap: 12px !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }
      [data-block="image-text"] > span:empty {
        display: none !important;
      }
      .company-logo-wrap,
      [data-block="image-text"]:not([data-custom-resized="true"]) > div[data-image-col="true"],
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:has(img),
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:first-of-type {
        flex: 0 0 54px !important;
        width: 54px !important;
        max-width: 54px !important;
        min-width: 0 !important;
        height: 54px !important;
        max-height: 54px !important;
        min-height: 0 !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .company-logo-img,
      .company-logo-wrap img,
      [data-block="image-text"]:not([data-custom-resized="true"]) img {
        max-width: 54px !important;
        max-height: 54px !important;
        width: auto !important;
        height: auto !important;
        object-fit: contain !important;
        margin: 0 !important;
        float: none !important;
        display: block !important;
      }
      .company-text,
      [data-block="image-text"]:not([data-custom-resized="true"]) > div[data-text-col="true"],
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:not(:has(img)),
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:last-of-type {
        flex: 1 1 0% !important;
        min-width: 0 !important;
        width: auto !important;
        max-width: calc(100% - 66px) !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        overflow: hidden !important;
      }
      [data-block="image-text"][data-custom-resized="true"] > div[data-image-col="true"],
      [data-block="image-text"][data-custom-resized="true"] > div:first-of-type {
        min-width: 0 !important;
        height: auto !important;
        max-height: none !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      [data-block="image-text"][data-custom-resized="true"] img {
        max-width: 100% !important;
        max-height: none !important;
        object-fit: contain !important;
        margin: 0 !important;
        float: none !important;
        display: block !important;
      }
      [data-block="image-text"][data-custom-resized="true"] > div[data-text-col="true"],
      [data-block="image-text"][data-custom-resized="true"] > div:last-of-type {
        flex: 1 1 0% !important;
        min-width: 0 !important;
        width: auto !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        overflow: hidden !important;
      }
      [data-block="text"] {
        margin-top: 4px !important;
        margin-bottom: 14px !important;
        box-sizing: border-box !important;
      }
      [data-block="line-items"] {
        margin-top: 0 !important;
        margin-bottom: 16px !important;
        box-sizing: border-box !important;
      }
      [data-block="line-items"][data-space-after="0"],
      [data-block="line-items"][data-margin="0"],
      [data-block="line-items"][style*="margin: 0"],
      [data-block="line-items"][style*="margin:0"],
      td [data-block="line-items"],
      th [data-block="line-items"] {
        margin-top: 0 !important;
        margin-bottom: 0 !important;
        margin: 0 !important;
      }
      td:has(> [data-block]),
      th:has(> [data-block]),
      td:has([data-block="line-items"]),
      th:has([data-block="line-items"]),
      td:has([data-block="table"]),
      th:has([data-block="table"]),
      td[data-cell-padding="0"],
      th[data-cell-padding="0"],
      td[style*="padding: 0"],
      td[style*="padding:0"],
      th[style*="padding: 0"],
      th[style*="padding:0"] {
        padding: 0 !important;
      }
      [data-block="totals"],
      .totals-bank-grid {
        margin-top: 16px !important;
        margin-bottom: 0 !important;
        box-sizing: border-box !important;
      }
      [data-block="totals"] > div:first-child:not(:last-child):not([style*="margin-left"]),
      [data-block="bank-details"]:not([style*="margin-left"]),
      .bank-details-box:not([style*="margin-left"]) {
        margin-left: 10px !important;
      }
      [data-block="totals"] > div:last-child:not([style*="margin-right"]),
      .totals-table:not([style*="margin-right"]) {
        margin-right: 10px !important;
      }
      .totals-bank-grid .right-pane .calc-row,
      .totals-bank-grid .right-pane .grand-total-row {
        padding-right: 24px !important;
      }
      [data-block="totals"] > div:only-child,
      [data-block="totals"] > .right-pane:last-child {
        margin-left: auto !important;
      }
      .right-pane .calc-row,
      .right-pane .grand-total-row {
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
      }
      [data-block="columns"] {
        margin-top: 16px !important;
        margin-bottom: 16px !important;
        box-sizing: border-box !important;
      }
      /* Ensure tables, cells, and cards do not paint opaque white backgrounds over watermarks */
      .swipe-invoice-sheet,
      table:not([data-custom-bg="true"]),
      thead:not([data-custom-bg="true"]),
      tbody:not([data-custom-bg="true"]),
      tfoot:not([data-custom-bg="true"]),
      tr:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      td:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      th:not([data-custom-bg="true"]):not([data-header-theme]),
      [data-block="table"]:not([data-custom-bg="true"]),
      [data-block="totals"],
      [data-block="totals"] > div:not([data-custom-bg="true"]),
      [data-block="line-items"],
      [data-block="columns"],
      [data-block="columns"] > div:not([data-custom-bg="true"]),
      [data-col="true"]:not([data-custom-bg="true"]),
      [data-block="image-text"],
      .totals-bank-grid,
      .bank-details-box,
      .bank-content-flex,
      .left-pane,
      .right-pane,
      .header-top-bar,
      .header-grid,
      .company-col,
      .customer-col,
      .invoice-meta-col,
      .grand-total-row,
      .calc-row,
      .footer-sign-row,
      .footer-sign-box,
      .footer-left-notes {
        background-color: transparent !important;
        background: transparent !important;
      }
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: rgb(255,255,255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: #ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:#ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: #ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:#ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background: #f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background:#f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color: #f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color:#f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color: rgb(250, 250, 250)"]:not([data-custom-bg="true"]):not([data-alt-row="true"]) {
        background-color: transparent !important;
        background: transparent !important;
      }
      img { max-width: 100%; height: auto; }
      img[src=""] { display: none !important; }
    </style>
  `;

  if (/<head[^>]*>/i.test(sanitizedRaw) && /<\/head>/i.test(sanitizedRaw)) {
    return sanitizedRaw.replace(/<head[^>]*>/i, (m) => `${m}${originBase}`).replace(/<\/head>/i, `${parityCss}</head>`);
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">${originBase}${parityCss}</head><body>${sanitizedRaw}</body></html>`;
}

/**
 * Normalizes images inside a capture container: removes broken/empty <img> tags (and empty QR slots)
 * and converts same-origin/SVG images into bitmap PNG data URIs so html2canvas never taints the canvas.
 */
async function sanitizeImagesForCanvasCapture(root: HTMLElement | Document): Promise<void> {
  // Normalize all tables to 100% width and table-layout fixed so canvas never blows out right page margins
  const tables = Array.from(root.querySelectorAll('table')) as HTMLTableElement[];
  for (const table of tables) {
    table.style.width = '100%';
    table.style.maxWidth = '100%';
    table.style.tableLayout = 'fixed';
  }
  const cells = Array.from(root.querySelectorAll('td, th')) as HTMLElement[];
  for (const cell of cells) {
    cell.style.overflow = 'hidden';
    cell.style.wordBreak = 'break-word';
    cell.style.overflowWrap = 'break-word';
    cell.style.boxSizing = 'border-box';
  }

  // Sanitize [data-block="image-text"] blocks for html2canvas to prevent column collisions
  const imgTextBlocks = Array.from(root.querySelectorAll('[data-block="image-text"]')) as HTMLElement[];
  for (const block of imgTextBlocks) {
    Array.from(block.children).forEach((child) => {
      if (child.tagName === 'SPAN' && !child.textContent?.trim() && child.children.length === 0) {
        child.remove();
      }
    });
    block.style.display = 'flex';
    block.style.flexDirection = 'row';
    block.style.alignItems = 'flex-start';
    block.style.gap = '10px';
    block.style.width = '100%';
    block.style.maxWidth = '100%';
    block.style.minWidth = '0px';
    block.style.boxSizing = 'border-box';
    block.style.overflow = 'hidden';

    const divs = Array.from(block.querySelectorAll(':scope > div')) as HTMLElement[];
    if (divs.length >= 2) {
      const imgDiv = divs.find((d) => d.querySelector('img, [data-image-uploader]')) || divs[0];
      const textDiv = divs.find((d) => d !== imgDiv) || divs[1];
      const img = imgDiv?.querySelector('img') as HTMLImageElement | null;
      const curColW = (imgDiv?.style?.width || '').trim();
      const curImgW = (img?.style?.width || '').trim();
      const hasCustomSizing =
        block.hasAttribute('data-custom-resized') ||
        Boolean(imgDiv?.hasAttribute('data-custom-width')) ||
        Boolean(img?.hasAttribute('data-custom-width')) ||
        (Boolean(curColW) && curColW !== '54px' && curColW !== '56px' && curColW !== 'auto') ||
        (Boolean(curImgW) && curImgW !== 'auto' && curImgW !== '100%');

      if (hasCustomSizing && imgDiv) {
        block.setAttribute('data-custom-resized', 'true');
        imgDiv.setAttribute('data-image-col', 'true');
        const resolvedColW = curColW && curColW !== 'auto' ? curColW : (curImgW || '54px');
        imgDiv.style.flex = imgDiv.style.flex || `0 0 ${resolvedColW}`;
        imgDiv.style.width = resolvedColW;
        imgDiv.style.maxWidth = resolvedColW.endsWith('%') ? resolvedColW : '100%';
        imgDiv.style.minWidth = '0px';
        imgDiv.style.height = 'auto';
        imgDiv.style.maxHeight = 'none';
        imgDiv.style.minHeight = '0px';
        imgDiv.style.overflow = 'hidden';
        imgDiv.style.boxSizing = 'border-box';
        imgDiv.style.alignSelf = 'flex-start';

        if (img) {
          img.style.maxWidth = '100%';
          img.style.maxHeight = 'none';
          if (!img.style.width) img.style.width = '100%';
          if (!img.style.height) img.style.height = 'auto';
          img.style.objectFit = img.style.objectFit || 'contain';
          img.style.margin = '0';
          img.style.float = 'none';
          img.style.display = 'block';
        }
      } else if (imgDiv) {
        imgDiv.setAttribute('data-image-col', 'true');
        imgDiv.style.flex = '0 0 54px';
        imgDiv.style.width = '54px';
        imgDiv.style.maxWidth = '54px';
        imgDiv.style.minWidth = '0px';
        imgDiv.style.height = '54px';
        imgDiv.style.maxHeight = '54px';
        imgDiv.style.minHeight = '0px';
        imgDiv.style.overflow = 'hidden';
        imgDiv.style.boxSizing = 'border-box';
        imgDiv.style.alignSelf = 'flex-start';

        if (img) {
          img.style.maxWidth = '54px';
          img.style.maxHeight = '54px';
          img.style.width = 'auto';
          img.style.height = 'auto';
          img.style.objectFit = 'contain';
          img.style.margin = '0';
          img.style.float = 'none';
          img.style.display = 'block';
        }
      }
      if (textDiv) {
        textDiv.setAttribute('data-text-col', 'true');
        textDiv.style.flex = '1 1 0%';
        textDiv.style.minWidth = '0px';
        textDiv.style.width = 'auto';
        textDiv.style.maxWidth = hasCustomSizing && imgDiv?.style?.width
          ? `calc(100% - ${imgDiv.style.width} - 12px)`
          : 'calc(100% - 64px)';
        textDiv.style.boxSizing = 'border-box';
        textDiv.style.wordBreak = 'break-word';
        textDiv.style.overflowWrap = 'break-word';
        textDiv.style.overflow = 'hidden';
        Array.from(textDiv.querySelectorAll('*')).forEach((child) => {
          const el = child as HTMLElement;
          if (el.style) {
            el.style.wordBreak = 'break-word';
            el.style.overflowWrap = 'break-word';
            el.style.whiteSpace = 'normal';
            el.style.maxWidth = '100%';
            if (el.style.display === 'inline') {
              el.style.setProperty('display', 'inline', '');
            }
          }
        });
      }
    }
  }

  const imgs = Array.from(root.querySelectorAll('img')) as HTMLImageElement[];
  await Promise.all(
    imgs.map(async (img) => {
      const src = (img.getAttribute('src') || '').trim();
      if (!src || src === 'undefined' || src === 'null') {
        const qrCol = img.closest('.bank-qr-col') as HTMLElement | null;
        if (qrCol) qrCol.style.display = 'none';
        else img.remove();
        return;
      }

      // Wait briefly for decode if still loading
      if (!img.complete) {
        await new Promise<void>((res) => {
          const timer = setTimeout(res, 2000);
          img.addEventListener('load', () => { clearTimeout(timer); res(); }, { once: true });
          img.addEventListener('error', () => { clearTimeout(timer); res(); }, { once: true });
        });
      }

      if (img.naturalWidth === 0 || /^https?:\/\//i.test(src)) {
        // Attempt same-origin or CORS-safe fetch -> FileReader data URI so html2canvas never taints canvas
        try {
          const isSameOriginRel = src.startsWith('/') && !src.startsWith('//');
          const isHttp = /^https?:\/\//i.test(src);
          if (isSameOriginRel || isHttp) {
            const resp = await fetch(src, isHttp ? { mode: 'cors' } : undefined);
            if (resp.ok) {
              const blob = await resp.blob();
              const dataUri = await new Promise<string>((resolve, reject) => {
                const fr = new FileReader();
                fr.onload = () => resolve(String(fr.result || ''));
                fr.onerror = () => reject(new Error('FileReader error'));
                fr.readAsDataURL(blob);
              });
              if (dataUri) {
                img.src = dataUri;
                await new Promise<void>((res) => {
                  const timer = setTimeout(res, 1500);
                  img.addEventListener('load', () => { clearTimeout(timer); res(); }, { once: true });
                  img.addEventListener('error', () => { clearTimeout(timer); res(); }, { once: true });
                });
              }
            }
          }
        } catch { }
      }

      if (img.naturalWidth === 0) {
        const qrCol = img.closest('.bank-qr-col') as HTMLElement | null;
        if (qrCol) qrCol.style.display = 'none';
        else img.remove();
        return;
      }

      // Convert SVG data URIs or cross-origin CORS-safe images to inline bitmap PNG so html2canvas renders cleanly
      if (src.startsWith('data:image/svg+xml')) {
        try {
          const w = Math.max(img.naturalWidth || 120, 64);
          const h = Math.max(img.naturalHeight || 120, 64);
          const tmpCanvas = document.createElement('canvas');
          tmpCanvas.width = w * 2;
          tmpCanvas.height = h * 2;
          const ctx = tmpCanvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w * 2, h * 2);
            img.src = tmpCanvas.toDataURL('image/png');
          }
        } catch { }
      }
    })
  );
}

/**
 * Converts percentage-based `translate(-50%, -50%)` watermark positioning into explicit pixel
 * coordinates + pure `rotate(...)` transforms (and explicit SVG/image pixel sizing) so
 * html2canvas-pro reliably renders both image and text watermarks without dropping them.
 * Returns a cleanup callback that restores original inline attributes/styles.
 */
export function normalizeWatermarksForCanvasCapture(root: HTMLElement): () => void {
  const restorable: Array<() => void> = [];
  const watermarks = Array.from(
    root.querySelectorAll('[data-document-watermark="true"], [data-watermark], .watermark-overlay')
  ) as HTMLElement[];

  for (const wm of watermarks) {
    const prevWmStyle = wm.getAttribute('style');
    const computed = typeof window !== 'undefined' ? window.getComputedStyle(wm) : null;
    if (computed && computed.display === 'none') continue;

    const parent = (wm.offsetParent as HTMLElement | null) || root;
    const containerW = parent.clientWidth || parent.offsetWidth || root.clientWidth || root.offsetWidth || 794;
    const containerH = parent.clientHeight || parent.offsetHeight || root.clientHeight || root.offsetHeight || 1123;

    let wmW = wm.offsetWidth;
    if (wmW <= 0) {
      const pctW = parseFloat(wm.style.width || computed?.width || '');
      wmW = Number.isFinite(pctW)
        ? (wm.style.width.includes('%') ? (containerW * pctW) / 100 : pctW)
        : containerW * 0.6;
    }

    let wmH = wm.offsetHeight;
    if (wmH <= 0) {
      const svgEl = wm.querySelector('svg');
      if (svgEl) {
        wmH = Math.round((wmW * 260) / 1000);
      } else {
        const pctH = parseFloat(wm.style.height || computed?.height || '');
        wmH = Number.isFinite(pctH)
          ? (wm.style.height.includes('%') ? (containerH * pctH) / 100 : pctH)
          : Math.round(wmW * 0.4);
      }
    }

    const inlineTop = (wm.style.top || '').trim();
    const inlineLeft = (wm.style.left || '').trim();
    let centerY: number;
    if (inlineTop.endsWith('%')) {
      centerY = (containerH * parseFloat(inlineTop)) / 100;
    } else {
      const parsedTop = parseFloat(computed?.top || inlineTop || '');
      centerY = Number.isFinite(parsedTop) ? parsedTop : containerH * 0.5;
    }

    let centerX: number;
    if (inlineLeft.endsWith('%')) {
      centerX = (containerW * parseFloat(inlineLeft)) / 100;
    } else {
      const parsedLeft = parseFloat(computed?.left || inlineLeft || '');
      centerX = Number.isFinite(parsedLeft) ? parsedLeft : containerW * 0.5;
    }

    const inlineTransform = wm.style.transform || '';
    const computedTransform = computed?.transform || '';
    let rotDeg = 0;
    const rotMatch = inlineTransform.match(/rotate\(\s*([-+]?\d*\.?\d+)deg\s*\)/i);
    if (rotMatch) {
      rotDeg = parseFloat(rotMatch[1]);
    } else if (computedTransform && computedTransform !== 'none') {
      const mMatch = computedTransform.match(/matrix\(([^)]+)\)/);
      if (mMatch) {
        const parts = mMatch[1].split(',').map((v) => parseFloat(v.trim()));
        if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          rotDeg = Math.round((Math.atan2(parts[1], parts[0]) * 180) / Math.PI);
        }
      }
    }

    const hasTranslate =
      /translate/i.test(inlineTransform) ||
      (() => {
        const mMatch = computedTransform.match(/matrix\(([^)]+)\)/);
        if (!mMatch) return false;
        const parts = mMatch[1].split(',').map((v) => parseFloat(v.trim()));
        return parts.length >= 6 && (Math.abs(parts[4]) > 0.5 || Math.abs(parts[5]) > 0.5);
      })();

    if (hasTranslate) {
      wm.style.left = `${Math.round(centerX - wmW / 2)}px`;
      wm.style.top = `${Math.round(centerY - wmH / 2)}px`;
      wm.style.width = `${Math.round(wmW)}px`;
      wm.style.height = `${Math.round(wmH)}px`;
      wm.style.transformOrigin = 'center center';
      wm.style.transform = rotDeg !== 0 ? `rotate(${rotDeg}deg)` : 'none';

      restorable.push(() => {
        if (prevWmStyle === null) wm.removeAttribute('style');
        else wm.setAttribute('style', prevWmStyle);
      });
    }

    const svg = wm.querySelector('svg') as SVGElement | null;
    if (svg && wmW > 0 && wmH > 0) {
      const prevW = svg.getAttribute('width');
      const prevH = svg.getAttribute('height');
      svg.setAttribute('width', String(Math.round(wmW)));
      svg.setAttribute('height', String(Math.round(wmH)));
      restorable.push(() => {
        if (prevW === null) svg.removeAttribute('width');
        else svg.setAttribute('width', prevW);
        if (prevH === null) svg.removeAttribute('height');
        else svg.setAttribute('height', prevH);
      });
    }

    const img = wm.querySelector('img') as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0 && wmW > 0 && wmH > 0) {
      const objFit = img.style.objectFit || computed?.objectFit || 'contain';
      if (objFit === 'contain') {
        const prevImgStyle = img.getAttribute('style');
        const fitScale = Math.min(wmW / img.naturalWidth, wmH / img.naturalHeight);
        img.style.width = `${Math.round(img.naturalWidth * fitScale)}px`;
        img.style.height = `${Math.round(img.naturalHeight * fitScale)}px`;
        img.style.maxWidth = 'none';
        img.style.maxHeight = 'none';
        restorable.push(() => {
          if (prevImgStyle === null) img.removeAttribute('style');
          else img.setAttribute('style', prevImgStyle);
        });
      }
    }
  }

  return () => {
    for (let i = restorable.length - 1; i >= 0; i--) {
      restorable[i]();
    }
  };
}

async function canvasToPdfBlob(
  canvas: HTMLCanvasElement,
  widthMm: number,
  heightMm: number
): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const imgData = canvas.toDataURL('image/png', 0.98);
  const pdf = new jsPDF({
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  const renderedHeightMm = (canvas.height * widthMm) / canvas.width;

  // When a single-page sheet overflows slightly (1-25mm, e.g. Preview wrapper margin/line-height),
  // scale cleanly to fit one page instead of clipping bottom signature/footer lines or spawning a blank Page 2.
  if (renderedHeightMm > heightMm && renderedHeightMm - heightMm <= 25) {
    const fitScale = heightMm / renderedHeightMm;
    const drawW = widthMm * fitScale;
    const offsetX = Math.max(0, (widthMm - drawW) / 2);
    pdf.addImage(imgData, 'PNG', offsetX, 0, drawW, heightMm, undefined, 'FAST');
    return pdf.output('blob');
  }

  let remainingMm = renderedHeightMm;
  let positionMm = 0;

  pdf.addImage(imgData, 'PNG', 0, positionMm, widthMm, renderedHeightMm, undefined, 'FAST');
  remainingMm -= heightMm;

  // Only spawn a subsequent page if remaining content exceeds 25mm (~1 inch),
  // preventing accidental empty second pages from bottom padding or sub-pixel overflow
  while (remainingMm > 25) {
    positionMm -= heightMm;
    pdf.addPage([widthMm, heightMm], widthMm > heightMm ? 'landscape' : 'portrait');
    pdf.addImage(imgData, 'PNG', 0, positionMm, widthMm, renderedHeightMm, undefined, 'FAST');
    remainingMm -= heightMm;
  }

  return pdf.output('blob');
}

/**
 * Renders an existing live DOM document element directly to a high-DPI PDF Blob.
 * Used when capturing from the visible Invoice Preview modal, guaranteeing 100% visual parity.
 */
export async function renderElementToPdfBlob(
  element: HTMLElement,
  opts: ClientPdfRenderOptions = {}
): Promise<Blob> {
  const { widthMm, heightMm, cssWidthPx } = resolvePdfPageGeometry(opts.pageSize, opts.orientation);

  const prevTransform = element.style.transform;
  const prevWidth = element.style.width;
  const prevMinWidth = element.style.minWidth;
  const prevMaxWidth = element.style.maxWidth;
  const prevOverflow = element.style.overflow;

  element.style.transform = 'none';
  element.style.width = `${cssWidthPx}px`;
  element.style.minWidth = `${cssWidthPx}px`;
  element.style.maxWidth = `${cssWidthPx}px`;
  element.style.overflow = 'visible';

  let restoreWatermarks: (() => void) | null = null;
  try {
    await sanitizeImagesForCanvasCapture(element);
    if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
      await (document as any).fonts.ready.catch(() => {});
    }
    restoreWatermarks = normalizeWatermarksForCanvasCapture(element);
    const { default: html2canvas } = await import('html2canvas-pro');
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      width: cssWidthPx,
      windowWidth: cssWidthPx,
      logging: false,
    });
    return await canvasToPdfBlob(canvas, widthMm, heightMm);
  } finally {
    if (restoreWatermarks) restoreWatermarks();
    element.style.transform = prevTransform;
    element.style.width = prevWidth;
    element.style.minWidth = prevMinWidth;
    element.style.maxWidth = prevMaxWidth;
    element.style.overflow = prevOverflow;
  }
}

/**
 * Renders compiled HTML into a true styled multi-page PDF Blob inside an isolated off-screen host container.
 */
export async function renderHtmlSnapshotToPdfBlob(
  compiledHtml: string,
  opts: ClientPdfRenderOptions = {}
): Promise<Blob> {
  const { widthMm, heightMm, cssWidthPx } = resolvePdfPageGeometry(opts.pageSize, opts.orientation);
  const fullHtml = prepareHtmlForClientPdfCapture(compiledHtml, opts);

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = `${cssWidthPx}px`;
    iframe.style.height = '1600px';
    iframe.style.border = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.opacity = '0';
    iframe.srcdoc = fullHtml;
    document.body.appendChild(iframe);

    let restoreIframeWatermarks: (() => void) | null = null;
    try {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        iframe.onload = finish;
        setTimeout(finish, 1200);
      });

      const iDoc = iframe.contentDocument;
      const iBody = iDoc?.body;
      if (iDoc && iBody && iBody.innerHTML.trim().length > 0) {
        iDoc.documentElement.style.background = '#ffffff';
        if (!iBody.style.margin) iBody.style.margin = '0';
        iBody.style.background = '#ffffff';
        iBody.style.width = `${cssWidthPx}px`;
        iBody.style.boxSizing = 'border-box';

        const targetEl =
          (iBody.querySelector('.swipe-invoice-sheet, .document-sheet, .invoice-sheet, .page') as HTMLElement) ||
          iBody;
        await sanitizeImagesForCanvasCapture(targetEl);
        if ((iDoc as any).fonts?.ready) {
          await (iDoc as any).fonts.ready.catch(() => {});
        }
        restoreIframeWatermarks = normalizeWatermarksForCanvasCapture(targetEl);
        iframe.style.height = '1px';
        const scrollH = Math.max(targetEl.scrollHeight || 0, iBody.scrollHeight || 0, 1122);
        iframe.style.height = `${scrollH}px`;

        const { default: html2canvas } = await import('html2canvas-pro');
        const canvas = await html2canvas(targetEl, {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: '#ffffff',
          width: cssWidthPx,
          windowWidth: cssWidthPx,
          logging: false,
        });
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          return await canvasToPdfBlob(canvas, widthMm, heightMm);
        }
      }
    } catch {
      // Fall back to direct hostDiv capture if iframe isolation is unavailable
    } finally {
      if (restoreIframeWatermarks) restoreIframeWatermarks();
      iframe.remove();
    }
  }

  const bodyMatch = fullHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const styleBlocks = [...fullHtml.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map((m) => m[0]).join('\n');
  const hostDiv = document.createElement('div');
  hostDiv.style.position = 'fixed';
  hostDiv.style.left = '-9999px';
  hostDiv.style.top = '0';
  hostDiv.style.width = `${cssWidthPx}px`;
  hostDiv.style.boxSizing = 'border-box';
  hostDiv.style.background = '#ffffff';
  const marginMatch = fullHtml.match(/padding\s*:\s*([^;!]+)[;!]/i) || fullHtml.match(/--document-margin\s*:\s*([^;}\s]+)/i);
  const fallbackPadding = marginMatch ? marginMatch[1].trim() : (/swipe-invoice-sheet/i.test(fullHtml) ? '0' : '24px');
  hostDiv.style.padding = fallbackPadding;
  hostDiv.style.pointerEvents = 'none';
  hostDiv.innerHTML = `${styleBlocks}${bodyMatch ? bodyMatch[1] : compiledHtml}`;
  document.body.appendChild(hostDiv);

  let restoreWatermarks: (() => void) | null = null;
  try {
    await sanitizeImagesForCanvasCapture(hostDiv);
    if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
      await (document as any).fonts.ready.catch(() => {});
    }
    restoreWatermarks = normalizeWatermarksForCanvasCapture(hostDiv);
    const { default: html2canvas } = await import('html2canvas-pro');
    const canvas = await html2canvas(hostDiv, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      width: cssWidthPx,
      windowWidth: cssWidthPx,
      logging: false,
    });
    return await canvasToPdfBlob(canvas, widthMm, heightMm);
  } finally {
    if (restoreWatermarks) restoreWatermarks();
    hostDiv.remove();
  }
}

/**
 * Generates an immutable document snapshot on the server and downloads a crisp styled PDF.
 * Uses server-side Headless Chromium PDFs when available, and renders compiled template HTML
 * directly in-browser on serverless hosts lacking Chromium.
 */
export async function downloadGeneratedDocumentPdf({
  token,
  filename,
  generatePayload,
  pageSize = 'A4',
  orientation = 'PORTRAIT',
  fallbackHtml,
  sourceElement,
}: DownloadGeneratedDocumentPdfParams): Promise<{ usedClientRenderer: boolean; ok: boolean }> {
  const targetFilenameWithExt = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;

  // 0. Instant live DOM capture path (e.g. from Invoice Preview modal where rendered invoice is active)
  const isSourceElementReady =
    Boolean(sourceElement) &&
    sourceElement!.getAttribute('data-preview-loading') !== 'true' &&
    !String(sourceElement!.textContent || '').includes('Rendering selected template layout');

  if (sourceElement && isSourceElementReady) {
    try {
      const clientBlob = await renderElementToPdfBlob(sourceElement, {
        pageSize,
        orientation,
      });
      triggerBlobDownload(clientBlob, targetFilenameWithExt);

      // Trigger background POST /generate to keep server document records in sync without blocking download
      fetch('/api/v1/documents/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...generatePayload,
          filename,
        }),
      }).catch((e) => console.warn('Background document register failed:', e));

      return { usedClientRenderer: true, ok: true };
    } catch (elemErr) {
      console.warn('Live element HTML-to-PDF capture failed, falling back to snapshot capture:', elemErr);
    }
  }

  const res = await fetch('/api/v1/documents/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      ...generatePayload,
      filename,
    }),
  });

  if (!res.ok) {
    return { usedClientRenderer: false, ok: false };
  }

  const json = await res.json();
  const data = json.data || {};
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const resolvedPageSize = data.pageSize || pageSize;

  // 1. Fast path on serverless hosts without Chromium: POST /generate returns renderedHtml directly
  if (data.pdfRenderer && data.pdfRenderer !== 'chromium' && data.renderedHtml) {
    try {
      const clientBlob = await renderHtmlSnapshotToPdfBlob(data.renderedHtml, {
        pageSize: resolvedPageSize,
        orientation,
      });
      triggerBlobDownload(clientBlob, targetFilenameWithExt);
      return { usedClientRenderer: true, ok: true };
    } catch (fastClientErr) {
      console.warn('Direct client HTML-to-PDF capture failed, trying preview/download endpoint:', fastClientErr);
    }
  }

  const downloadUrl = data.downloadUrl;
  if (!downloadUrl) {
    if (fallbackHtml) {
      const blob = await renderHtmlSnapshotToPdfBlob(fallbackHtml, { pageSize: resolvedPageSize, orientation });
      triggerBlobDownload(blob, targetFilenameWithExt);
      return { usedClientRenderer: true, ok: true };
    }
    return { usedClientRenderer: false, ok: false };
  }

  const downloadHref = `${downloadUrl}?filename=${encodeURIComponent(filename)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
  const fileRes = await fetch(downloadHref, { headers: authHeaders });
  if (!fileRes.ok) {
    return { usedClientRenderer: false, ok: false };
  }

  const rendererHeader = (fileRes.headers.get('X-Pdf-Renderer') || data.pdfRenderer || '').toLowerCase();
  if (rendererHeader === 'chromium') {
    const blob = await fileRes.blob();
    triggerBlobDownload(blob, targetFilenameWithExt);
    return { usedClientRenderer: false, ok: true };
  }

  // 2. Fallback HTML capture when server used pdfkit-fallback
  const htmlCandidates: Array<() => Promise<string | null>> = [];
  if (data.renderedHtml) {
    htmlCandidates.push(async () => data.renderedHtml);
  }
  if (data.previewUrl) {
    htmlCandidates.push(async () => {
      const prevHref = `${data.previewUrl}${token ? `${data.previewUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : ''}`;
      const previewRes = await fetch(prevHref, { headers: authHeaders });
      return previewRes.ok ? await previewRes.text() : null;
    });
  }
  if (fallbackHtml) {
    htmlCandidates.push(async () => fallbackHtml);
  }

  for (const getHtml of htmlCandidates) {
    try {
      const snapshotHtml = await getHtml();
      if (!snapshotHtml) continue;
      const clientBlob = await renderHtmlSnapshotToPdfBlob(snapshotHtml, {
        pageSize: resolvedPageSize,
        orientation,
      });
      triggerBlobDownload(clientBlob, targetFilenameWithExt);
      return { usedClientRenderer: true, ok: true };
    } catch (clientErr) {
      console.warn('Client HTML-to-PDF upgrade attempt failed:', clientErr);
    }
  }

  const fallbackBlob = await fileRes.blob();
  triggerBlobDownload(fallbackBlob, targetFilenameWithExt);
  return { usedClientRenderer: false, ok: true };
}
