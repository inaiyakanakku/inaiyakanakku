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
      return `${divStart} ${cleanAttrs} data-image-col="true" style="flex: ${colFlex}; width: ${colWidth}; max-width: ${colWidth}; min-width: 0; box-sizing: border-box; overflow: hidden; align-self: flex-start;"${divEnd}`;
    });

    // Image tag: clean old style, bound max-width/height to column size
    cleanInner = cleanInner.replace(/(<img\b)([^>]*)(>)/i, (_m2: string, imgStart: string, attrs: string, imgEnd: string) => {
      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      return `${imgStart} ${cleanAttrs} style="max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block; margin: 0; float: none;"${imgEnd}`;
    });

    // Text container div: match the sibling div following the image column, clean old style
    cleanInner = cleanInner.replace(/(<\/div>\s*<\/div>\s*<div\b)([^>]*)(>)/i, (_m2: string, divStart: string, attrs: string, divEnd: string) => {
      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      return `${divStart} ${cleanAttrs} data-text-col="true" style="flex: 1 1 0%; min-width: 0; width: auto; max-width: 100%; word-break: break-word; overflow-wrap: break-word; overflow: hidden; box-sizing: border-box;"${divEnd}`;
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

  const parityCss = `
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
      table[data-outer-border="true"],
      table[data-border-style="grid"],
      table[data-border-style="vertical"],
      table[data-border-style="outline"] {
        border-collapse: collapse !important;
        border: 1.5px solid #94a3b8 !important;
        margin-bottom: 0 !important;
      }
      table[data-outer-border="true"] th:first-child,
      table[data-outer-border="true"] td:first-child,
      table[data-border-style="grid"] th:first-child,
      table[data-border-style="grid"] td:first-child,
      table[data-border-style="vertical"] th:first-child,
      table[data-border-style="vertical"] td:first-child,
      table[data-border-style="outline"] th:first-child,
      table[data-border-style="outline"] td:first-child {
        border-left: 1px solid #94a3b8 !important;
      }
      table[data-outer-border="true"] th:last-child,
      table[data-outer-border="true"] td:last-child,
      table[data-border-style="grid"] th:last-child,
      table[data-border-style="grid"] td:last-child,
      table[data-border-style="vertical"] th:last-child,
      table[data-border-style="vertical"] td:last-child,
      table[data-border-style="outline"] th:last-child,
      table[data-border-style="outline"] td:last-child {
        border-right: 1px solid #94a3b8 !important;
      }
      table[data-outer-border="true"] thead th,
      table[data-border-style="grid"] thead th,
      table[data-border-style="vertical"] thead th,
      table[data-border-style="outline"] thead th {
        border-top: 1px solid #94a3b8 !important;
      }
      table[data-outer-border="false"],
      table[data-border-style="horizontal"],
      table[data-border-style="borderless"] {
        border: none !important;
      }
      table[data-outer-border="false"] th:first-child,
      table[data-outer-border="false"] td:first-child,
      table[data-border-style="horizontal"] th:first-child,
      table[data-border-style="horizontal"] td:first-child,
      table[data-border-style="borderless"] th:first-child,
      table[data-border-style="borderless"] td:first-child {
        border-left: none !important;
      }
      table[data-outer-border="false"] th:last-child,
      table[data-outer-border="false"] td:last-child,
      table[data-border-style="horizontal"] th:last-child,
      table[data-border-style="horizontal"] td:last-child,
      table[data-border-style="borderless"] th:last-child,
      table[data-border-style="borderless"] td:last-child {
        border-right: none !important;
      }
      table[data-outer-border="false"] thead th,
      table[data-border-style="horizontal"] thead th,
      table[data-border-style="borderless"] thead th {
        border-top: none !important;
      }
      table[data-outer-top="false"],
      table[data-outer-top="false"] thead th {
        border-top: none !important;
      }
      table[data-outer-right="false"],
      table[data-outer-right="false"] th:last-child,
      table[data-outer-right="false"] td:last-child {
        border-right: none !important;
      }
      table[data-outer-bottom="false"] {
        border-bottom: none !important;
      }
      table[data-outer-bottom="false"][data-outer-border="true"] tbody tr:last-child td {
        border-bottom: none !important;
      }
      table[data-outer-left="false"],
      table[data-outer-left="false"] th:first-child,
      table[data-outer-left="false"] td:first-child {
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
      [data-block="image-text"] > div[data-image-col="true"],
      [data-block="image-text"] > div:has(img),
      [data-block="image-text"] > div:first-of-type {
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
      [data-block="image-text"] img {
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
      [data-block="image-text"] > div[data-text-col="true"],
      [data-block="image-text"] > div:not(:has(img)),
      [data-block="image-text"] > div:last-of-type {
        flex: 1 1 0% !important;
        min-width: 0 !important;
        width: auto !important;
        max-width: calc(100% - 66px) !important;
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
      [data-block="columns"] {
        margin-top: 16px !important;
        margin-bottom: 16px !important;
        box-sizing: border-box !important;
      }
      img { max-width: 100%; height: auto; }
      img[src=""] { display: none !important; }
    </style>
  `;

  if (/<head[^>]*>/i.test(raw) && /<\/head>/i.test(raw)) {
    return raw.replace(/<head[^>]*>/i, (m) => `${m}${originBase}`).replace(/<\/head>/i, `${parityCss}</head>`);
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">${originBase}${parityCss}</head><body>${raw}</body></html>`;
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
      if (imgDiv) {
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

        const img = imgDiv.querySelector('img') as HTMLImageElement | null;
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
        textDiv.style.maxWidth = 'calc(100% - 64px)';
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

      if (img.naturalWidth === 0) {
        // Attempt same-origin fetch -> FileReader data URI for relative paths or try CORS reload
        try {
          if (src.startsWith('/') && !src.startsWith('//')) {
            const resp = await fetch(src);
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

async function canvasToPdfBlob(
  canvas: HTMLCanvasElement,
  widthMm: number,
  heightMm: number
): Promise<Blob> {
  const jspdfMod = await import('jspdf');
  const JsPdfClass = (jspdfMod as any).jsPDF || (jspdfMod as any).default?.jsPDF || (jspdfMod as any).default || jspdfMod;
  const imgData = canvas.toDataURL('image/png', 0.98);
  const pdf = new JsPdfClass({
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  const renderedHeightMm = (canvas.height * widthMm) / canvas.width;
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
  const h2cMod = await import('html2canvas-pro');
  const html2canvas = (h2cMod as any).default || (h2cMod as any).html2canvas || h2cMod;

  const prevTransform = element.style.transform;
  const prevWidth = element.style.width;
  const prevMinWidth = element.style.minWidth;
  const prevMaxWidth = element.style.maxWidth;

  element.style.transform = 'none';
  element.style.width = `${cssWidthPx}px`;
  element.style.minWidth = `${cssWidthPx}px`;
  element.style.maxWidth = `${cssWidthPx}px`;

  try {
    await sanitizeImagesForCanvasCapture(element);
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
    element.style.transform = prevTransform;
    element.style.width = prevWidth;
    element.style.minWidth = prevMinWidth;
    element.style.maxWidth = prevMaxWidth;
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
  const h2cMod = await import('html2canvas-pro');
  const html2canvas = (h2cMod as any).default || (h2cMod as any).html2canvas || h2cMod;

  const bodyMatch = fullHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const styleBlocks = [...fullHtml.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map((m) => m[0]).join('\n');
  const hostDiv = document.createElement('div');
  hostDiv.style.position = 'fixed';
  hostDiv.style.left = '-9999px';
  hostDiv.style.top = '0';
  hostDiv.style.width = `${cssWidthPx}px`;
  hostDiv.style.background = '#ffffff';
  const marginMatch = fullHtml.match(/padding\s*:\s*([^;!]+)[;!]/i) || fullHtml.match(/--document-margin\s*:\s*([^;}\s]+)/i);
  const fallbackPadding = marginMatch ? marginMatch[1].trim() : (/swipe-invoice-sheet/i.test(fullHtml) ? '0' : '24px');
  hostDiv.style.padding = fallbackPadding;
  hostDiv.style.pointerEvents = 'none';
  hostDiv.innerHTML = `${styleBlocks}${bodyMatch ? bodyMatch[1] : compiledHtml}`;
  document.body.appendChild(hostDiv);

  try {
    await sanitizeImagesForCanvasCapture(hostDiv);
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
  if (sourceElement) {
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
