import express from 'express';
import crypto from 'crypto';
import { requirePermission } from '../middleware/auth.js';
import {
  escapeHtml,
  compileTemplateHtml,
  computeChecksum,
  getMergeFieldsForModule,
} from '../services/documentEngine.js';

// Extracts large Base64 data URIs from template HTML and replaces them with clean server asset URLs (/api/v1/templates/images/:id)
async function sanitizeTemplateHtmlImages(html, companyId, db) {
  if (!html || typeof html !== 'string' || !html.includes('data:image/')) {
    return html;
  }
  const dataUriRegex = /data:(image\/[a-zA-Z0-9.+_-]+);base64,([A-Za-z0-9+/=\s]+)/g;
  let sanitized = html;
  const matches = [...html.matchAll(dataUriRegex)];
  for (const match of matches) {
    const fullDataUri = match[0];
    const mimeType = match[1];
    const rawBase64 = match[2].replace(/\s+/g, '');
    if (rawBase64.length < 500) continue; // Skip tiny SVG/1px spacers

    const byteSize = Math.round((rawBase64.length * 3) / 4);
    const id = `img_${crypto.randomBytes(8).toString('hex')}`;
    const filename = `${id}.${mimeType.split('/')[1] || 'png'}`;

    try {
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
        } catch {}
      }
      if (!companyId) {
        try {
          const fallbackComp = await db.query(`SELECT id FROM companies ORDER BY created_at ASC LIMIT 1;`);
          if (fallbackComp.rows.length > 0) {
            companyId = fallbackComp.rows[0].id;
          }
        } catch {}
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

      await db.query(
        `INSERT INTO template_image_assets (id, company_id, original_filename, mime_type, byte_size, image_data)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [id, companyId, finalFileName, resolvedMime, byteSize, rawData.trim()]
      );

      const relativeUrl = `/api/v1/templates/images/${id}`;

      return res.status(201).json({
        data: {
          id,
          url: relativeUrl,
          original_filename: finalFileName,
          mime_type: resolvedMime,
          byte_size: byteSize,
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
               t.content_html, t.content_css, t.header_html, t.footer_html, t.sample_data,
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

      const result = await db.query(query, params);

      // Total count
      const countRes = await db.query(
        `SELECT COUNT(*) FROM document_templates WHERE company_id = $1 AND deleted_at IS NULL`,
        [companyId]
      );

      return res.status(200).json({
        data: result.rows,
        pagination: {
          total: parseInt(countRes.rows[0].count, 10),
          limit: parseInt(limit, 10) || 50,
          offset: parseInt(offset, 10) || 0,
        },
      });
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

  // 3. GET /api/v1/templates/:id - Get template details with version history
  router.get('/:id', requirePermission('templates:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const result = await db.query(
        `SELECT t.*, u.display_name as creator_name,
                COALESCE(u_upd.display_name, u.display_name, 'Admin') as last_modified_by
         FROM document_templates t
         LEFT JOIN users u ON u.id = t.created_by
         LEFT JOIN users u_upd ON u_upd.id = t.updated_by
         WHERE t.id = $1 AND t.company_id = $2 AND t.deleted_at IS NULL`,
        [id, companyId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Document template not found.' },
        });
      }

      const template = result.rows[0];

      // Fetch versions
      const versionsRes = await db.query(
        `SELECT v.id, v.version_number, v.change_summary, v.created_at, u.display_name as author_name
         FROM document_template_versions v
         LEFT JOIN users u ON u.id = v.created_by
         WHERE v.template_id = $1 AND v.company_id = $2
         ORDER BY v.version_number DESC`,
        [id, companyId]
      );

      return res.status(200).json({
        data: {
          ...template,
          versions: versionsRes.rows,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 4. POST /api/v1/templates - Create new template
  router.post('/', requirePermission('templates:manage'), async (req, res, next) => {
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

      // Insert template
      const insRes = await db.query(
        `INSERT INTO document_templates (
           company_id, name, description, module_api_name, document_purpose, output_format,
           page_size, orientation, locale, is_default, version,
           content_html, content_css, header_html, footer_html, sample_data,
           created_by, updated_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12, $13, $14, $15, $16, $16)
         RETURNING *`,
        [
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
          resolvedContentHtml,
          contentCss,
          headerHtml,
          footerHtml,
          JSON.stringify(sampleData),
          userId,
        ]
      );

      const template = insRes.rows[0];

      // Record Version 1 snapshot
      await db.query(
        `INSERT INTO document_template_versions (
           company_id, template_id, version_number, content_html, content_css,
           header_html, footer_html, change_summary, created_by
         ) VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8)`,
        [companyId, template.id, resolvedContentHtml, contentCss, headerHtml, footerHtml, changeSummary, userId]
      );

      return res.status(201).json({ data: template });
    } catch (err) {
      next(err);
    }
  });

  // 5. PATCH /api/v1/templates/:id - Update template with automated versioning
  router.patch('/:id', requirePermission('templates:manage'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;
      const { id } = req.params;

      const curRes = await db.query(
        `SELECT * FROM document_templates WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [id, companyId]
      );
      if (curRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
        });
      }
      const cur = curRes.rows[0];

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
          [companyId, name.trim(), id]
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
             sample_data = COALESCE($15, sample_data),
             version = $16,
             updated_by = $17,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $18 AND company_id = $19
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
          resolvedContentHtml !== undefined ? resolvedContentHtml : null,
          contentCss !== undefined ? contentCss : null,
          headerHtml !== undefined ? headerHtml : null,
          footerHtml !== undefined ? footerHtml : null,
          sampleData ? JSON.stringify(sampleData) : null,
          nextVersion,
          userId,
          id,
          companyId,
        ]
      );

      const updated = updatedRes.rows[0];

      // If content changed, record immutable version snapshot
      if (contentChanged) {
        await db.query(
          `INSERT INTO document_template_versions (
             company_id, template_id, version_number, content_html, content_css,
             header_html, footer_html, change_summary, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            companyId,
            id,
            nextVersion,
            updated.content_html,
            updated.content_css,
            updated.header_html,
            updated.footer_html,
            changeSummary,
            userId,
          ]
        );
      }

      return res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  });

  // 6. POST /api/v1/templates/:id/duplicate - Duplicate template
  router.post('/:id/duplicate', requirePermission('templates:manage'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;
      const { id } = req.params;

      const sourceRes = await db.query(
        `SELECT * FROM document_templates WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [id, companyId]
      );
      if (sourceRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
        });
      }
      const src = sourceRes.rows[0];

      const copyName = `${src.name} (Copy ${Date.now().toString().slice(-4)})`;

      const insRes = await db.query(
        `INSERT INTO document_templates (
           company_id, name, description, module_api_name, document_purpose, output_format,
           page_size, orientation, locale, is_default, version,
           content_html, content_css, header_html, footer_html, sample_data,
           created_by, updated_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, 1, $10, $11, $12, $13, $14, $15, $15)
         RETURNING *`,
        [
          companyId,
          copyName,
          src.description || '',
          src.module_api_name,
          src.document_purpose,
          src.output_format,
          src.page_size,
          src.orientation,
          src.locale,
          src.content_html,
          src.content_css,
          src.header_html,
          src.footer_html,
          JSON.stringify(src.sample_data || {}),
          userId,
        ]
      );

      const copy = insRes.rows[0];

      await db.query(
        `INSERT INTO document_template_versions (
           company_id, template_id, version_number, content_html, content_css,
           header_html, footer_html, change_summary, created_by
         ) VALUES ($1, $2, 1, $3, $4, $5, $6, 'Duplicated from template ' || $7, $8)`,
        [companyId, copy.id, copy.content_html, copy.content_css, copy.header_html, copy.footer_html, src.name, userId]
      );

      return res.status(201).json({ data: copy });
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

      if (entityId) {
        try {
          const invRes = await db.query(
            `SELECT i.*, COALESCE(c.display_name, i.customer_name) as customer_display_name,
                    c.gstin as customer_gstin, c.billing_address, c.shipping_address, c.phone as customer_phone
             FROM invoices i
             LEFT JOIN customers c ON c.id = i.customer_id
             WHERE i.id = $1 AND i.company_id = $2`,
            [entityId, companyId]
          );
          if (invRes.rows.length > 0) {
            const inv = invRes.rows[0];
            let items = [];
            if (Array.isArray(inv.items) && inv.items.length > 0) {
              items = inv.items;
            } else {
              const itemsRes = await db.query(
                `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id`,
                [entityId]
              ).catch(() => ({ rows: [] }));
              items = itemsRes.rows || [];
            }
            payloadData = {
              ...payloadData,
              document: {
                document_number: inv.invoice_number,
                issue_date: inv.issue_date,
                due_date: inv.due_date,
                place_of_supply: inv.place_of_supply || '33 - Tamil Nadu',
                subtotal: inv.subtotal,
                tax_total: inv.tax_total,
                grand_total: inv.grand_total,
              },
              customer: {
                name: inv.customer_display_name,
                gstin: inv.customer_gstin || '33AABCA9999Z1Z5',
                billing_address: inv.billing_address || 'Madurai, Tamil Nadu',
                shipping_address: inv.shipping_address || inv.billing_address || 'Madurai, Tamil Nadu',
                phone: inv.customer_phone || '',
              },
              items: items.map((it) => ({
                description: it.description || it.product_name || 'Goods/Service',
                hsn_code: it.hsn_code || '19041090',
                quantity: it.quantity || 1,
                unit_price: it.unit_price || it.price || 0,
                gst_rate: it.gst_rate || 18,
                taxable_amount: it.taxable_amount || it.total || 0,
                total: it.total || 0,
              })),
            };
          }
        } catch (fetchErr) {
          console.warn('[TemplatePreview] Could not load entity details:', fetchErr.message);
        }
      }

      const tmplRes = await db.query(
        `SELECT * FROM document_templates WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [id, companyId]
      );
      if (tmplRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
        });
      }
      const template = tmplRes.rows[0];

      // Fetch company profile for tokens
      const compRes = await db.query(
        `SELECT c.legal_name, c.display_name, c.country_code, c.timezone, c.base_currency,
                cp.address_line1, cp.address_line2, cp.city, cp.state_region as state_name,
                cp.postal_code, cp.contact_phone, cp.contact_email, cp.website,
                gp.gstin
         FROM companies c
         LEFT JOIN company_profiles cp ON cp.company_id = c.id
         LEFT JOIN company_gst_profiles gp ON gp.company_id = c.id
         WHERE c.id = $1`,
        [companyId]
      );
      const companyProfile = compRes.rows[0] || {};

      // Merge context
      const context = {
        company: {
          legal_name: companyProfile.legal_name || 'AK Millet Snacks Private Limited',
          display_name: companyProfile.display_name || 'AK Millet Snacks',
          gstin: companyProfile.gstin || '33AABCA1234F1Z8',
          address_line1: companyProfile.address_line1 || 'Plot 42, SIDCO Industrial Estate',
          address_line2: companyProfile.address_line2 || 'Kappalur',
          city: companyProfile.city || 'Madurai',
          state_name: companyProfile.state_name || 'Tamil Nadu',
          postal_code: companyProfile.postal_code || '625008',
          contact_phone: companyProfile.contact_phone || '+91 98421 54321',
          contact_email: companyProfile.contact_email || 'billing@akmillets.com',
          website: companyProfile.website || 'https://akmillets.com',
        },
        current_user: {
          display_name: req.user.displayName || 'Authorized User',
          email: req.user.email || 'user@company.local',
        },
        signature: {
          image_url:
            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="220" height="70"><path d="M 15 45 C 35 15, 60 55, 85 25 C 110 5, 130 50, 160 30 C 180 15, 205 35, 210 20" stroke="%231e3a8a" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="20" y="65" font-family="sans-serif" font-size="11" fill="%234b5563">Sundar Pichappa (Authorized)</text></svg>',
          signer_name: 'Sundar Pichappa',
          designation: 'Managing Director',
          signed_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
        },
        // Fallback to sample data or override with supplied payloadData
        ...(template.sample_data || {}),
        ...(payloadData || {}),
      };

      const renderedHtml = compileTemplateHtml(template.content_html, template.content_css, context);
      const checksum = computeChecksum(renderedHtml);

      return res.status(200).json({
        data: {
          templateId: template.id,
          version: template.version,
          outputFormat: template.output_format,
          pageSize: template.page_size,
          checksumSha256: checksum,
          html: renderedHtml,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 8. DELETE /api/v1/templates/:id - Soft delete
  router.delete('/:id', requirePermission('templates:manage'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `UPDATE document_templates
         SET deleted_at = CURRENT_TIMESTAMP, is_active = false
         WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL
         RETURNING id, name`,
        [id, companyId]
      );

      if (delRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'TEMPLATE_NOT_FOUND', message: 'Template not found or already deleted.' },
        });
      }

      return res.status(200).json({
        data: {
          id,
          message: `Template "${delRes.rows[0].name}" safely archived. Historical documents remain intact.`,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
