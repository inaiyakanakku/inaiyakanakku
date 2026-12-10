import crypto from 'crypto';
import { isR2Configured, resolveAssetUrlForStorage } from './objectStorage.js';
import {
  buildTemplateContentKey,
  computeTemplateContentHash,
  saveTemplateContentToR2,
} from './templateContentStorage.js';

function makeInlinePredicate(columnExpr) {
  return `(LTRIM(${columnExpr}) LIKE 'data:image/%' OR LTRIM(${columnExpr}) LIKE '<svg%')`;
}

const SINGLE_COLUMN_SPECS = [
  {
    key: 'company_logos',
    table: 'company_profiles',
    idColumn: 'company_id',
    companyColumn: 'company_id',
    valueColumn: 'logo_file_id',
    folder: 'logos',
    mimeColumn: null,
    idPrefix: 'logo',
  },
  {
    key: 'product_images',
    table: 'products',
    idColumn: 'id',
    companyColumn: 'company_id',
    valueColumn: 'image_url',
    folder: 'products',
    mimeColumn: null,
    idPrefix: 'prod',
  },
  {
    key: 'product_barcodes',
    table: 'products',
    idColumn: 'id',
    companyColumn: 'company_id',
    valueColumn: 'barcode_image_url',
    folder: 'barcodes',
    mimeColumn: null,
    idPrefix: 'barcode',
  },
  {
    key: 'customer_images',
    table: 'customers',
    idColumn: 'id',
    companyColumn: 'company_id',
    valueColumn: 'image_url',
    folder: 'customers',
    mimeColumn: null,
    idPrefix: 'cust',
  },
  {
    key: 'account_images',
    table: 'accounts',
    idColumn: 'id',
    companyColumn: 'company_id',
    valueColumn: 'image_url',
    folder: 'accounts',
    mimeColumn: null,
    idPrefix: 'acc',
  },
  {
    key: 'signature_assets',
    table: 'signature_assets',
    idColumn: 'id',
    companyColumn: 'company_id',
    valueColumn: 'image_data',
    folder: 'signatures',
    mimeColumn: null,
    idPrefix: 'sig',
  },
  {
    key: 'template_image_assets',
    table: 'template_image_assets',
    idColumn: 'id',
    companyColumn: 'company_id',
    valueColumn: 'image_data',
    folder: 'templates',
    mimeColumn: 'mime_type',
    idPrefix: '',
  },
];

async function migrateColumnSpec(db, spec, { companyId, dryRun, remainingBudget }) {
  const pred = makeInlinePredicate(spec.valueColumn);
  const whereClauses = [`${spec.valueColumn} IS NOT NULL`, pred];
  const params = [];
  if (companyId) {
    params.push(companyId);
    whereClauses.push(`${spec.companyColumn} = $${params.length}`);
  }
  const whereSql = whereClauses.join(' AND ');
  const limitClause = remainingBudget !== null ? ` LIMIT $${params.length + 1}` : '';
  const queryParams = remainingBudget !== null ? [...params, Math.max(0, remainingBudget)] : params;

  const countRes = await db.query(`SELECT COUNT(*)::int AS cnt FROM ${spec.table} WHERE ${whereSql};`, params);
  const totalPendingBefore = Number(countRes.rows[0]?.cnt || 0);
  if (totalPendingBefore === 0 || (remainingBudget !== null && remainingBudget <= 0)) {
    return { pendingBefore: totalPendingBefore, migrated: 0, failed: 0, bytesOffloaded: 0 };
  }

  const selectCols = [
    `${spec.idColumn} AS row_id`,
    `${spec.companyColumn} AS tenant_id`,
    `${spec.valueColumn} AS raw_val`,
    spec.mimeColumn ? `${spec.mimeColumn} AS mime_val` : `NULL::text AS mime_val`,
  ].join(', ');

  const rowsRes = await db.query(
    `SELECT ${selectCols} FROM ${spec.table} WHERE ${whereSql} ORDER BY ${spec.idColumn} ASC${limitClause};`,
    queryParams
  );

  let migrated = 0;
  let failed = 0;
  let bytesOffloaded = 0;

  for (const row of rowsRes.rows) {
    const rawVal = String(row.raw_val || '');
    const byteLen = Buffer.byteLength(rawVal, 'utf8');
    if (dryRun) {
      migrated += 1;
      bytesOffloaded += byteLen;
      continue;
    }

    const preferredId = spec.idPrefix ? `${spec.idPrefix}_${String(row.row_id)}` : String(row.row_id);
    const resolved = await resolveAssetUrlForStorage(rawVal, {
      companyId: row.tenant_id || companyId || 'shared',
      folder: spec.folder,
      fallbackMime: row.mime_val || 'image/png',
      preferredId,
    });

    if (resolved.storage === 'r2' && resolved.url) {
      await db.query(
        `UPDATE ${spec.table} SET ${spec.valueColumn} = $1 WHERE ${spec.idColumn} = $2;`,
        [resolved.url, row.row_id]
      );
      migrated += 1;
      bytesOffloaded += byteLen;
    } else {
      failed += 1;
    }
  }

  return { pendingBefore: totalPendingBefore, migrated, failed, bytesOffloaded };
}

