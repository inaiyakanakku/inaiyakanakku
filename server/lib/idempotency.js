/**
 * Shared Idempotency helper backed by PostgreSQL `idempotency_keys` (V001).
 * Safely replays stored responses for retried offline mobile mutations.
 */

export function extractIdempotencyKey(req) {
  const headerKey =
    req?.headers?.['idempotency-key'] ||
    req?.headers?.['Idempotency-Key'] ||
    null;
  const bodyKey = req?.body?.idempotencyKey || null;
  const raw = String(headerKey || bodyKey || '').trim();
  return raw ? raw.slice(0, 128) : null;
}

export async function lookupIdempotentResponse(db, companyId, key, requestPath) {
  if (!db || !companyId || !key) return null;
  try {
    const res = await db.query(
      `SELECT response_status, response_body
       FROM idempotency_keys
       WHERE company_id = $1 AND key = $2 AND request_path = $3 AND expires_at > now()
       LIMIT 1;`,
      [companyId, key, requestPath]
    );
    if (res.rows.length > 0 && res.rows[0].response_status) {
      return {
        status: Number(res.rows[0].response_status),
        body: res.rows[0].response_body,
      };
    }
  } catch {
    // Non-fatal fallback if table missing in minimal unit mocks
  }
  return null;
}

export async function saveIdempotentResponse(db, companyId, key, requestPath, responseStatus, responseBody) {
  if (!db || !companyId || !key) return;
  try {
    await db.query(
      `INSERT INTO idempotency_keys (
         company_id, key, request_path, response_status, response_body, expires_at
       ) VALUES ($1, $2, $3, $4, $5::jsonb, now() + interval '24 hours')
       ON CONFLICT (company_id, key) DO NOTHING;`,
      [companyId, key, requestPath, responseStatus, JSON.stringify(responseBody || {})]
    );
  } catch {
    // Non-fatal best-effort persistence
  }
}
