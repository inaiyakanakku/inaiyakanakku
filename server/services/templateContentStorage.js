import crypto from 'crypto';
import { getScopedCache } from '../lib/cache.js';
import {
  extractR2KeyFromUrl,
  getObjectFromR2,
  isAllowedR2PublicUrl,
  isR2Configured,
  uploadObjectToR2,
} from './objectStorage.js';

const TEMPLATE_CONTENT_CACHE_TTL_SECONDS = 3600;
const TEMPLATE_CONTENT_TIMEOUT_MS = 6000;

function sanitizeSegment(raw, fallback = 'default') {
  const clean = String(raw || fallback).replace(/[^a-zA-Z0-9_.-]/g, '');
  return clean || fallback;
}

/**
 * Normalizes the 4 markup fields of a document template into clean strings.
 */
export function normalizeTemplateMarkup({
  contentHtml = '',
  contentCss = '',
  headerHtml = '',
  footerHtml = '',
} = {}) {
  return {
    content_html: String(contentHtml ?? ''),
    content_css: String(contentCss ?? ''),
    header_html: String(headerHtml ?? ''),
    footer_html: String(footerHtml ?? ''),
  };
}

/**
 * Computes a deterministic 8-char SHA-256 prefix over the template markup bundle.
 */
export function computeTemplateContentHash(markup) {
  const normalized = normalizeTemplateMarkup({
    contentHtml: markup?.content_html ?? markup?.contentHtml ?? '',
    contentCss: markup?.content_css ?? markup?.contentCss ?? '',
    headerHtml: markup?.header_html ?? markup?.headerHtml ?? '',
    footerHtml: markup?.footer_html ?? markup?.footerHtml ?? '',
  });
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(normalized))
    .digest('hex')
    .slice(0, 8);
}

/**
 * Builds an immutable, tenant-scoped Cloudflare R2 object key for a template version bundle.
 */
export function buildTemplateContentKey({
  companyId,
  templateId,
  versionNumber = 1,
  contentHash,
}) {
  const tenant = sanitizeSegment(companyId, 'shared');
  const tpl = sanitizeSegment(templateId, crypto.randomBytes(6).toString('hex'));
  const ver = Math.max(1, Number(versionNumber) || 1);
  const hash = sanitizeSegment(contentHash, '00000000');
  return `tenants/${tenant}/templates/content/${tpl}/v${ver}_${hash}.json`;
}

/**
 * Checks whether a template record's textual content is non-empty inline in PostgreSQL.
 */
export function hasInlineTemplateContent(row) {
  if (!row || typeof row !== 'object') return false;
  return (
    String(row.content_html || '').trim().length > 0 ||
    String(row.content_css || '').trim().length > 0 ||
    String(row.header_html || '').trim().length > 0 ||
    String(row.footer_html || '').trim().length > 0
  );
}

/**
 * Uploads a template's HTML/CSS/header/footer bundle as an immutable JSON file in Cloudflare R2.
 * Falls back gracefully to inline DB strings if R2 is unconfigured or an upload fails.
 */
export async function saveTemplateContentToR2({
  companyId,
  templateId,
  versionNumber = 1,
  contentHtml = '',
  contentCss = '',
  headerHtml = '',
  footerHtml = '',
} = {}) {
  const markup = normalizeTemplateMarkup({ contentHtml, contentCss, headerHtml, footerHtml });
  const contentHash = computeTemplateContentHash(markup);
  const payload = JSON.stringify({
    schemaVersion: 1,
    companyId: String(companyId || ''),
    templateId: String(templateId || ''),
    version: Math.max(1, Number(versionNumber) || 1),
    content_html: markup.content_html,
    content_css: markup.content_css,
    header_html: markup.header_html,
    footer_html: markup.footer_html,
    content_sha256_8: contentHash,
    updated_at: new Date().toISOString(),
  });
  const bodyBuffer = Buffer.from(payload, 'utf8');

  if (!isR2Configured()) {
    return {
      storedInR2: false,
      contentR2Url: null,
      key: null,
      byteSize: bodyBuffer.length,
      contentHash,
      markup,
      dbContentHtml: markup.content_html,
      dbContentCss: markup.content_css,
      dbHeaderHtml: markup.header_html,
      dbFooterHtml: markup.footer_html,
    };
  }

  const key = buildTemplateContentKey({ companyId, templateId, versionNumber, contentHash });

  try {
    const uploaded = await uploadObjectToR2({
      key,
      bodyBuffer,
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'public, max-age=31536000, immutable',
    });
    return {
      storedInR2: true,
      contentR2Url: uploaded.url,
      key: uploaded.key,
      byteSize: uploaded.byteSize,
      contentHash,
      markup,
      dbContentHtml: '',
      dbContentCss: '',
      dbHeaderHtml: '',
      dbFooterHtml: '',
    };
  } catch (err) {
    console.warn('[TemplateContentStorage] R2 upload failed, preserving inline DB content:', err.message);
    return {
      storedInR2: false,
      contentR2Url: null,
      key: null,
      byteSize: bodyBuffer.length,
      contentHash,
      markup,
      dbContentHtml: markup.content_html,
      dbContentCss: markup.content_css,
      dbHeaderHtml: markup.header_html,
      dbFooterHtml: markup.footer_html,
    };
  }
}