async function migrateUserAvatars(db, { companyId, dryRun, remainingBudget }) {
  const pred = makeInlinePredicate('u.image_url');
  const joinSql = companyId
    ? `JOIN company_memberships cm ON cm.user_id = u.id AND cm.company_id = $1`
    : '';
  const params = companyId ? [companyId] : [];
  const whereSql = `u.image_url IS NOT NULL AND ${pred}`;

  const countRes = await db.query(
    `SELECT COUNT(DISTINCT u.id)::int AS cnt FROM users u ${joinSql} WHERE ${whereSql};`,
    params
  );
  const totalPendingBefore = Number(countRes.rows[0]?.cnt || 0);
  if (totalPendingBefore === 0 || (remainingBudget !== null && remainingBudget <= 0)) {
    return { pendingBefore: totalPendingBefore, migrated: 0, failed: 0, bytesOffloaded: 0 };
  }

  const limitSql = remainingBudget !== null ? ` LIMIT $${params.length + 1}` : '';
  const queryParams = remainingBudget !== null ? [...params, Math.max(0, remainingBudget)] : params;

  const rowsRes = await db.query(
    `SELECT DISTINCT u.id AS user_id, u.image_url AS raw_val
     FROM users u ${joinSql}
     WHERE ${whereSql}
     ORDER BY u.id ASC${limitSql};`,
    queryParams
  );

  let migrated = 0;
  let failed = 0;
  let bytesOffloaded = 0;

  for (const row of rowsRes.rows) {
    const rawVal = String(row.raw_val || '');
    const byteLen = Buffer.byteLength(rawVal, 'utf8');
    if (dryRun) {
      migrated += 1;
      bytesOffloaded += byteLen;
      continue;
    }

    const resolved = await resolveAssetUrlForStorage(rawVal, {
      companyId: companyId || row.user_id,
      folder: 'avatars',
      preferredId: `user_${row.user_id}`,
    });

    if (resolved.storage === 'r2' && resolved.url) {
      await db.query(`UPDATE users SET image_url = $1, updated_at = now() WHERE id = $2;`, [
        resolved.url,
        row.user_id,
      ]);
      migrated += 1;
      bytesOffloaded += byteLen;
    } else {
      failed += 1;
    }
  }

  return { pendingBefore: totalPendingBefore, migrated, failed, bytesOffloaded };
}

