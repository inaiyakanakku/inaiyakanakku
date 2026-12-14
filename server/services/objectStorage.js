import crypto from 'crypto';

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

function normalizeBaseUrl(rawUrl) {
  let clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  return clean.replace(/\/+$/, '');
}

/**
 * Reads Cloudflare R2 configuration from environment variables.
 * Supports accidental trailing bucket path on R2_ENDPOINT cleanly.
 */
export function getR2Config() {
  const bucket = String(process.env.R2_BUCKET || '').trim();
  let endpoint = normalizeBaseUrl(process.env.R2_ENDPOINT || '');
  if (endpoint && bucket && endpoint.endsWith(`/${bucket}`)) {
    endpoint = endpoint.slice(0, -(`/${bucket}`.length)).replace(/\/+$/, '');
  }
  const accessKeyId = String(process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const publicUrl = normalizeBaseUrl(process.env.R2_PUBLIC_URL || '');
  const region = String(process.env.R2_REGION || 'auto').trim() || 'auto';

  return {
    bucket,
    endpoint,
    accessKeyId,
    secretAccessKey,
    publicUrl,
    region,
  };
}

/**
 * Returns true when Cloudflare R2 S3 credentials and bucket are configured.
 */
export function isR2Configured() {
  const cfg = getR2Config();
  return Boolean(cfg.bucket && cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey);
}

/**
 * Encodes an R2 object key path segment-by-segment cleanly without encoding slashes.
 */
export function encodeR2Key(key) {
  return String(key || '')
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Builds the externally reachable asset URL for a stored R2 object key.
 */
export function buildR2PublicAssetUrl(key) {
  const cfg = getR2Config();
  const encodedKey = encodeR2Key(key);
  if (cfg.publicUrl) {
    return `${cfg.publicUrl}/${encodedKey}`;
  }
  return `/api/v1/templates/r2/${encodedKey}`;
}

/**
 * Checks whether a URL belongs to the configured Cloudflare R2 public host.
 */
export function isAllowedR2PublicUrl(url) {
  const cfg = getR2Config();
  if (!cfg.publicUrl || !url) return false;
  const clean = String(url).trim();
  return clean.startsWith(`${cfg.publicUrl}/`);
}

/**
 * Extracts the bucket object key if `url` points to a managed R2 object URL.
 */
export function extractR2KeyFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  const cfg = getR2Config();
  if (cfg.publicUrl && clean.startsWith(`${cfg.publicUrl}/`)) {
    return decodeURIComponent(clean.slice(cfg.publicUrl.length + 1).split('?')[0]);
  }
  const proxyPrefix = '/api/v1/templates/r2/';
  if (clean.startsWith(proxyPrefix)) {
    return decodeURIComponent(clean.slice(proxyPrefix.length).split('?')[0]);
  }
  return null;
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

/**
 * Signs an S3-compatible HTTP request for Cloudflare R2 using AWS Signature Version 4.
 */
export function signR2Request({
  method,
  key,
  payloadBuffer = Buffer.alloc(0),
  contentType = '',
  cacheControl = '',
  now = new Date(),
}) {
  const cfg = getR2Config();
  if (!cfg.bucket || !cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error('Cloudflare R2 credentials are not configured.');
  }

  const endpointUrl = new URL(cfg.endpoint);
  const encodedPath = `/${encodeR2Key(`${cfg.bucket}/${key}`)}`;
  const targetUrl = `${cfg.endpoint}${encodedPath}`;

  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadSha256 = sha256Hex(payloadBuffer);

  const rawHeaders = {
    host: endpointUrl.host,
    'x-amz-content-sha256': payloadSha256,
    'x-amz-date': amzDate,
  };
  if (contentType) rawHeaders['content-type'] = contentType;
  if (cacheControl) rawHeaders['cache-control'] = cacheControl;

  const sortedHeaderKeys = Object.keys(rawHeaders).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${String(rawHeaders[k]).trim()}\n`)
    .join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    encodedPath,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadSha256,
  ].join('\n');

  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, cfg.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: targetUrl,
    headers: {
      ...rawHeaders,
      authorization,
    },
  };
}

/**
 * Uploads a Buffer to Cloudflare R2 and returns its public asset URL and object key.
 */
export async function uploadObjectToR2({
  key,
  bodyBuffer,
  contentType = 'application/octet-stream',
  cacheControl = 'public, max-age=31536000, immutable',
}) {
  const buf = Buffer.isBuffer(bodyBuffer) ? bodyBuffer : Buffer.from(bodyBuffer);
  const signed = signR2Request({
    method: 'PUT',
    key,
    payloadBuffer: buf,
    contentType,
    cacheControl,
  });

  const res = await fetch(signed.url, {
    method: 'PUT',
    headers: {
      ...signed.headers,
      'content-length': String(buf.length),
    },
    body: buf,
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return {
    key: encodeR2Key(key),
    url: buildR2PublicAssetUrl(key),
    bucket: getR2Config().bucket,
    byteSize: buf.length,
    contentType,
  };
}

/**
 * Downloads an object directly from Cloudflare R2 via signed S3 GET (used if R2_PUBLIC_URL is unset).
 */
export async function getObjectFromR2(key) {
  const signed = signR2Request({
    method: 'GET',
    key,
    payloadBuffer: Buffer.alloc(0),
  });
  const res = await fetch(signed.url, {
    method: 'GET',
    headers: signed.headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    return null;
  }
  const arrayBuf = await res.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuf),
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  };
}

/**
 * Best-effort deletion of an object key from Cloudflare R2.
 */
export async function deleteObjectFromR2(key) {
  if (!key || !isR2Configured()) return false;
  try {
    const signed = signR2Request({
      method: 'DELETE',
      key,
      payloadBuffer: Buffer.alloc(0),
    });
    const res = await fetch(signed.url, {
      method: 'DELETE',
      headers: signed.headers,
      signal: AbortSignal.timeout(10000),
    });
    return res.ok || res.status === 404;
  } catch (err) {
    console.warn('[ObjectStorage] Failed to delete R2 object:', err.message);
    return false;
  }
}

/**
 * Deletes an R2 object only if `url` points to a managed R2 object in our bucket.
 */
export async function deleteManagedR2Asset(url) {
  const key = extractR2KeyFromUrl(url);
  if (!key) return false;
  return deleteObjectFromR2(key);
}

/**
 * Parses a Data URI (`data:image/png;base64,...` or `data:image/svg+xml;utf8,...`) or raw Base64 payload
 * into `{ buffer, mimeType, ext, normalizedDataUri }`. Returns null for already-hosted URLs or non-image text.
 */
export function parseImagePayload(rawData, fallbackMime = 'image/png') {
  if (!rawData || typeof rawData !== 'string') return null;
  const trimmed = rawData.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return null;
  }

  const base64Match = trimmed.match(/^data:([a-zA-Z0-9.+_-]+\/[a-zA-Z0-9.+_-]+);base64,([\s\S]+)$/);
  if (base64Match) {
    const mimeType = base64Match[1].toLowerCase();
    const cleanB64 = base64Match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    return {
      mimeType,
      ext: MIME_TO_EXT[mimeType] || 'bin',
      buffer,
      normalizedDataUri: `data:${mimeType};base64,${cleanB64}`,
    };
  }

  const utf8SvgMatch = trimmed.match(/^data:image\/svg\+xml(?:;charset=[^;,]+)?(?:;utf8)?,([\s\S]+)$/i);
  if (utf8SvgMatch) {
    let svgText = utf8SvgMatch[1];
    try {
      if (svgText.includes('%')) svgText = decodeURIComponent(svgText);
    } catch (_) { }
    const buffer = Buffer.from(svgText, 'utf8');
    return {
      mimeType: 'image/svg+xml',
      ext: 'svg',
      buffer,
      normalizedDataUri: `data:image/svg+xml;base64,${buffer.toString('base64')}`,
    };
  }

  // Raw SVG XML markup
  if (/^<svg[\s>]/i.test(trimmed)) {
    const buffer = Buffer.from(trimmed, 'utf8');
    return {
      mimeType: 'image/svg+xml',
      ext: 'svg',
      buffer,
      normalizedDataUri: `data:image/svg+xml;base64,${buffer.toString('base64')}`,
    };
  }

  // Raw base64 string without data: prefix (strictly when fallbackMime is provided)
  const cleanRaw = trimmed.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/=]{16,}$/.test(cleanRaw)) {
    const mimeType = String(fallbackMime || 'image/png').toLowerCase();
    const buffer = Buffer.from(cleanRaw, 'base64');
    return {
      mimeType,
      ext: MIME_TO_EXT[mimeType] || 'png',
      buffer,
      normalizedDataUri: `data:${mimeType};base64,${cleanRaw}`,
    };
  }

  return null;
}

/**
 * Resolves an uploaded asset for persistent storage:
 * - Already-hosted URLs (`https://...`, `/api/...`, `/...`) pass through unchanged.
 * - Base64/Data URIs upload to Cloudflare R2 (`tenants/<companyId>/<folder>/<id>.<ext>`) when R2 is configured,
 *   returning the short CDN/public URL. Falls back gracefully to the inline Data URI if R2 is unconfigured or errors.
 */
export async function resolveAssetUrlForStorage(
  rawData,
  {
    companyId = 'shared',
    folder = 'assets',
    fallbackMime = 'image/png',
    preferredId = '',
    maxBytes = DEFAULT_MAX_BYTES,
  } = {}
) {
  if (rawData === undefined) return { url: undefined, storage: 'unchanged', byteSize: 0, mimeType: null };
  if (rawData === null || String(rawData).trim() === '') {
    return { url: null, storage: 'empty', byteSize: 0, mimeType: null };
  }

  const trimmed = String(rawData).trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return { url: trimmed, storage: 'url', byteSize: 0, mimeType: null };
  }

  const parsed = parseImagePayload(trimmed, fallbackMime);
  if (!parsed) {
    return { url: trimmed, storage: 'inline', byteSize: Buffer.byteLength(trimmed, 'utf8'), mimeType: null };
  }

  if (parsed.buffer.length > maxBytes) {
    const err = new Error(`Uploaded file exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
    err.statusCode = 400;
    throw err;
  }

  if (!isR2Configured()) {
    return {
      url: trimmed,
      storage: 'inline',
      byteSize: parsed.buffer.length,
      mimeType: parsed.mimeType,
    };
  }

  const safeTenant = String(companyId || 'shared').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeFolder = String(folder || 'assets').replace(/[^a-zA-Z0-9_/-]/g, '');
  const assetId = preferredId
    ? String(preferredId).replace(/[^a-zA-Z0-9_.-]/g, '')
    : `${folder.replace(/s$/, '')}_${crypto.randomBytes(8).toString('hex')}`;
  const objectKey = `tenants/${safeTenant}/${safeFolder}/${assetId}.${parsed.ext}`;

  try {
    const uploaded = await uploadObjectToR2({
      key: objectKey,
      bodyBuffer: parsed.buffer,
      contentType: parsed.mimeType,
    });
    return {
      url: uploaded.url,
      key: uploaded.key,
      storage: 'r2',
      byteSize: uploaded.byteSize,
      mimeType: parsed.mimeType,
    };
  } catch (err) {
    console.warn('[ObjectStorage] R2 upload failed, falling back to inline DB storage:', err.message);
    return {
      url: parsed.normalizedDataUri,
      storage: 'inline-fallback',
      byteSize: parsed.buffer.length,
      mimeType: parsed.mimeType,
    };
  }
}

/**
 * Fetches an asset from our configured R2 public URL and converts it to a Data URI for offline-safe PDF rendering.
 * Strictly validates URL against `R2_PUBLIC_URL` to prevent SSRF.
 */
export async function fetchR2AssetAsDataUri(url) {
  if (!isAllowedR2PublicUrl(url)) return null;
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength > DEFAULT_MAX_BYTES) return null;
    const mime = (res.headers.get('content-type') || 'image/png').split(';')[0].trim();
    return `data:${mime};base64,${Buffer.from(arrayBuf).toString('base64')}`;
  } catch (_) {
    return null;
  }
}

/**
 * Fetches an R2 object (via signed R2 GET or public R2 URL fallback) and returns `{ buffer, contentType }`.
 * Strictly enforces `isAllowedR2PublicUrl` / `extractR2KeyFromUrl` to prevent SSRF.
 */
export async function fetchR2ObjectByUrl(url) {
  if (!isAllowedR2PublicUrl(url)) {
    throw new Error('Blocked disallowed external asset URL');
  }
  const key = extractR2KeyFromUrl(url);
  if (key && isR2Configured()) {
    const obj = await getObjectFromR2(key);
    if (obj) return obj;
  }
  const res = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch R2 asset (HTTP ${res.status})`);
  }
  const arrayBuf = await res.arrayBuffer();
  if (arrayBuf.byteLength > DEFAULT_MAX_BYTES) {
    throw new Error('Fetched R2 asset exceeds maximum allowed size');
  }
  return {
    buffer: Buffer.from(arrayBuf),
    contentType: (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim(),
  };
}
