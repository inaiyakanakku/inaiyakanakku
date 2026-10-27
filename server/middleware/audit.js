/**
 * Shared Audit Logging Service
 * Persists sensitive mutations and security events directly into PostgreSQL
 */
export async function recordAudit(db, {
  companyId = null,
  actorUserId = null,
  action,
  targetType,
  targetId = null,
  details = {},
  ipAddress = null
}) {
  try {
    await db.query(
      `INSERT INTO audit_events 
        (company_id, actor_user_id, action, target_type, target_id, details, ip_address, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now());`,
      [
        companyId,
        actorUserId,
        action,
        targetType,
        targetId,
        JSON.stringify(details),
        ipAddress
      ]
    );
  } catch (err) {
    console.error('[Audit] Failed to record audit event:', err);
    // Audit failures should not crash non-critical paths, but are logged
  }
}