async function migrateInlineTemplateHtmlImages(db, { companyId, dryRun, remainingBudget }) {
  const params = [];
  const whereClauses = [`content_html LIKE '%data:image/%'`];
  if (companyId) {
    params.push(companyId);
    whereClauses.push(`company_id = $${params.length}`);
  }
  const whereSql = whereClauses.join(' AND ');

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM document_templates WHERE ${whereSql};`,
    params
  );
  const totalPendingBefore = Number(countRes.rows[0]?.cnt || 0);
  if (totalPendingBefore === 0 || (remainingBudget !== null && remainingBudget <= 0)) {
    return { pendingBefore: totalPendingBefore, migrated: 0, failed: 0, bytesOffloaded: 0 };
  }

  const limitSql = remainingBudget !== null ? ` LIMIT $${params.length + 1}` : '';
  const queryParams = remainingBudget !== null ? [...params, Math.max(0, remainingBudget)] : params;

  const rowsRes = await db.query(
    `SELECT id, company_id, content_html FROM document_templates WHERE ${whereSql} ORDER BY id ASC${limitSql};`,
    queryParams
  );

  const dataUriRegex = /data:(image\/[a-zA-Z0-9.+_-]+);base64,([A-Za-z0-9+/=]{500,})/g;
  let migrated = 0;
  let failed = 0;
  let bytesOffloaded = 0;

  for (const row of rowsRes.rows) {
    const html = String(row.content_html || '');
    const matches = [...html.matchAll(dataUriRegex)];
    if (matches.length === 0) continue;

    if (dryRun) {
      migrated += matches.length;
      for (const m of matches) bytesOffloaded += Buffer.byteLength(m[0], 'utf8');
      continue;
    }

    let updatedHtml = html;
    let changed = false;
    for (const m of matches) {
      const fullUri = m[0];
      const mimeType = m[1];
      const imgId = `img_${crypto.randomBytes(8).toString('hex')}`;
      const resolved = await resolveAssetUrlForStorage(fullUri, {
        companyId: row.company_id || companyId || 'shared',
        folder: 'templates',
        fallbackMime: mimeType,
        preferredId: imgId,
      });
      if (resolved.storage === 'r2' && resolved.url) {
        updatedHtml = updatedHtml.replaceAll(fullUri, resolved.url);
        changed = true;
        migrated += 1;
        bytesOffloaded += Buffer.byteLength(fullUri, 'utf8');
      } else {
        failed += 1;
      }
    }

    if (changed) {
      await db.query(`UPDATE document_templates SET content_html = $1, updated_at = now() WHERE id = $2;`, [
        updatedHtml,
        row.id,
      ]);
    }
  }

  return { pendingBefore: totalPendingBefore, migrated, failed, bytesOffloaded };
}

const TEMPLATE_CONTENT_TABLES = [
  {
    key: 'template_content_files',
    table: 'document_templates',
    templateIdExpr: 'id',
    versionExpr: 'version',
  },
  {
    key: 'template_version_files',
    table: 'document_template_versions',
    templateIdExpr: 'template_id',
    versionExpr: 'version_number',
  },
];

async function extractInlineImagesBeforeBundle(html, companyId) {
  const dataUriRegex = /data:(image\/[a-zA-Z0-9.+_-]+);base64,([A-Za-z0-9+/=]{500,})/g;
  const matches = [...String(html || '').matchAll(dataUriRegex)];
  if (matches.length === 0) return String(html || '');

  let updated = String(html);
  for (const m of matches) {
    const fullUri = m[0];
    const mimeType = m[1];
    const imgId = `img_${crypto.randomBytes(8).toString('hex')}`;
    const resolved = await resolveAssetUrlForStorage(fullUri, {
      companyId: companyId || 'shared',
      folder: 'templates',
      fallbackMime: mimeType,
      preferredId: imgId,
    });
    if (resolved.storage === 'r2' && resolved.url) {
      updated = updated.replaceAll(fullUri, resolved.url);
    }
  }
  return updated;
}

async function migrateTemplateTableToR2Files(db, spec, uploadedBundleCache, { companyId, dryRun, remainingBudget }) {
  const nonEmptySql = `(COALESCE(LENGTH(content_html), 0) + COALESCE(LENGTH(content_css), 0) + COALESCE(LENGTH(header_html), 0) + COALESCE(LENGTH(footer_html), 0)) > 0`;
  const whereClauses = [`content_r2_url IS NULL`, nonEmptySql];
  const params = [];
  if (companyId) {
    params.push(companyId);
    whereClauses.push(`company_id = $${params.length}`);
  }
  const whereSql = whereClauses.join(' AND ');

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM ${spec.table} WHERE ${whereSql};`,
    params
  );
  const totalPendingBefore = Number(countRes.rows[0]?.cnt || 0);
  if (totalPendingBefore === 0 || (remainingBudget !== null && remainingBudget <= 0)) {
    return { pendingBefore: totalPendingBefore, migrated: 0, failed: 0, bytesOffloaded: 0 };
  }

  const limitSql = remainingBudget !== null ? ` LIMIT $${params.length + 1}` : '';
  const queryParams = remainingBudget !== null ? [...params, Math.max(0, remainingBudget)] : params;

  const rowsRes = await db.query(
    `SELECT id, company_id, ${spec.templateIdExpr} AS template_id, ${spec.versionExpr} AS version_number,
            content_html, content_css, header_html, footer_html
     FROM ${spec.table}
     WHERE ${whereSql}
     ORDER BY id ASC${limitSql};`,
    queryParams
  );

  let migrated = 0;
  let failed = 0;
  let bytesOffloaded = 0;

  for (const row of rowsRes.rows) {
    const rawHtml = String(row.content_html || '');
    const rawCss = String(row.content_css || '');
    const rawHeader = String(row.header_html || '');
    const rawFooter = String(row.footer_html || '');
    const totalBytes = Buffer.byteLength(rawHtml + rawCss + rawHeader + rawFooter, 'utf8');

    if (dryRun) {
      migrated += 1;
      bytesOffloaded += totalBytes;
      continue;
    }

    const effectiveCompanyId = row.company_id || companyId || 'shared';
    const cleanHtml = await extractInlineImagesBeforeBundle(rawHtml, effectiveCompanyId);
    const contentHash = computeTemplateContentHash({
      contentHtml: cleanHtml,
      contentCss: rawCss,
      headerHtml: rawHeader,
      footerHtml: rawFooter,
    });
    const dedupeKey = buildTemplateContentKey({
      companyId: effectiveCompanyId,
      templateId: row.template_id,
      versionNumber: row.version_number,
      contentHash,
    });

    let targetUrl = uploadedBundleCache.get(dedupeKey) || null;
    if (!targetUrl) {
      const saved = await saveTemplateContentToR2({
        companyId: effectiveCompanyId,
        templateId: row.template_id,
        versionNumber: row.version_number,
        contentHtml: cleanHtml,
        contentCss: rawCss,
        headerHtml: rawHeader,
        footerHtml: rawFooter,
      });
      if (saved.storedInR2 && saved.contentR2Url) {
        targetUrl = saved.contentR2Url;
        uploadedBundleCache.set(dedupeKey, targetUrl);
      }
    }

    if (targetUrl) {
      await db.query(
        `UPDATE ${spec.table}
         SET content_r2_url = $1, content_html = '', content_css = '', header_html = '', footer_html = ''
         WHERE id = $2;`,
        [targetUrl, row.id]
      );
      migrated += 1;
      bytesOffloaded += totalBytes;
    } else {
      failed += 1;
    }
  }

  return { pendingBefore: totalPendingBefore, migrated, failed, bytesOffloaded };
}

