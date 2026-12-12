import { resolveAssetUrlForStorage } from './objectStorage.js';

export const DEFAULT_USER_DATE_FORMAT = 'DD/MM/YYYY';
export const DEFAULT_USER_TIME_FORMAT = '12h';

export const ALLOWED_DATE_FORMATS = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD-MM-YYYY',
  'DD MMM YYYY',
];

export const ALLOWED_TIME_FORMATS = ['12h', '24h'];

export function normalizeUserDateFormat(val) {
  const clean = String(val || '').trim();
  return ALLOWED_DATE_FORMATS.includes(clean) ? clean : null;
}

export function normalizeUserTimeFormat(val) {
  const clean = String(val || '').trim().toLowerCase();
  if (clean === '24h' || clean === '24' || clean === '24-hour') return '24h';
  if (clean === '12h' || clean === '12' || clean === '12-hour') return '12h';
  return null;
}

export async function updateUserProfileRecord(db, req) {
  const { displayName, imageUrl, image_url, dateFormat, date_format, timeFormat, time_format } =
    req.body || {};

  const hasImageUpdate = imageUrl !== undefined || image_url !== undefined;
  const resolvedAvatar = hasImageUpdate
    ? await resolveAssetUrlForStorage(imageUrl !== undefined ? imageUrl : image_url, {
        companyId: req.company?.id || req.user.id,
        folder: 'avatars',
      })
    : { url: undefined };
  const targetImageUrl = resolvedAvatar.url;

  const rawDateFormat = dateFormat !== undefined ? dateFormat : date_format;
  const rawTimeFormat = timeFormat !== undefined ? timeFormat : time_format;
  const hasDateFormat = rawDateFormat !== undefined;
  const hasTimeFormat = rawTimeFormat !== undefined;

  const normalizedDateFormat = hasDateFormat ? normalizeUserDateFormat(rawDateFormat) : null;
  if (hasDateFormat && !normalizedDateFormat) {
    const err = new Error(`Unsupported dateFormat. Allowed: ${ALLOWED_DATE_FORMATS.join(', ')}`);
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const normalizedTimeFormat = hasTimeFormat ? normalizeUserTimeFormat(rawTimeFormat) : null;
  if (hasTimeFormat && !normalizedTimeFormat) {
    const err = new Error('Unsupported timeFormat. Allowed: 12h, 24h');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const hasDisplayName = Boolean(displayName && String(displayName).trim().length >= 2);
  if (!displayName && !hasImageUpdate && !hasDateFormat && !hasTimeFormat) {
    const err = new Error('At least displayName, imageUrl, dateFormat, or timeFormat must be provided.');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const result = await db.query(
    `UPDATE users
     SET display_name = CASE WHEN $1::boolean THEN $2 ELSE display_name END,
         image_url = CASE WHEN $3::boolean THEN $4 ELSE image_url END,
         date_format = CASE WHEN $5::boolean THEN $6 ELSE date_format END,
         time_format = CASE WHEN $7::boolean THEN $8 ELSE time_format END,
         updated_at = now()
     WHERE id = $9
     RETURNING id, email_normalized, display_name, image_url, status, date_format, time_format;`,
    [
      hasDisplayName,
      hasDisplayName ? String(displayName).trim() : null,
      hasImageUpdate,
      targetImageUrl || null,
      Boolean(hasDateFormat),
      normalizedDateFormat,
      Boolean(hasTimeFormat),
      normalizedTimeFormat,
      req.user.id,
    ]
  );

  if (result.rows.length === 0) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }

  const u = result.rows[0];
  return {
    id: u.id,
    email: u.email_normalized,
    displayName: u.display_name,
    imageUrl: u.image_url,
    status: u.status,
    dateFormat: u.date_format || DEFAULT_USER_DATE_FORMAT,
    timeFormat: u.time_format || DEFAULT_USER_TIME_FORMAT,
  };
}
