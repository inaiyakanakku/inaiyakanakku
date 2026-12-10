import express from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { getScopedCache } from '../lib/cache.js';
import { buildUpiUri } from '../lib/upiHelper.js';
import { requirePermission } from '../middleware/auth.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import {
  escapeHtml,
  compileTemplateHtml,
  computeChecksum,
  getMergeFieldsForModule,
  numberToWords,
  formatLineDiscount,
  generateServerWatermarkHtml,
} from '../services/documentEngine.js';
import {
  resolveAssetUrlForStorage,
  getObjectFromR2,
  isAllowedR2PublicUrl,
} from '../services/objectStorage.js';
import {
  saveTemplateContentToR2,
  hydrateTemplateRecord,
  hydrateTemplateRecords,
} from '../services/templateContentStorage.js';

// Extracts large Base64 data URIs from template HTML and replaces them with R2 URLs (when configured) or server asset URLs (/api/v1/templates/images/:id)
async function sanitizeTemplateHtmlImages(html, companyId, db) {
  if (!html || typeof html !== 'string' || !html.includes('data:image/')) {
    return html;
  }
  // Safe, non-greedy, non-backtracking base64 image pattern (strictly base64 chars without whitespace)
  const dataUriRegex = /data:(image\/[a-zA-Z0-9.+_-]+);base64,([A-Za-z0-9+/=]{10,})/g;
  let sanitized = html;
  const matches = [...html.matchAll(dataUriRegex)];
  for (const match of matches) {
    const fullDataUri = match[0];
    const mimeType = match[1];
    const rawBase64 = match[2];
    if (rawBase64.length < 500) continue; // Skip tiny SVG/1px spacers

    const byteSize = Math.round((rawBase64.length * 3) / 4);
    const id = `img_${crypto.randomBytes(8).toString('hex')}`;
    const filename = `${id}.${mimeType.split('/')[1] || 'png'}`;

    try {
      const resolved = await resolveAssetUrlForStorage(fullDataUri.trim(), {
        companyId,
        folder: 'templates',
        fallbackMime: mimeType,
        preferredId: id,
      });
      if (resolved.storage === 'r2') {
        sanitized = sanitized.replaceAll(fullDataUri, resolved.url);
        continue;
      }
      await db.query(
        `INSERT INTO template_image_assets (id, company_id, original_filename, mime_type, byte_size, image_data)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [id, companyId, filename, mimeType, byteSize, fullDataUri.trim()]
      );
      const serverUrl = `/api/v1/templates/images/${id}`;
      sanitized = sanitized.replaceAll(fullDataUri, serverUrl);
    } catch (err) {
      console.warn('[TemplatesRoute] Failed to persist extracted image asset:', err.message);
    }
  }
  return sanitized;
}

export function createTemplatesRouter(db, authenticate) {
  const router = express.Router();
  const cache = getScopedCache(db);

  // 0a. Public GET /api/v1/templates/images/:id (Serve template image assets to browsers and PDF engines without requiring auth headers)
  router.get('/images/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await db.query(
        `SELECT id, mime_type, image_data FROM template_image_assets WHERE id = $1;`,
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Template image not found.' } });
      }

      const { mime_type, image_data } = result.rows[0];
      if (isAllowedR2PublicUrl(image_data)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.redirect(302, image_data);
      }
      let rawBase64 = image_data;
      if (rawBase64.includes(';base64,')) {
        rawBase64 = rawBase64.split(';base64,')[1];
      }
      rawBase64 = rawBase64.replace(/\s+/g, '');
      const buffer = Buffer.from(rawBase64, 'base64');
      res.setHeader('Content-Type', mime_type || 'image/png');
      res.setHeader('Content-Length', buffer.length);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.end(buffer);
    } catch (err) {
      next(err);
    }
  });

  // 0a-2. Public GET /api/v1/templates/r2/* (Signed R2 proxy fallback when R2_PUBLIC_URL is not configured)
  router.get('/r2/*', async (req, res, next) => {
    try {
      const objectKey = decodeURIComponent(req.params[0] || '').replace(/^\/+/, '');
      if (!objectKey || objectKey.includes('..')) {
        return res.status(400).json({ error: { code: 'INVALID_KEY', message: 'Invalid storage object key.' } });
      }
      const obj = await getObjectFromR2(objectKey);
      if (!obj) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Object not found.' } });
      }
      res.setHeader('Content-Type', obj.contentType || 'application/octet-stream');
      res.setHeader('Content-Length', obj.buffer.length);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.end(obj.buffer);
    } catch (err) {
      next(err);
    }
  });

  // 0b. POST /api/v1/templates/images (Upload image asset for template)
  router.post('/images', async (req, res, next) => {
    try {
      let companyId = req.company?.id || null;
      if (!companyId && req.headers.authorization?.startsWith('Bearer ')) {
        const token = req.headers.authorization.substring(7).trim();
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        try {
          const sessionResult = await db.query(
            `SELECT active_company_id FROM sessions WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now();`,
            [tokenHash]
          );
          if (sessionResult.rows.length > 0) {
            companyId = sessionResult.rows[0].active_company_id;
          }
        } catch { }
      }
      if (!companyId) {
        try {
          const fallbackComp = await db.query(`SELECT id FROM companies ORDER BY created_at ASC LIMIT 1;`);
          if (fallbackComp.rows.length > 0) {
            companyId = fallbackComp.rows[0].id;
          }
        } catch { }
      }

      let { image_data, imageData, original_filename, filename, mime_type, mimeType } = req.body || {};
      const rawData = image_data || imageData;

      if (!rawData || typeof rawData !== 'string') {
        return res.status(400).json({
          error: { code: 'INVALID_IMAGE_DATA', message: 'Valid image data (base64 string or data URL) is required.' },
        });
      }

      let resolvedMime = mime_type || mimeType || 'image/png';
      if (rawData.startsWith('data:image/')) {
        const match = rawData.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,/);
        if (match) {
          resolvedMime = match[1];
        }
      }

      let base64Payload = rawData;
      if (base64Payload.includes(';base64,')) {
        base64Payload = base64Payload.split(';base64,')[1];
      }
      base64Payload = base64Payload.replace(/\s+/g, '');
      const byteSize = Math.round((base64Payload.length * 3) / 4);

      const id = `img_${crypto.randomBytes(8).toString('hex')}`;
      const finalFileName = original_filename || filename || `${id}.${resolvedMime.split('/')[1] || 'png'}`;

      const resolvedUpload = await resolveAssetUrlForStorage(rawData.trim(), {
        companyId,
        folder: 'templates',
        fallbackMime: resolvedMime,
        preferredId: id,
      });
      const storedValue = resolvedUpload.storage === 'r2' ? resolvedUpload.url : rawData.trim();
      const responseUrl = resolvedUpload.storage === 'r2' ? resolvedUpload.url : `/api/v1/templates/images/${id}`;

      await db.query(
        `INSERT INTO template_image_assets (id, company_id, original_filename, mime_type, byte_size, image_data)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [id, companyId, finalFileName, resolvedMime, byteSize, storedValue]
      );

      return res.status(201).json({
        data: {
          id,
          url: responseUrl,
          original_filename: finalFileName,
          mime_type: resolvedMime,
          byte_size: byteSize,
          storage: resolvedUpload.storage,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.use(authenticate);

  // 1. GET /api/v1/templates - List templates with filters and pagination
  router.get('/', requirePermission('templates:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const rawModule = req.query.moduleApiName || req.query.module;
      const {
        purpose,
        format,
        search,
        status = 'ACTIVE',
        limit = 50,
        offset = 0,
      } = req.query;

      let query = `
        SELECT t.id, t.name, t.description, t.module_api_name, t.document_purpose, t.output_format,
               t.page_size, t.orientation, t.is_active, t.is_default, t.version,
               t.content_html, t.content_css, t.header_html, t.footer_html, t.content_r2_url, t.sample_data,
               t.created_at, t.updated_at,
               u.display_name as creator_name,
               COALESCE(u_upd.display_name, u.display_name, 'Admin') as last_modified_by
        FROM document_templates t
        LEFT JOIN users u ON u.id = t.created_by
        LEFT JOIN users u_upd ON u_upd.id = t.updated_by
        WHERE t.company_id = $1 AND t.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (rawModule) {
        const mod = rawModule.trim().toLowerCase();
        if (mod === 'orders') {
          query += ` AND (LOWER(t.module_api_name) = 'orders' OR (LOWER(t.module_api_name) = 'invoices' AND t.is_default = true))`;
        } else if (mod === 'invoices') {
          query += ` AND LOWER(t.module_api_name) = 'invoices'`;
        } else {
          query += ` AND LOWER(t.module_api_name) = $${pIdx++}`;
          params.push(mod);
        }
      }

      if (purpose) {
        query += ` AND t.document_purpose = $${pIdx++}`;
        params.push(purpose);
      }

      if (format) {
        query += ` AND t.output_format = $${pIdx++}`;
        params.push(format);
      }

      if (status === 'ACTIVE') {
        query += ` AND t.is_active = true`;
      } else if (status === 'INACTIVE') {
        query += ` AND t.is_active = false`;
      }

      if (search && search.trim()) {
        query += ` AND (t.name ILIKE $${pIdx} OR t.module_api_name ILIKE $${pIdx} OR t.description ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY t.is_default DESC, t.updated_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++}`;
      params.push(parseInt(limit, 10) || 50, parseInt(offset, 10) || 0);

      const hasFilters = Boolean(search && search.trim()) || parseInt(offset, 10) > 0 || (parseInt(limit, 10) || 50) !== 50;
      const cacheKey = `templates:${companyId}:list:${rawModule || 'all'}:${purpose || 'all'}:${format || 'all'}:${status}`;

      const fetchTemplatesList = async () => {
        const result = await db.query(query, params);
        const hydratedRows = await hydrateTemplateRecords(result.rows, db);
        const countRes = await db.query(
          `SELECT COUNT(*) FROM document_templates WHERE company_id = $1 AND deleted_at IS NULL`,
          [companyId]
        );
        return {
          data: serializeRecord(hydratedRows),
          pagination: {
            total: parseInt(countRes.rows[0].count, 10),
            limit: parseInt(limit, 10) || 50,
            offset: parseInt(offset, 10) || 0,
          },
        };
      };

      const payload = hasFilters
        ? await fetchTemplatesList()
        : await cache.getOrSet(cacheKey, 120, fetchTemplatesList, { jitterRatio: 0.1 });

      return res.status(200).json(payload);
    } catch (err) {
      next(err);
    }
  });

  // 2. GET /api/v1/modules/:moduleApiName/merge-fields - Merge fields allowlist
  router.get('/merge-fields/:moduleApiName', requirePermission('templates:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { moduleApiName } = req.params;

      const fields = await getMergeFieldsForModule(db, companyId, moduleApiName);
      return res.status(200).json({ data: fields });
    } catch (err) {
      next(err);
    }
  });

  // 3. GET /api/v1/templates/:id - Get template details with version history (supports id='default')
  const handleGetTemplate = async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      let result;
      if (id === 'default') {
        const mod = (req.query.module || req.query.moduleApiName || 'invoices').toLowerCase();
        result = await db.query(
          `SELECT t.*, u.display_name as creator_name,
                  COALESCE(u_upd.display_name, u.display_name, 'Admin') as last_modified_by
           FROM document_templates t
           LEFT JOIN users u ON u.id = t.created_by
           LEFT JOIN users u_upd ON u_upd.id = t.updated_by
           WHERE t.company_id = $1 AND t.deleted_at IS NULL AND t.is_active = true
             AND (LOWER(t.module_api_name) = $2 OR ($2 = 'orders' AND LOWER(t.module_api_name) = 'invoices') OR ($2 = 'invoices' AND LOWER(t.module_api_name) = 'orders'))
           ORDER BY t.is_default DESC, t.updated_at DESC
           LIMIT 1`,
          [companyId, mod]
        );
        if (result.rows.length === 0) {
          result = await db.query(
            `SELECT t.*, u.display_name as creator_name,
                    COALESCE(u_upd.display_name, u.display_name, 'Admin') as last_modified_by
             FROM document_templates t
             LEFT JOIN users u ON u.id = t.created_by
             LEFT JOIN users u_upd ON u_upd.id = t.updated_by
             WHERE t.company_id = $1 AND t.deleted_at IS NULL AND t.is_active = true
             ORDER BY t.is_default DESC, t.updated_at DESC
             LIMIT 1`,
            [companyId]
          );
        }
      } else {
        const lookup = buildRecordLookup(id, 't', 1);
        if (!lookup.isValid) {
          return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
        }
        result = await db.query(
          `SELECT t.*, u.display_name as creator_name,
                  COALESCE(u_upd.display_name, u.display_name, 'Admin') as last_modified_by
           FROM document_templates t
           LEFT JOIN users u ON u.id = t.created_by
           LEFT JOIN users u_upd ON u_upd.id = t.updated_by
           WHERE ${lookup.clause} AND t.company_id = $2 AND t.deleted_at IS NULL`,
          [lookup.param, companyId]
        );
      }

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Document template not found.' },
        });
      }

      const template = await hydrateTemplateRecord(result.rows[0], db);

      // Fetch versions
      const versionsRes = await db.query(
        `SELECT v.id, v.version_number, v.change_summary, v.created_at, u.display_name as author_name
         FROM document_template_versions v
         LEFT JOIN users u ON u.id = v.created_by
         WHERE v.template_id = $1 AND v.company_id = $2
         ORDER BY v.version_number DESC`,
        [template.id, companyId]
      );

      return res.status(200).json({
        data: {
          ...serializeRecord(template),
          versions: versionsRes.rows,
        },
      });
    } catch (err) {
      next(err);
    }
  };

  router.get('/:id', requirePermission('templates:view'), handleGetTemplate);
  router.get('/:id/edit', requirePermission('templates:view'), handleGetTemplate);

  // 4. POST /api/v1/templates - Create new template
  const handleCreateTemplate = async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;
      const name = req.body.name;
      const description = req.body.description !== undefined ? req.body.description : (req.body.desc || '');
      const moduleApiName = (req.body.moduleApiName || req.body.module_api_name || '').trim();
      const documentPurpose = req.body.documentPurpose || req.body.document_purpose || 'INVOICE';
      const outputFormat = req.body.outputFormat || req.body.output_format || 'PDF';
      const pageSize = req.body.pageSize || req.body.page_size || 'A4';
      const orientation = req.body.orientation || 'PORTRAIT';
      const locale = req.body.locale || 'en-IN';
      const isDefault = req.body.isDefault !== undefined ? req.body.isDefault : (req.body.is_default !== undefined ? req.body.is_default : false);
      const contentHtml = req.body.contentHtml !== undefined ? req.body.contentHtml : req.body.content_html;
      const contentCss = req.body.contentCss !== undefined ? req.body.contentCss : (req.body.content_css || '');
      const headerHtml = req.body.headerHtml !== undefined ? req.body.headerHtml : (req.body.header_html || '');
      const footerHtml = req.body.footerHtml !== undefined ? req.body.footerHtml : (req.body.footer_html || '');
      const sampleData = req.body.sampleData || req.body.sample_data || {};
      const changeSummary = req.body.changeSummary || req.body.change_summary || 'Initial template version creation';

      if (!name || !name.trim()) {
        return res.status(400).json({
          error: { code: 'VALIDATION_FAILED', message: 'Template name is required.' },
        });
      }

      if (!moduleApiName) {
        return res.status(400).json({
          error: { code: 'VALIDATION_FAILED', message: 'Target module API name is required.' },
        });
      }

      let resolvedContentHtml = contentHtml !== undefined ? contentHtml : '';
      if (!resolvedContentHtml || !resolvedContentHtml.trim()) {
        return res.status(400).json({
          error: { code: 'VALIDATION_FAILED', message: 'Template HTML content cannot be empty.' },
        });
      }
      resolvedContentHtml = await sanitizeTemplateHtmlImages(resolvedContentHtml, companyId, db);

      // Check name uniqueness per company
      const dupCheck = await db.query(
        `SELECT id FROM document_templates WHERE company_id = $1 AND name = $2 AND deleted_at IS NULL`,
        [companyId, name.trim()]
      );
      if (dupCheck.rows.length > 0) {
        return res.status(409).json({
          error: { code: 'NAME_CONFLICT', message: `A template named "${name.trim()}" already exists.` },
        });
      }

      // If set as default, reset other defaults for this module
      if (isDefault) {
        await db.query(
          `UPDATE document_templates SET is_default = false WHERE company_id = $1 AND module_api_name = $2`,
          [companyId, moduleApiName]
        );
      }

      const templateId = crypto.randomUUID();
      const orgRecordId = await allocateOrgRecordId(companyId, 'document_templates', db);
      const publicId = generatePublicId();

      const savedBundle = await saveTemplateContentToR2({
        companyId,
        templateId,
        versionNumber: 1,
        contentHtml: resolvedContentHtml,
        contentCss,
        headerHtml,
        footerHtml,
      });

      // Insert template
      const insRes = await db.query(
        `INSERT INTO document_templates (
           id, company_id, name, description, module_api_name, document_purpose, output_format,
           page_size, orientation, locale, is_default, version,
           content_html, content_css, header_html, footer_html, content_r2_url, sample_data,
           created_by, updated_by,
           public_id, org_record_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, $12, $13, $14, $15, $16, $17, $18, $18, $19, $20)
         RETURNING *`,
        [
          templateId,
          companyId,
          name.trim(),
          description?.trim() || '',
          moduleApiName,
          documentPurpose,
          outputFormat,
          pageSize,
          orientation,
          locale,
          Boolean(isDefault),
          savedBundle.dbContentHtml,
          savedBundle.dbContentCss,
          savedBundle.dbHeaderHtml,
          savedBundle.dbFooterHtml,
          savedBundle.contentR2Url,
          JSON.stringify(sampleData),
          userId,
          publicId,
          orgRecordId,
        ]
      );

      const template = {
        ...insRes.rows[0],
        content_html: savedBundle.markup.content_html,
        content_css: savedBundle.markup.content_css,
        header_html: savedBundle.markup.header_html,
        footer_html: savedBundle.markup.footer_html,
      };

      // Record Version 1 snapshot
      await db.query(
        `INSERT INTO document_template_versions (
           company_id, template_id, version_number, content_html, content_css,
           header_html, footer_html, content_r2_url, change_summary, created_by
         ) VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9)`,
        [
          companyId,
          template.id,
          savedBundle.dbContentHtml,
          savedBundle.dbContentCss,
          savedBundle.dbHeaderHtml,
          savedBundle.dbFooterHtml,
          savedBundle.contentR2Url,
          changeSummary,
          userId,
        ]
      );

      await cache.delByPrefix(`templates:${companyId}:`);
      return res.status(201).json({ data: serializeRecord(template) });
    } catch (err) {
      next(err);
    }
  };

  router.post('/', requirePermission('templates:manage'), handleCreateTemplate);
  router.post('/create', requirePermission('templates:manage'), handleCreateTemplate);

  // 5. PATCH /api/v1/templates/:id - Update template with automated versioning
  const handleUpdateTemplate = async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;

      if (req.params.id === 'default' || req.params.id === 'tmpl_default') {
        return res.status(400).json({
          error: {
            code: 'CANNOT_MODIFY_DEFAULT_TEMPLATE',
            message: 'Cannot update the system default template directly. Please create a new template.',
          },
        });
      }

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const curRes = await db.query(
        `SELECT * FROM document_templates WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL`,
        [lookup.param, companyId]
      );
      if (curRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
        });
      }
      const cur = await hydrateTemplateRecord(curRes.rows[0], db);

      const name = req.body.name;
      const description = req.body.description !== undefined ? req.body.description : req.body.desc;
      const moduleApiName = req.body.moduleApiName || req.body.module_api_name;
      const documentPurpose = req.body.documentPurpose !== undefined ? req.body.documentPurpose : req.body.document_purpose;
      const outputFormat = req.body.outputFormat !== undefined ? req.body.outputFormat : req.body.output_format;
      const pageSize = req.body.pageSize !== undefined ? req.body.pageSize : req.body.page_size;
      const orientation = req.body.orientation;
      const locale = req.body.locale;
      const isDefault = req.body.isDefault !== undefined ? req.body.isDefault : req.body.is_default;
      const isActive = req.body.isActive !== undefined ? req.body.isActive : req.body.is_active;
      const contentHtml = req.body.contentHtml !== undefined ? req.body.contentHtml : req.body.content_html;
      const contentCss = req.body.contentCss !== undefined ? req.body.contentCss : req.body.content_css;
      const headerHtml = req.body.headerHtml !== undefined ? req.body.headerHtml : req.body.header_html;
      const footerHtml = req.body.footerHtml !== undefined ? req.body.footerHtml : req.body.footer_html;
      const sampleData = req.body.sampleData !== undefined ? req.body.sampleData : req.body.sample_data;
      const changeSummary = req.body.changeSummary || req.body.change_summary || 'Template update';

      if (name && name.trim() !== cur.name) {
        const dupCheck = await db.query(
          `SELECT id FROM document_templates WHERE company_id = $1 AND name = $2 AND id != $3 AND deleted_at IS NULL`,
          [companyId, name.trim(), cur.id]
        );
        if (dupCheck.rows.length > 0) {
          return res.status(409).json({
            error: { code: 'NAME_CONFLICT', message: `A template named "${name.trim()}" already exists.` },
          });
        }
      }

      const resolvedContentHtml = contentHtml !== undefined ? await sanitizeTemplateHtmlImages(contentHtml, companyId, db) : undefined;

      const contentChanged =
        (resolvedContentHtml !== undefined && resolvedContentHtml !== cur.content_html) ||
        (contentCss !== undefined && contentCss !== cur.content_css) ||
        (headerHtml !== undefined && headerHtml !== cur.header_html) ||
        (footerHtml !== undefined && footerHtml !== cur.footer_html);

      const nextVersion = contentChanged ? cur.version + 1 : cur.version;

      let savedBundle = null;
      if (contentChanged) {
        savedBundle = await saveTemplateContentToR2({
          companyId,
          templateId: cur.id,
          versionNumber: nextVersion,
          contentHtml: resolvedContentHtml !== undefined ? resolvedContentHtml : cur.content_html,
          contentCss: contentCss !== undefined ? contentCss : cur.content_css,
          headerHtml: headerHtml !== undefined ? headerHtml : cur.header_html,
          footerHtml: footerHtml !== undefined ? footerHtml : cur.footer_html,
        });
      }

      if (isDefault) {
        await db.query(
          `UPDATE document_templates SET is_default = false WHERE company_id = $1 AND module_api_name = $2`,
          [companyId, moduleApiName || cur.module_api_name]
        );
      }

      const updatedRes = await db.query(
        `UPDATE document_templates
         SET name = COALESCE($1, name),
             description = COALESCE($2, description),
             module_api_name = COALESCE($3, module_api_name),
             document_purpose = COALESCE($4, document_purpose),
             output_format = COALESCE($5, output_format),
             page_size = COALESCE($6, page_size),
             orientation = COALESCE($7, orientation),
             locale = COALESCE($8, locale),
             is_default = COALESCE($9, is_default),
             is_active = COALESCE($10, is_active),
             content_html = COALESCE($11, content_html),
             content_css = COALESCE($12, content_css),
             header_html = COALESCE($13, header_html),
             footer_html = COALESCE($14, footer_html),
             content_r2_url = CASE WHEN $15 THEN $16 ELSE content_r2_url END,
             sample_data = COALESCE($17, sample_data),
             version = $18,
             updated_by = $19,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $20 AND company_id = $21
         RETURNING *`,
        [
          name ? name.trim() : null,
          description !== undefined ? (description ? description.trim() : '') : null,
          moduleApiName ? moduleApiName.trim() : null,
          documentPurpose !== undefined ? documentPurpose : null,
          outputFormat !== undefined ? outputFormat : null,
          pageSize !== undefined ? pageSize : null,
          orientation !== undefined ? orientation : null,
          locale !== undefined ? locale : null,
          isDefault !== undefined ? Boolean(isDefault) : null,
          isActive !== undefined ? Boolean(isActive) : null,
          savedBundle ? savedBundle.dbContentHtml : null,
          savedBundle ? savedBundle.dbContentCss : null,
          savedBundle ? savedBundle.dbHeaderHtml : null,
          savedBundle ? savedBundle.dbFooterHtml : null,
          Boolean(savedBundle),
          savedBundle ? savedBundle.contentR2Url : null,
          sampleData ? JSON.stringify(sampleData) : null,
          nextVersion,
          userId,
          cur.id,
          companyId,
        ]
      );

      const updated = savedBundle
        ? {
            ...updatedRes.rows[0],
            content_html: savedBundle.markup.content_html,
            content_css: savedBundle.markup.content_css,
            header_html: savedBundle.markup.header_html,
            footer_html: savedBundle.markup.footer_html,
          }
        : await hydrateTemplateRecord(updatedRes.rows[0], db);

      // If content changed, record immutable version snapshot
      if (contentChanged) {
        await db.query(
          `INSERT INTO document_template_versions (
             company_id, template_id, version_number, content_html, content_css,
             header_html, footer_html, content_r2_url, change_summary, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            companyId,
            cur.id,
            nextVersion,
            savedBundle.dbContentHtml,
            savedBundle.dbContentCss,
            savedBundle.dbHeaderHtml,
            savedBundle.dbFooterHtml,
            savedBundle.contentR2Url,
            changeSummary,
            userId,
          ]
        );
      }

      await cache.delByPrefix(`templates:${companyId}:`);
      return res.status(200).json({ data: serializeRecord(updated) });
    } catch (err) {
      next(err);
    }
  };

  router.patch('/:id', requirePermission('templates:manage'), handleUpdateTemplate);
  router.put('/:id', requirePermission('templates:manage'), handleUpdateTemplate);
  router.post('/:id/edit', requirePermission('templates:manage'), handleUpdateTemplate);
  router.patch('/:id/edit', requirePermission('templates:manage'), handleUpdateTemplate);
  router.put('/:id/edit', requirePermission('templates:manage'), handleUpdateTemplate);

  // 6. POST /api/v1/templates/:id/duplicate - Duplicate template
  router.post('/:id/duplicate', requirePermission('templates:manage'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const sourceRes = await db.query(
        `SELECT * FROM document_templates WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL`,
        [lookup.param, companyId]
      );
      if (sourceRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
        });
      }
      const src = await hydrateTemplateRecord(sourceRes.rows[0], db);

      const copyId = crypto.randomUUID();
      const copyName = `${src.name} (Copy ${Date.now().toString().slice(-4)})`;
      const orgRecordId = await allocateOrgRecordId(companyId, 'document_templates', db);
      const publicId = generatePublicId();

      const savedBundle = await saveTemplateContentToR2({
        companyId,
        templateId: copyId,
        versionNumber: 1,
        contentHtml: src.content_html,
        contentCss: src.content_css,
        headerHtml: src.header_html,
        footerHtml: src.footer_html,
      });

      const insRes = await db.query(
        `INSERT INTO document_templates (
           id, company_id, name, description, module_api_name, document_purpose, output_format,
           page_size, orientation, locale, is_default, version,
           content_html, content_css, header_html, footer_html, content_r2_url, sample_data,
           created_by, updated_by,
           public_id, org_record_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false, 1, $11, $12, $13, $14, $15, $16, $17, $17, $18, $19)
         RETURNING *`,
        [
          copyId,
          companyId,
          copyName,
          src.description || '',
          src.module_api_name,
          src.document_purpose,
          src.output_format,
          src.page_size,
          src.orientation,
          src.locale,
          savedBundle.dbContentHtml,
          savedBundle.dbContentCss,
          savedBundle.dbHeaderHtml,
          savedBundle.dbFooterHtml,
          savedBundle.contentR2Url,
          JSON.stringify(src.sample_data || {}),
          userId,
          publicId,
          orgRecordId,
        ]
      );

      const copy = {
        ...insRes.rows[0],
        content_html: savedBundle.markup.content_html,
        content_css: savedBundle.markup.content_css,
        header_html: savedBundle.markup.header_html,
        footer_html: savedBundle.markup.footer_html,
      };

      await db.query(
        `INSERT INTO document_template_versions (
           company_id, template_id, version_number, content_html, content_css,
           header_html, footer_html, content_r2_url, change_summary, created_by
         ) VALUES ($1, $2, 1, $3, $4, $5, $6, $7, 'Duplicated from template ' || $8, $9)`,
        [
          companyId,
          copy.id,
          savedBundle.dbContentHtml,
          savedBundle.dbContentCss,
          savedBundle.dbHeaderHtml,
          savedBundle.dbFooterHtml,
          savedBundle.contentR2Url,
          src.name,
          userId,
        ]
      );

      await cache.delByPrefix(`templates:${companyId}:`);
      return res.status(201).json({ data: serializeRecord(copy) });
    } catch (err) {
      next(err);
    }
  });

  // 7. POST /api/v1/templates/:id/preview - Safe render preview
  router.post('/:id/preview', requirePermission('templates:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      let payloadData = req.body.data || {};
      const entityId = req.body.entityId || req.body.recordId;

      // Demonstration sample data fallback
      const defaultSampleLines = [
        {
          item_number: 1,
          product_name: 'Organic Barnyard Millet Flakes 500g',
          description: 'Roasted vacuum sealed healthy breakfast flakes',
          hsn_code: '19041090',
          quantity: 2,
          uom: 'PKT',
          unit_price: '80.00',
          selling_price: '80.00',
          tax_rate: '5',
          discount: '',
          tax_amount: '8.00',
          line_total: '168.00',
        },
        {
          item_number: 2,
          product_name: 'Foxtail Millet Cookies 200g',
          description: 'Traditional organic jaggery baked cookies',
          hsn_code: '19053100',
          quantity: 4,
          uom: 'PKT',
          unit_price: '50.00',
          selling_price: '50.00',
          tax_rate: '5',
          discount: '5%',
          tax_amount: '9.50',
          line_total: '199.50',
        },
        {
          item_number: 3,
          product_name: 'Little Millet Ready-to-Cook Mix 1kg',
          description: 'Stone-ground unpolished nutritious mix',
          hsn_code: '19042000',
          quantity: 1,
          uom: 'KG',
          unit_price: '172.50',
          selling_price: '172.50',
          tax_rate: '0',
          discount: '',
          tax_amount: '0.00',
          line_total: '172.50',
        },
      ];

      if (entityId) {
        try {
          const trimmed = String(entityId).trim();
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);
          const isOrgRecordId = /^\d{12,30}$/.test(trimmed);
          const isBigInt = /^\d{1,11}$/.test(trimmed);
          const conditions = [];
          const params = [companyId];
          let paramIdx = 2;

          if (isUuid) {
            conditions.push(`(i.public_id = $${paramIdx} OR i.id = $${paramIdx})`);
            params.push(trimmed);
          } else if (isOrgRecordId) {
            conditions.push(`i.org_record_id = $${paramIdx}::numeric`);
            params.push(trimmed);
          } else if (isBigInt) {
            conditions.push(`i.internal_id = $${paramIdx}::bigint`);
            params.push(trimmed);
          } else {
            conditions.push(`i.invoice_number = $${paramIdx}`);
            params.push(trimmed);
          }

          const invRes = await db.query(
            `SELECT i.*, COALESCE(c.display_name, i.customer_name) as customer_display_name,
                    c.customer_code, c.gstin as customer_gstin, c.billing_address, c.shipping_address,
                    c.phone as customer_phone, c.email as customer_email, c.notes as customer_notes
             FROM invoices i
             LEFT JOIN customers c ON c.id = i.customer_id
             WHERE i.company_id = $1 AND (${conditions.join(' OR ')})
             ORDER BY i.created_at DESC LIMIT 1`,
            params
          );
          if (invRes.rows.length > 0) {
            const inv = invRes.rows[0];
            let rawItems = inv.items;
            if (typeof rawItems === 'string') {
              try { rawItems = JSON.parse(rawItems); } catch (_) { rawItems = []; }
            }
            if (!Array.isArray(rawItems) || rawItems.length === 0) {
              if (inv.issue_snapshot && typeof inv.issue_snapshot === 'object' && Array.isArray(inv.issue_snapshot.items)) {
                rawItems = inv.issue_snapshot.items;
              } else if (typeof inv.issue_snapshot === 'string') {
                try {
                  const parsed = JSON.parse(inv.issue_snapshot);
                  if (Array.isArray(parsed.items)) rawItems = parsed.items;
                } catch (_) { }
              }
            }
            if (!Array.isArray(rawItems) || rawItems.length === 0) {
              const itemsRes = await db.query(
                `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id`,
                [inv.id]
              ).catch(() => ({ rows: [] }));
              rawItems = itemsRes.rows || [];
            }

            const itemsSource = Array.isArray(rawItems) && rawItems.length > 0 ? rawItems : defaultSampleLines;
            const formattedLines = itemsSource.map((it, idx) => {
              const pName = it.product_name || it.productName || it.item_name || it.description || it.name || `Item ${idx + 1}`;
              const desc = it.description && it.description !== pName ? it.description : '';
              const hsn = it.hsn_code || it.hsnSac || it.hsn || it.hsn_sac || '-';
              const qty = it.quantity !== undefined ? it.quantity : (it.qty !== undefined ? it.qty : 1);
              const uom = it.uom || it.unit || 'PCS';
              const price = it.unit_price !== undefined ? it.unit_price : (it.unitPrice !== undefined ? it.unitPrice : (it.price !== undefined ? it.price : (it.rate !== undefined ? it.rate : (it.selling_price ?? it.sellingPrice ?? 0))));
              const rateStr = isNaN(Number(price)) ? String(price) : Number(price).toFixed(2);
              const rawSellingPrice = it.selling_price !== undefined ? it.selling_price : (it.sellingPrice !== undefined ? it.sellingPrice : price);
              const sellingPriceStr = isNaN(Number(rawSellingPrice)) ? String(rawSellingPrice) : Number(rawSellingPrice).toFixed(2);
              const taxRate = it.tax_rate !== undefined ? it.tax_rate : (it.taxRate !== undefined ? it.taxRate : (it.gst_rate !== undefined ? it.gst_rate : (it.taxPercent || 0)));
              const discStr = formatLineDiscount(
                it.discount,
                it.discountPercent ?? it.discount_percent,
                it.discountAmount ?? it.discount_amount,
                (Number(price) || 0) * (Number(qty) || 1)
              );
              const taxAmt = it.tax_amount !== undefined
                ? Number(it.tax_amount).toFixed(2)
                : (it.taxAmount !== undefined ? Number(it.taxAmount).toFixed(2) : (it.totalTax !== undefined ? Number(it.totalTax).toFixed(2) : '0.00'));
              const total = it.line_total !== undefined
                ? it.line_total
                : (it.lineTotal !== undefined ? it.lineTotal : (it.total !== undefined ? it.total : (it.taxable_amount || it.taxableValue || it.amount || 0)));
              const totalStr = isNaN(Number(total)) ? String(total) : Number(total).toFixed(2);

              return {
                item_number: idx + 1,
                product_name: pName,
                description: desc,
                hsn_code: hsn,
                quantity: qty,
                uom,
                unit_price: rateStr,
                selling_price: sellingPriceStr,
                tax_rate: String(taxRate),
                discount: discStr,
                tax_amount: taxAmt,
                line_total: totalStr,
              };
            });

            const custName = inv.customer_display_name || inv.customer_name || 'Customer';
            const custAddress = (inv.billing_address || inv.shipping_address || '').trim();
            const custGstin = (inv.customer_gstin || inv.gstin || '').trim();
            const custPhone = inv.customer_phone || inv.phone || '';
            const custEmail = inv.customer_email || inv.email || '';
            const invNotes = inv.notes || inv.terms_conditions || '';
            const custNotes = inv.customer_notes || '';
            const effectiveNotes = invNotes || custNotes || 'Thank you for your business!';
            const issueDate = inv.issue_date
              ? (typeof inv.issue_date === 'string' && inv.issue_date.includes('-') && inv.issue_date.length === 10 ? inv.issue_date : new Date(inv.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
              : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
            const dueDate = inv.due_date
              ? (typeof inv.due_date === 'string' && inv.due_date.includes('-') && inv.due_date.length === 10 ? inv.due_date : new Date(inv.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
              : issueDate;
            const grandTotalNum = Number(inv.grand_total || inv.total || 0);
            const amountPaidNum = Number(inv.amount_paid || 0);
            const balanceDueNum = inv.balance_due !== undefined && inv.balance_due !== null && amountPaidNum > 0
              ? Number(inv.balance_due)
              : Math.max(0, grandTotalNum - amountPaidNum);
            const lineGrossSum = formattedLines.reduce(
              (acc, it) => acc + ((Number(it.unit_price) || 0) * (Number(it.quantity) || 0)),
              0
            );
            const rawDiscountTotal = Number(inv.discount_total || 0);
            const rawExtraDiscount = Number(inv.extra_discount || 0);
            const lineDiscountSum = itemsSource.reduce((acc, it) => {
              const explicitAmt = Number(it.discountAmount ?? it.discount_amount ?? 0);
              if (explicitAmt > 0) return acc + explicitAmt;
              const q = Number(it.quantity ?? it.qty ?? 1) || 0;
              const p = Number(it.unit_price ?? it.unitPrice ?? it.price ?? it.rate ?? it.selling_price ?? it.sellingPrice ?? 0) || 0;
              const pct = Number(it.discountPercent ?? it.discount_percent ?? 0) || 0;
              return acc + (pct > 0 ? Math.round(q * p * (pct / 100) * 100) / 100 : 0);
            }, 0);
            const discountTotalNum = rawDiscountTotal > 0
              ? rawDiscountTotal
              : Math.round((lineDiscountSum + rawExtraDiscount) * 100) / 100;
            const grossTotalNum = lineGrossSum > 0
              ? lineGrossSum
              : (Number(inv.subtotal || 0) + discountTotalNum);

            const grandTotal = grandTotalNum.toFixed(2);
            const grossTotal = grossTotalNum.toFixed(2);
            const amountPaid = amountPaidNum.toFixed(2);
            const netAmount = balanceDueNum.toFixed(2);
            const subtotal = Number(inv.subtotal || 0).toFixed(2);
            const taxTotal = Number(inv.tax_total || 0).toFixed(2);
            const words = numberToWords(netAmount);

            const docData = {
              document_number: inv.invoice_number,
              invoice_number: inv.invoice_number,
              issue_date: issueDate,
              due_date: dueDate,
              place_of_supply: inv.place_of_supply || '33 - Tamil Nadu',
              gross_total: grossTotal,
              subtotal,
              taxable_total: subtotal,
              tax_total: taxTotal,
              cgst_total: Number(inv.cgst_total || 0).toFixed(2),
              sgst_total: Number(inv.sgst_total || 0).toFixed(2),
              igst_total: Number(inv.igst_total || 0).toFixed(2),
              round_off: Number(inv.round_off || 0).toFixed(2),
              total_discount: discountTotalNum.toFixed(2),
              discount_total: discountTotalNum.toFixed(2),
              extra_discount: rawExtraDiscount.toFixed(2),
              amount_paid: amountPaid,
              already_paid: amountPaid,
              balance_due: netAmount,
              net_amount: netAmount,
              grand_total: grandTotal,
              amount_payable: netAmount,
              total: grandTotal,
              amount_in_words: words,
              total_items: String(formattedLines.length),
              total_qty: String(formattedLines.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)),
              notes: effectiveNotes,
              terms: inv.terms_conditions || invNotes || '',
              terms_conditions: inv.terms_conditions || invNotes || '',
            };

            const invoiceData = {
              ...docData,
              invoice_no: inv.invoice_number,
              number: inv.invoice_number,
              date: issueDate,
              payment_due_date: dueDate,
              customer_notes: custNotes || effectiveNotes,
              status: inv.status || 'ISSUED',
            };

            const customerData = {
              name: custName,
              customer_name: custName,
              customer_code: inv.customer_code || '',
              address: custAddress,
              billing_address: custAddress,
              shipping_address: inv.shipping_address || custAddress,
              phone: custPhone,
              gstin: custGstin,
              email: custEmail,
              notes: custNotes || effectiveNotes,
            };

            payloadData = {
              ...payloadData,
              document: { ...docData, ...(payloadData.document || {}) },
              invoices: { ...invoiceData, ...(payloadData.invoices || {}) },
              invoice: { ...invoiceData, ...(payloadData.invoice || {}) },
              customers: { ...customerData, ...(payloadData.customers || {}) },
              customer: { ...customerData, ...(payloadData.customer || {}) },
              lines: formattedLines,
              items: formattedLines,
            };
          }
        } catch (fetchErr) {
          console.warn('[TemplatePreview] Could not load entity details:', fetchErr.message);
        }
      }

      let template;
      if (id === 'default') {
        const mod = (req.body.moduleApiName || req.body.module || req.query.module || req.query.moduleApiName || 'invoices').toLowerCase();
        const tmplRes = await db.query(
          `SELECT * FROM document_templates
           WHERE company_id = $1 AND deleted_at IS NULL AND is_active = true
             AND (LOWER(module_api_name) = $2 OR ($2 = 'orders' AND LOWER(module_api_name) = 'invoices') OR ($2 = 'invoices' AND LOWER(module_api_name) = 'orders'))
           ORDER BY is_default DESC, updated_at DESC
           LIMIT 1`,
          [companyId, mod]
        );
        if (tmplRes.rows.length === 0) {
          const anyRes = await db.query(
            `SELECT * FROM document_templates
             WHERE company_id = $1 AND deleted_at IS NULL AND is_active = true
             ORDER BY is_default DESC, updated_at DESC
             LIMIT 1`,
            [companyId]
          );
          if (anyRes.rows.length === 0) {
            return res.status(404).json({
              error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
            });
          }
          template = anyRes.rows[0];
        } else {
          template = tmplRes.rows[0];
        }
      } else {
        const lookup = buildRecordLookup(id, '', 1);
        if (!lookup.isValid) {
          return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
        }
        const tmplRes = await db.query(
          `SELECT * FROM document_templates WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL`,
          [lookup.param, companyId]
        );
        if (tmplRes.rows.length === 0) {
          if (req.body.content_html) {
            template = {
              id,
              name: 'Draft Template',
              content_html: req.body.content_html,
              content_css: req.body.content_css || '',
              version: 1,
              output_format: 'HTML',
              page_size: 'A4',
            };
          } else {
            return res.status(404).json({
              error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
            });
          }
        } else {
          template = tmplRes.rows[0];
        }
      }

      if (template && template.content_r2_url) {
        template = await hydrateTemplateRecord(template, db);
      }

      // Fetch company profile for tokens
      const compRes = await db.query(
        `SELECT c.legal_name, c.display_name, c.country_code, c.timezone, c.base_currency,
                cp.address_line1, cp.address_line2, cp.city, cp.state_region as state_name,
                cp.postal_code, cp.contact_phone, cp.contact_email, cp.website, cp.logo_file_id,
                gp.gstin, gp.registration_type
         FROM companies c
         LEFT JOIN company_profiles cp ON cp.company_id = c.id
         LEFT JOIN company_gst_profiles gp ON gp.company_id = c.id
         WHERE c.id = $1`,
        [companyId]
      );
      const companyProfile = compRes.rows[0] || {};
      const orgGstEnabled = companyProfile.registration_type !== 'UNREGISTERED';

      // Load company signature asset if configured
      let defaultSig = null;
      try {
        const sigRes = await db.query(
          `SELECT * FROM signature_assets WHERE company_id = $1 ORDER BY is_default DESC, created_at DESC LIMIT 1`,
          [companyId]
        );
        defaultSig = sigRes.rows[0];
      } catch (_) { }

      // Normalize signature image URI to base64
      let sigImageUrl = defaultSig?.image_data ||
        'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="220" height="70"><path d="M 15 45 C 35 15, 60 55, 85 25 C 110 5, 130 50, 160 30 C 180 15, 205 35, 210 20" stroke="%231e3a8a" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="20" y="65" font-family="sans-serif" font-size="11" fill="%234b5563">Sundar Pichappa (Authorized)</text></svg>';
      if (sigImageUrl.startsWith('data:image/svg+xml;utf8,')) {
        const rawSvg = sigImageUrl.replace('data:image/svg+xml;utf8,', '');
        sigImageUrl = `data:image/svg+xml;base64,${Buffer.from(rawSvg).toString('base64')}`;
      }

      // Default sample context when previewing without an entity
      const defaultSampleContext = {
        document: {
          document_number: 'AKM-2026-0048',
          invoice_number: 'AKM-2026-0048',
          issue_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          due_date: new Date(Date.now() + 15 * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          place_of_supply: '33 - Tamil Nadu',
          gross_total: '550.00',
          subtotal: '530.00',
          tax_total: orgGstEnabled ? '10.00' : '0.00',
          cgst_total: orgGstEnabled ? '5.00' : '0.00',
          sgst_total: orgGstEnabled ? '5.00' : '0.00',
          igst_total: '0.00',
          round_off: '0.00',
          total_discount: '20.00',
          discount_total: '20.00',
          amount_paid: '0.00',
          already_paid: '0.00',
          balance_due: orgGstEnabled ? '540.00' : '530.00',
          net_amount: orgGstEnabled ? '540.00' : '530.00',
          grand_total: orgGstEnabled ? '540.00' : '530.00',
          amount_payable: orgGstEnabled ? '540.00' : '530.00',
          total: orgGstEnabled ? '540.00' : '530.00',
          amount_in_words: orgGstEnabled ? 'Five Hundred And Forty Rupees Only' : 'Five Hundred And Thirty Rupees Only',
          total_items: '3',
          total_qty: '7',
          copy_title: 'ORIGINAL FOR RECIPIENT',
          notes: 'Thank you for your business! Goods once sold will not be taken back.',
        },
        invoices: {
          invoice_number: 'AKM-2026-0048',
          invoice_no: 'AKM-2026-0048',
          number: 'AKM-2026-0048',
          issue_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          due_date: new Date(Date.now() + 15 * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          payment_due_date: new Date(Date.now() + 15 * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          place_of_supply: '33 - Tamil Nadu',
          gross_total: '550.00',
          subtotal: '530.00',
          tax_total: orgGstEnabled ? '10.00' : '0.00',
          cgst_total: orgGstEnabled ? '5.00' : '0.00',
          sgst_total: orgGstEnabled ? '5.00' : '0.00',
          igst_total: '0.00',
          round_off: '0.00',
          discount_total: '20.00',
          grand_total: orgGstEnabled ? '540.00' : '530.00',
          total: orgGstEnabled ? '540.00' : '530.00',
          amount_in_words: orgGstEnabled ? 'Five Hundred And Forty Rupees Only' : 'Five Hundred And Thirty Rupees Only',
          notes: 'Thank you for your business! Goods once sold will not be taken back.',
          customer_notes: 'Please ensure fragile packaging for cookies.',
          terms_conditions: 'Payment due within 15 days of invoice date.',
          status: 'ISSUED',
        },
        customers: {
          customer_name: 'Swayam Organic Stores',
          name: 'Swayam Organic Stores',
          customer_code: 'CUST-0024',
          address: '12 East Veli Street, Madurai, Tamil Nadu - 625001',
          billing_address: '12 East Veli Street, Madurai, Tamil Nadu - 625001',
          shipping_address: '12 East Veli Street, Madurai, Tamil Nadu - 625001',
          phone: '+91 94431 23456',
          gstin: '33AABCA9999Z1Z5',
          city: 'Madurai',
          state_name: 'Tamil Nadu',
          postal_code: '625001',
          email: 'accounts@swayamorganic.in',
          notes: 'Preferred delivery slot: Morning 10 AM - 1 PM.',
        },
        customer: {
          name: 'Swayam Organic Stores',
          customer_name: 'Swayam Organic Stores',
          customer_code: 'CUST-0024',
          address: '12 East Veli Street, Madurai, Tamil Nadu - 625001',
          billing_address: '12 East Veli Street, Madurai, Tamil Nadu - 625001',
          shipping_address: '12 East Veli Street, Madurai, Tamil Nadu - 625001',
          phone: '+91 94431 23456',
          gstin: '33AABCA9999Z1Z5',
          city: 'Madurai',
          state_name: 'Tamil Nadu',
          postal_code: '625001',
          email: 'accounts@swayamorganic.in',
          notes: 'Preferred delivery slot: Morning 10 AM - 1 PM.',
        },
        lines: defaultSampleLines,
        items: defaultSampleLines,
      };

      // Load company payment methods to resolve configured bank details & QR for preview fidelity
      let resolvedPreviewBank = {};
      try {
        const settRes = await db.query(
          `SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'payment_methods' LIMIT 1;`,
          [companyId]
        );
        if (settRes.rows[0]) {
          let pmVal = settRes.rows[0].setting_value;
          if (typeof pmVal === 'string') {
            try { pmVal = JSON.parse(pmVal); } catch (_) { }
          }
          if (Array.isArray(pmVal)) {
            const bankMethod =
              pmVal.find((m) => m.type === 'BANK' && m.is_default) ||
              pmVal.find((m) => m.type === 'BANK' && m.enabled !== false) ||
              pmVal.find((m) => m.type === 'BANK');
            if (bankMethod) {
              resolvedPreviewBank = {
                bank_name: bankMethod.bank_name || bankMethod.name || '',
                bank_account_holder: bankMethod.account_holder || '',
                bank_person_name: bankMethod.account_holder || '',
                bank_account_no: bankMethod.account_number || '',
                bank_ifsc: bankMethod.ifsc_code || '',
                bank_branch: bankMethod.branch || '',
                bank_account_type: bankMethod.account_type || '',
                bank_gpay: bankMethod.gpay_number || bankMethod.gpay || '',
                bank_upi_id: bankMethod.upi_id || '',
                payment_qr_url: bankMethod.qr_code_url || '',
                qr_code_url: bankMethod.qr_code_url || '',
              };
            }
          }
        }
      } catch (_) { }

      // Generate dynamic QR code to pay the bill along with bank details for that specific amount
      const previewDocAmount = Number(
        payloadData?.document?.amount_payable ??
        payloadData?.document?.grand_total ??
        defaultSampleContext?.document?.amount_payable ??
        0
      ).toFixed(2);
      const previewDocNumber =
        payloadData?.document?.document_number ??
        payloadData?.document?.invoice_number ??
        defaultSampleContext?.document?.document_number ??
        'INV';

      const targetUpiId = (
        resolvedPreviewBank.bank_upi_id ||
        resolvedPreviewBank.bank_gpay ||
        payloadData?.company?.bank_upi_id ||
        payloadData?.company?.bank_gpay ||
        payloadData?.banking?.upiId ||
        payloadData?.banking?.upi_id ||
        template?.sample_data?.company?.bank_upi_id ||
        '202611prtvvsy4lwa9npstqrsbrp@cbin'
      ).trim();

      if (targetUpiId) {
        const payee =
          resolvedPreviewBank.bank_account_holder ||
          resolvedPreviewBank.bank_person_name ||
          companyProfile.legal_name ||
          companyProfile.display_name ||
          'Merchant';
        const dynamicUpiUri = buildUpiUri({
          upiId: targetUpiId,
          payeeName: payee,
          amount: previewDocAmount,
          note: `Bill ${previewDocNumber}`,
        });
        try {
          const qrDataUrl = await QRCode.toDataURL(dynamicUpiUri, { margin: 2, width: 256 });
          resolvedPreviewBank.payment_qr_url = qrDataUrl;
          resolvedPreviewBank.qr_code_url = qrDataUrl;
          resolvedPreviewBank.payment_qr_data = dynamicUpiUri;
          resolvedPreviewBank.bank_upi_id = targetUpiId;
          if (!resolvedPreviewBank.bank_gpay) {
            resolvedPreviewBank.bank_gpay = targetUpiId;
          }
        } catch (err) {
          console.warn('[TemplatePreview] Error generating dynamic payment QR:', err.message);
        }
      }
      if (!resolvedPreviewBank.payment_qr_url) {
        resolvedPreviewBank.payment_qr_url = '/sample-payment-qr.png';
        resolvedPreviewBank.qr_code_url = '/sample-payment-qr.png';
      }

      // Merge context cleanly (deep merge nested sections so partial overrides preserve base values)
      const baseCompanyCtx = {
        legal_name: companyProfile.legal_name || 'AK MILLET SNACKS',
        display_name: companyProfile.display_name || 'AK MILLET SNACKS',
        logo_url: companyProfile.logo_file_id || '',
        gstin: orgGstEnabled ? (companyProfile.gstin || '').trim() : '',
        registration_type: companyProfile.registration_type || 'REGULAR',
        gst_enabled: orgGstEnabled,
        address_line1: companyProfile.address_line1 || 'No:2, Mailai Ramamurthy Street , Vembuli Nagar,- Sembakkam, Chengalpattu',
        city: companyProfile.city || 'Chengalpattu',
        state_name: companyProfile.state_name || 'TAMIL NADU',
        postal_code: companyProfile.postal_code || '600073',
        contact_phone: companyProfile.contact_phone || '+91 9841788855',
        contact_email: companyProfile.contact_email || 'akmilletsnacks@gmail.com',
        website: companyProfile.website || 'https://akmillets.com',
        bank_name: 'Central Bank of India',
        bank_account_holder: 'AK MILLET SNACKS',
        bank_account_no: '4174825560',
        bank_ifsc: 'CBIN0283692',
        bank_branch: 'TAMBARAM ,SELIAYUR',
        bank_upi_id: '202611prtvvsy4lwa9npstqrsbrp@cbin',
        bank_account_type: 'Current Account',
        bank_gpay: '9025978855',
        ...Object.fromEntries(Object.entries(resolvedPreviewBank).filter(([, v]) => Boolean(v))),
      };

      const sampleData = template.sample_data || {};
      const context = {
        ...defaultSampleContext,
        ...sampleData,
        ...payloadData,
        company: {
          ...(sampleData.company || {}),
          ...baseCompanyCtx,
          ...Object.fromEntries(Object.entries(resolvedPreviewBank).filter(([, v]) => Boolean(v))),
          ...(payloadData.company || {}),
        },
        current_user: {
          display_name: req.user.displayName || 'Authorized User',
          email: req.user.email || 'user@company.local',
        },
        signature: {
          image_url: sigImageUrl,
          signer_name: defaultSig?.signer_name || 'Sundar Pichappa',
          designation: defaultSig?.signer_designation || 'Managing Director',
          signed_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
          ...(payloadData.signature || {}),
        },
        document: {
          ...defaultSampleContext.document,
          ...(sampleData.document || {}),
          ...(payloadData.document || {}),
        },
        invoices: {
          ...defaultSampleContext.invoices,
          ...(sampleData.invoices || {}),
          ...(payloadData.invoices || {}),
        },
        customers: {
          ...defaultSampleContext.customers,
          ...(sampleData.customers || {}),
          ...(payloadData.customers || {}),
        },
        customer: {
          ...defaultSampleContext.customer,
          ...(sampleData.customer || {}),
          ...(payloadData.customer || {}),
        },
      };

      const htmlToRender = req.body.content_html !== undefined ? req.body.content_html : (template ? template.content_html : '');
      const cssToRender = req.body.content_css !== undefined ? req.body.content_css : (template ? template.content_css : '');
      let renderedHtml = compileTemplateHtml(htmlToRender, cssToRender, context);

      // Fetch module document layout settings (watermark, branding) and inject if configured
      try {
        const modApiName = template?.module_api_name || req.query.module || 'invoices';
        const layoutRes = await db.query(
          `SELECT settings FROM page_layouts 
           WHERE company_id = $1 AND (UPPER(entity_type) = UPPER($2) OR LOWER(entity_type) = LOWER($2)) AND layout_type = 'DOCUMENT_SETTINGS'
           ORDER BY updated_at DESC LIMIT 1`,
          [companyId, modApiName]
        );
        if (layoutRes.rows[0]?.settings) {
          const moduleDocSettings = typeof layoutRes.rows[0].settings === 'string'
            ? JSON.parse(layoutRes.rows[0].settings)
            : layoutRes.rows[0].settings;

          if (moduleDocSettings?.branding?.showWatermark && !renderedHtml.includes('data-watermark=') && !renderedHtml.includes('data-document-watermark=')) {
            const wmHtml = generateServerWatermarkHtml(moduleDocSettings.branding);
            if (wmHtml) {
              if (renderedHtml.includes('class="swipe-invoice-sheet"')) {
                renderedHtml = renderedHtml.replace(/class="swipe-invoice-sheet"([^>]*)>/i, `class="swipe-invoice-sheet"$1>\n${wmHtml}`);
              } else if (renderedHtml.includes('</body>')) {
                renderedHtml = renderedHtml.replace('</body>', `${wmHtml}\n</body>`);
              } else {
                renderedHtml = `<div style="position: relative;">\n${wmHtml}\n${renderedHtml}</div>`;
              }
            }
          }
        }
      } catch (layoutErr) {
        console.warn('[TemplatesRoute] Could not inject watermark into preview:', layoutErr.message);
      }

      const checksum = computeChecksum(renderedHtml);

      return res.status(200).json({
        data: {
          templateId: template?.id || id,
          version: template?.version || 1,
          outputFormat: template?.output_format || 'HTML',
          pageSize: template?.page_size || 'A4',
          checksumSha256: checksum,
          html: renderedHtml,
          rendered_html: renderedHtml,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 8. DELETE /api/v1/templates/:id - Soft delete
  const handleDeleteTemplate = async (req, res, next) => {
    try {
      const companyId = req.company.id;

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const delRes = await db.query(
        `UPDATE document_templates
         SET deleted_at = CURRENT_TIMESTAMP, is_active = false
         WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL
         RETURNING id, name, public_id, org_record_id`,
        [lookup.param, companyId]
      );

      if (delRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found or already deleted.' },
        });
      }

      await cache.delByPrefix(`templates:${companyId}:`);
      return res.status(200).json({
        data: {
          id: delRes.rows[0].public_id || delRes.rows[0].id,
          message: `Template "${delRes.rows[0].name}" safely archived. Historical documents remain intact.`,
        },
      });
    } catch (err) {
      next(err);
    }
  };

  router.delete('/:id', requirePermission('templates:manage'), handleDeleteTemplate);
  router.delete('/:id/delete', requirePermission('templates:manage'), handleDeleteTemplate);
  router.post('/:id/delete', requirePermission('templates:manage'), handleDeleteTemplate);

  return router;
}