/**
 * Backfills existing inline Base64 / SVG assets across PostgreSQL tables into Cloudflare R2.
 * Idempotent: rows already pointing to https:// or /api/ URLs are skipped cleanly.
 */
export async function migrateDatabaseAssetsToR2(
  db,
  { companyId = null, dryRun = false, limit = 0 } = {}
) {
  if (!dryRun && !isR2Configured()) {
    const err = new Error(
      'Cloudflare R2 credentials (R2_BUCKET, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) are not configured.'
    );
    err.code = 'R2_NOT_CONFIGURED';
    err.statusCode = 400;
    throw err;
  }

  const useBudget = Number(limit) > 0;
  let remainingBudget = useBudget ? Number(limit) : null;

  const breakdown = {};
  let totalPendingBefore = 0;
  let totalMigrated = 0;
  let totalFailed = 0;
  let totalBytesOffloaded = 0;

  const recordResult = (key, res) => {
    breakdown[key] = res;
    totalPendingBefore += res.pendingBefore;
    totalMigrated += res.migrated;
    totalFailed += res.failed;
    totalBytesOffloaded += res.bytesOffloaded;
    if (remainingBudget !== null) {
      remainingBudget = Math.max(0, remainingBudget - res.migrated - res.failed);
    }
  };

  for (const spec of SINGLE_COLUMN_SPECS) {
    const res = await migrateColumnSpec(db, spec, { companyId, dryRun, remainingBudget });
    recordResult(spec.key, res);
  }

  const userRes = await migrateUserAvatars(db, { companyId, dryRun, remainingBudget });
  recordResult('user_avatars', userRes);

  const tplHtmlRes = await migrateInlineTemplateHtmlImages(db, { companyId, dryRun, remainingBudget });
  recordResult('template_inline_html', tplHtmlRes);

  const uploadedBundleCache = new Map();
  for (const tplSpec of TEMPLATE_CONTENT_TABLES) {
    const res = await migrateTemplateTableToR2Files(db, tplSpec, uploadedBundleCache, {
      companyId,
      dryRun,
      remainingBudget,
    });
    recordResult(tplSpec.key, res);
  }

  const remaining = dryRun
    ? totalPendingBefore
    : Math.max(0, totalPendingBefore - totalMigrated);

  return {
    dryRun,
    companyId: companyId || 'ALL',
    pendingBefore: totalPendingBefore,
    migrated: totalMigrated,
    failed: totalFailed,
    remaining,
    bytesOffloaded: totalBytesOffloaded,
    breakdown,
  };
}