function parseTemplateBundleJson(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeTemplateMarkup({
      contentHtml: parsed.content_html ?? parsed.contentHtml ?? '',
      contentCss: parsed.content_css ?? parsed.contentCss ?? '',
      headerHtml: parsed.header_html ?? parsed.headerHtml ?? '',
      footerHtml: parsed.footer_html ?? parsed.footerHtml ?? '',
    });
  } catch {
    return null;
  }
}

/**
 * Fetches a template content JSON file from R2 (strictly allowlisted R2_PUBLIC_URL or proxy key),
 * caching immutable version bundles in Redis/in-memory cache.
 */
export async function fetchTemplateContentFromR2(contentR2Url, db = null) {
  if (!contentR2Url || typeof contentR2Url !== 'string') return null;
  const cleanUrl = contentR2Url.trim();
  const key = extractR2KeyFromUrl(cleanUrl);
  const allowedPublic = isAllowedR2PublicUrl(cleanUrl);

  if (!allowedPublic && !key) {
    return null;
  }

  const cache = db ? getScopedCache(db) : null;
  const cacheKey = `tplcontent:${cleanUrl}`;
  if (cache) {
    const cached = await cache.get(cacheKey);
    if (cached && typeof cached === 'object') {
      return cached;
    }
  }

  let parsed = null;

  if (allowedPublic) {
    try {
      const res = await fetch(cleanUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(TEMPLATE_CONTENT_TIMEOUT_MS),
      });
      if (res.ok) {
        const text = await res.text();
        parsed = parseTemplateBundleJson(text);
      }
    } catch (err) {
      console.warn('[TemplateContentStorage] Public R2 fetch failed:', err.message);
    }
  }

  if (!parsed && key && isR2Configured()) {
    try {
      const obj = await getObjectFromR2(key);
      if (obj?.buffer) {
        parsed = parseTemplateBundleJson(obj.buffer.toString('utf8'));
      }
    } catch (err) {
      console.warn('[TemplateContentStorage] Signed R2 fallback fetch failed:', err.message);
    }
  }

  if (parsed && cache) {
    await cache.set(cacheKey, parsed, TEMPLATE_CONTENT_CACHE_TTL_SECONDS, 0.1);
  }

  return parsed;
}

/**
 * Populates content_html, content_css, header_html, and footer_html on a DB row
 * from its R2 file URL when DB text columns have been offloaded.
 */
export async function hydrateTemplateRecord(row, db = null) {
  if (!row || typeof row !== 'object') return row;
  if (!row.content_r2_url || hasInlineTemplateContent(row)) {
    return row;
  }
  const loaded = await fetchTemplateContentFromR2(row.content_r2_url, db);
  if (!loaded) {
    return row;
  }
  return {
    ...row,
    content_html: loaded.content_html,
    content_css: loaded.content_css,
    header_html: loaded.header_html,
    footer_html: loaded.footer_html,
  };
}

/**
 * Hydrates an array of document template (or version) rows in parallel.
 */
export async function hydrateTemplateRecords(rows, db = null) {
  if (!Array.isArray(rows) || rows.length === 0) return rows || [];
  return Promise.all(rows.map((row) => hydrateTemplateRecord(row, db)));
}
