import express from 'express';
import crypto from 'crypto';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { resolveAppBaseUrl, dispatchTrackedEmail, escapeHtml } from '../services/emailService.js';
import { hydrateTemplateRecord, saveTemplateContentToR2 } from '../services/templateContentStorage.js';

export function createCustomizationTransfersRouter(db, authenticate) {
  const router = express.Router();

  // Helper: check if an organization has any custom configurations
  async function checkOrgCustomizations(companyId) {
    const res = await db.query(
      `SELECT 
        (SELECT count(*)::int FROM custom_modules WHERE company_id = $1) as modules_count,
        (SELECT count(*)::int FROM custom_fields WHERE company_id = $1) as fields_count,
        (SELECT count(*)::int FROM workflow_definitions WHERE company_id = $1) as workflows_count,
        (SELECT count(*)::int FROM document_templates WHERE company_id = $1 AND created_by IS NOT NULL) as custom_templates_count,
        (SELECT count(*)::int FROM page_layouts WHERE company_id = $1 AND is_default = false) as custom_layouts_count;`,
      [companyId]
    );

    const counts = res.rows[0] || {};
    const modulesCount = parseInt(counts.modules_count || 0, 10);
    const fieldsCount = parseInt(counts.fields_count || 0, 10);
    const workflowsCount = parseInt(counts.workflows_count || 0, 10);
    const customTemplatesCount = parseInt(counts.custom_templates_count || 0, 10);
    const customLayoutsCount = parseInt(counts.custom_layouts_count || 0, 10);

    const hasCustomizations = (
      modulesCount > 0 ||
      fieldsCount > 0 ||
      workflowsCount > 0 ||
      customTemplatesCount > 0 ||
      customLayoutsCount > 0
    );

    return {
      hasCustomizations,
      details: {
        modulesCount,
        fieldsCount,
        workflowsCount,
        customTemplatesCount,
        customLayoutsCount
      }
    };
  }

  // Helper: build customization manifest snapshot for source company
  async function buildCustomizationManifest(companyId) {
    const [modsRes, fieldsRes, tmplRes, layoutsRes, wfRes, themeRes, settingsRes] = await Promise.all([
      db.query(`SELECT id, api_name, label_singular, label_plural, icon, description FROM custom_modules WHERE company_id = $1 ORDER BY label_singular;`, [companyId]),
      db.query(`SELECT count(*)::int as count FROM custom_fields WHERE company_id = $1;`, [companyId]),
      db.query(`SELECT id, name, module_api_name, document_purpose, is_default FROM document_templates WHERE company_id = $1 ORDER BY name;`, [companyId]),
      db.query(`SELECT count(*)::int as count FROM page_layouts WHERE company_id = $1;`, [companyId]),
      db.query(`SELECT id, name, trigger_type, trigger_module, is_active FROM workflow_definitions WHERE company_id = $1 ORDER BY name;`, [companyId]),
      db.query(`SELECT theme_preset, display_mode, custom_primary, radius_preset, font_preset FROM company_theme_settings WHERE company_id = $1;`, [companyId]),
      db.query(`SELECT count(*)::int as count FROM company_settings WHERE company_id = $1;`, [companyId]),
    ]);

    return {
      modules: modsRes.rows,
      modulesCount: modsRes.rows.length,
      fieldsCount: parseInt(fieldsRes.rows[0]?.count || 0, 10),
      templates: tmplRes.rows,
      templatesCount: tmplRes.rows.length,
      layoutsCount: parseInt(layoutsRes.rows[0]?.count || 0, 10),
      workflows: wfRes.rows,
      workflowsCount: wfRes.rows.length,
      theme: themeRes.rows[0] || null,
      settingsCount: parseInt(settingsRes.rows[0]?.count || 0, 10),
      generatedAt: new Date().toISOString()
    };
  }

  // Helper: Rewrite cloned template image asset URLs (/api/v1/templates/images/:id)
  function rewriteTemplateAssetUrls(value, assetIdMap) {
    if (!value || typeof value !== 'string' || !assetIdMap || assetIdMap.size === 0) {
      return value;
    }
    let updated = value;
    for (const [oldId, newId] of assetIdMap.entries()) {
      updated = updated.split(`/api/v1/templates/images/${oldId}`).join(`/api/v1/templates/images/${newId}`);
    }
    return updated;
  }

  // Helper: Deep-clone all customizations from source to target
  async function cloneCustomizations(sourceCompanyId, targetCompanyId, userId) {
    // 1. Custom Modules & Custom Fields
    const sourceModules = await db.query(
      `SELECT * FROM custom_modules WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    const moduleIdMap = new Map(); // sourceModuleId -> newModuleId

    for (const mod of sourceModules.rows) {
      const newModId = crypto.randomUUID();
      moduleIdMap.set(mod.id, newModId);

      await db.query(
        `INSERT INTO custom_modules (
          id, company_id, api_name, label_singular, label_plural, description, icon,
          status, version, has_owner, has_auto_number, auto_number_prefix, auto_number_width,
          auto_number_next, has_timeline, has_attachments, created_by, updated_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13,
          $14, $15, $16, $17, $18
        );`,
        [
          newModId, targetCompanyId, mod.api_name, mod.label_singular, mod.label_plural, mod.description, mod.icon,
          mod.status || 'ACTIVE', mod.version || 1, !!mod.has_owner, !!mod.has_auto_number, mod.auto_number_prefix || '',
          mod.auto_number_width || 4, mod.auto_number_next || 1, !!mod.has_timeline, !!mod.has_attachments, userId, userId
        ]
      );
    }

    // Custom Fields
    const sourceFields = await db.query(
      `SELECT * FROM custom_fields WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    const fieldIdMap = new Map(); // sourceFieldId -> newFieldId

    for (const field of sourceFields.rows) {
      const newFieldId = crypto.randomUUID();
      fieldIdMap.set(field.id, newFieldId);
      const targetModId = field.module_id ? (moduleIdMap.get(field.module_id) || null) : null;

      await db.query(
        `INSERT INTO custom_fields (
          id, company_id, module_id, api_name, label, field_type, is_required, is_unique,
          default_value, help_text, display_order, min_value, max_value, min_length, max_length,
          regex_pattern, lookup_target_module, status, version
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19
        );`,
        [
          newFieldId, targetCompanyId, targetModId, field.api_name, field.label, field.field_type, !!field.is_required, !!field.is_unique,
          field.default_value, field.help_text, field.display_order || 0, field.min_value, field.max_value, field.min_length, field.max_length,
          field.regex_pattern, field.lookup_target_module, field.status || 'ACTIVE', field.version || 1
        ]
      );
    }

    // Custom Field Options
    const sourceFieldOptions = await db.query(
      `SELECT * FROM custom_field_options WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const opt of sourceFieldOptions.rows) {
      const targetFieldId = fieldIdMap.get(opt.field_id);
      if (targetFieldId) {
        await db.query(
          `INSERT INTO custom_field_options (
            id, company_id, field_id, label, value, display_order, is_default, is_active
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7
          );`,
          [targetCompanyId, targetFieldId, opt.label, opt.value, opt.display_order || 0, !!opt.is_default, opt.is_active !== false]
        );
      }
    }

    // 2. Page Layouts
    const sourceLayouts = await db.query(
      `SELECT * FROM page_layouts WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const layout of sourceLayouts.rows) {
      await db.query(
        `INSERT INTO page_layouts (
          id, company_id, entity_type, layout_type, name, fields, sections, settings, is_default
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8
        ) ON CONFLICT (company_id, entity_type, layout_type) DO UPDATE SET
          name = EXCLUDED.name,
          fields = EXCLUDED.fields,
          sections = EXCLUDED.sections,
          settings = EXCLUDED.settings,
          is_default = EXCLUDED.is_default,
          updated_at = now();`,
        [
          targetCompanyId, layout.entity_type, layout.layout_type, layout.name,
          JSON.stringify(layout.fields || []), JSON.stringify(layout.sections || []),
          JSON.stringify(layout.settings || {}), !!layout.is_default
        ]
      );
    }

    // 3. Template Image Assets (clone before templates so HTML/CSS image URLs are rewritten to new IDs)
    const sourceAssets = await db.query(
      `SELECT * FROM template_image_assets WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    const assetIdMap = new Map(); // sourceAssetId -> newAssetId

    for (const asset of sourceAssets.rows) {
      const newAssetId = `img_${crypto.randomBytes(8).toString('hex')}`;
      const ext = (asset.mime_type || 'image/png').split('/')[1] || 'png';
      assetIdMap.set(asset.id, newAssetId);

      await db.query(
        `INSERT INTO template_image_assets (
          id, company_id, original_filename, mime_type, byte_size, image_data
        ) VALUES (
          $1, $2, $3, $4, $5, $6
        );`,
        [
          newAssetId,
          targetCompanyId,
          asset.original_filename || `${newAssetId}.${ext}`,
          asset.mime_type || 'image/png',
          Number.isFinite(Number(asset.byte_size)) ? Number(asset.byte_size) : 0,
          asset.image_data
        ]
      );
    }

    // 4. Document Templates & Versions
    const sourceTemplates = await db.query(
      `SELECT * FROM document_templates WHERE company_id = $1 AND deleted_at IS NULL;`,
      [sourceCompanyId]
    );

    for (const rawTmpl of sourceTemplates.rows) {
      const tmpl = await hydrateTemplateRecord(rawTmpl, db);
      const newTmplId = crypto.randomUUID();
      const rewrittenContentHtml = rewriteTemplateAssetUrls(tmpl.content_html, assetIdMap);
      const rewrittenContentCss = rewriteTemplateAssetUrls(tmpl.content_css, assetIdMap);
      const rewrittenHeaderHtml = rewriteTemplateAssetUrls(tmpl.header_html, assetIdMap);
      const rewrittenFooterHtml = rewriteTemplateAssetUrls(tmpl.footer_html, assetIdMap);

      const savedBundle = await saveTemplateContentToR2({
        companyId: targetCompanyId,
        templateId: newTmplId,
        versionNumber: tmpl.version || 1,
        contentHtml: rewrittenContentHtml,
        contentCss: rewrittenContentCss,
        headerHtml: rewrittenHeaderHtml,
        footerHtml: rewrittenFooterHtml,
      });

      await db.query(
        `INSERT INTO document_templates (
          id, company_id, name, module_api_name, document_purpose, output_format,
          page_size, orientation, locale, is_active, is_default, version,
          content_html, content_css, header_html, footer_html, content_r2_url, sample_data,
          created_by, updated_by, description
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17, $18,
          $19, $20, $21
        );`,
        [
          newTmplId, targetCompanyId, tmpl.name, tmpl.module_api_name, tmpl.document_purpose, tmpl.output_format || 'PDF',
          tmpl.page_size || 'A4', tmpl.orientation || 'PORTRAIT', tmpl.locale || 'en_IN', tmpl.is_active !== false,
          !!tmpl.is_default, tmpl.version || 1,
          savedBundle.dbContentHtml,
          savedBundle.dbContentCss,
          savedBundle.dbHeaderHtml,
          savedBundle.dbFooterHtml,
          savedBundle.contentR2Url,
          tmpl.sample_data ? JSON.stringify(tmpl.sample_data) : null, userId, userId, tmpl.description
        ]
      );

      // Copy template versions
      const versions = await db.query(
        `SELECT * FROM document_template_versions WHERE company_id = $1 AND template_id = $2 ORDER BY version_number ASC;`,
        [sourceCompanyId, tmpl.id]
      );

      for (const rawVer of versions.rows) {
        const ver = await hydrateTemplateRecord(rawVer, db);
        const savedVerBundle = await saveTemplateContentToR2({
          companyId: targetCompanyId,
          templateId: newTmplId,
          versionNumber: ver.version_number,
          contentHtml: rewriteTemplateAssetUrls(ver.content_html, assetIdMap),
          contentCss: rewriteTemplateAssetUrls(ver.content_css, assetIdMap),
          headerHtml: rewriteTemplateAssetUrls(ver.header_html, assetIdMap),
          footerHtml: rewriteTemplateAssetUrls(ver.footer_html, assetIdMap),
        });
        await db.query(
          `INSERT INTO document_template_versions (
            id, company_id, template_id, version_number, content_html, content_css,
            header_html, footer_html, content_r2_url, allowed_tokens, change_summary, created_by
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10, $11
          );`,
          [
            targetCompanyId, newTmplId, ver.version_number,
            savedVerBundle.dbContentHtml,
            savedVerBundle.dbContentCss,
            savedVerBundle.dbHeaderHtml,
            savedVerBundle.dbFooterHtml,
            savedVerBundle.contentR2Url,
            ver.allowed_tokens ? JSON.stringify(ver.allowed_tokens) : null,
            ver.change_summary, userId
          ]
        );
      }
    }

    // 5. Workflow Definitions
    const sourceWorkflows = await db.query(
      `SELECT * FROM workflow_definitions WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const wf of sourceWorkflows.rows) {
      await db.query(
        `INSERT INTO workflow_definitions (
          id, company_id, name, description, trigger_type, trigger_module, schedule_cron,
          conditions, actions, is_active, version, created_by_user_id
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11
        );`,
        [
          targetCompanyId, wf.name, wf.description, wf.trigger_type, wf.trigger_module, wf.schedule_cron,
          wf.conditions ? JSON.stringify(wf.conditions) : '[]', wf.actions ? JSON.stringify(wf.actions) : '[]',
          !!wf.is_active, wf.version || 1, userId
        ]
      );
    }

    // 6. Company Theme Settings
    const sourceTheme = await db.query(
      `SELECT * FROM company_theme_settings WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    if (sourceTheme.rows.length > 0) {
      const th = sourceTheme.rows[0];
      await db.query(
        `INSERT INTO company_theme_settings (
          company_id, theme_preset, display_mode, custom_primary, radius_preset, font_preset,
          save_button_theme, save_button_custom_color, cancel_button_theme, cancel_button_custom_color, extra_settings
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
        ) ON CONFLICT (company_id) DO UPDATE SET
          theme_preset = EXCLUDED.theme_preset,
          display_mode = EXCLUDED.display_mode,
          custom_primary = EXCLUDED.custom_primary,
          radius_preset = EXCLUDED.radius_preset,
          font_preset = EXCLUDED.font_preset,
          save_button_theme = EXCLUDED.save_button_theme,
          save_button_custom_color = EXCLUDED.save_button_custom_color,
          cancel_button_theme = EXCLUDED.cancel_button_theme,
          cancel_button_custom_color = EXCLUDED.cancel_button_custom_color,
          extra_settings = EXCLUDED.extra_settings,
          updated_at = now();`,
        [
          targetCompanyId, th.theme_preset, th.display_mode, th.custom_primary, th.radius_preset, th.font_preset,
          th.save_button_theme, th.save_button_custom_color, th.cancel_button_theme, th.cancel_button_custom_color,
          JSON.stringify(th.extra_settings || {})
        ]
      );
    }

    // 7. Company Settings (preferences, numbering rules, features)
    const sourceSettings = await db.query(
      `SELECT * FROM company_settings WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const setting of sourceSettings.rows) {
      await db.query(
        `INSERT INTO company_settings (
          id, company_id, setting_key, setting_value, value_type
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4
        ) ON CONFLICT (company_id, setting_key) DO UPDATE SET
          setting_value = EXCLUDED.setting_value,
          value_type = EXCLUDED.value_type,
          updated_at = now();`,
        [
          targetCompanyId, setting.setting_key,
          JSON.stringify(setting.setting_value ?? {}), setting.value_type
        ]
      );
    }

    // 8. Communication Templates
    const sourceCommTemplates = await db.query(
      `SELECT * FROM communication_templates WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const ct of sourceCommTemplates.rows) {
      await db.query(
        `INSERT INTO communication_templates (
          id, company_id, template_key, channel, name, subject, body_content, variables, is_system
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8
        ) ON CONFLICT DO NOTHING;`,
        [
          targetCompanyId, ct.template_key, ct.channel, ct.name, ct.subject, ct.body_content,
          ct.variables ? JSON.stringify(ct.variables) : '[]', !!ct.is_system
        ]
      );
    }

    // 9. Saved Views
    const sourceViews = await db.query(
      `SELECT * FROM saved_views WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const v of sourceViews.rows) {
      await db.query(
        `INSERT INTO saved_views (
          id, company_id, entity_type, name, description, criteria, visible_columns,
          sort_field, sort_direction, visibility, allowed_roles, is_default, created_by
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
        );`,
        [
          targetCompanyId, v.entity_type, v.name, v.description,
          v.criteria ? JSON.stringify(v.criteria) : null, v.visible_columns ? JSON.stringify(v.visible_columns) : null,
          v.sort_field, v.sort_direction, v.visibility, v.allowed_roles ? JSON.stringify(v.allowed_roles) : null,
          !!v.is_default, userId
        ]
      );
    }

    // 10. Document Sequences (clone prefix & padding style, start next_number from 1)
    const sourceSequences = await db.query(
      `SELECT * FROM document_sequences WHERE company_id = $1;`,
      [sourceCompanyId]
    );

    for (const seq of sourceSequences.rows) {
      await db.query(
        `INSERT INTO document_sequences (
          id, company_id, document_type, prefix, next_number, padding_width, period_key, active, updated_at
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, 1, $4, $5, $6, now()
        ) ON CONFLICT (company_id, document_type, period_key) DO UPDATE SET
          prefix = EXCLUDED.prefix,
          padding_width = EXCLUDED.padding_width,
          active = EXCLUDED.active,
          updated_at = now();`,
        [
          targetCompanyId,
          seq.document_type,
          seq.prefix ?? 'INV-',
          seq.padding_width || 4,
          seq.period_key || 'ALL_TIME',
          seq.active !== false
        ]
      );
    }
  }

  // -------------------------------------------------------------
  // PUBLIC / INSPECT ENDPOINT: GET /inspect/:token
  // -------------------------------------------------------------
  router.get('/inspect/:token', async (req, res) => {
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({ error: { code: 'INVALID_TOKEN', message: 'Transfer token is required.' } });
    }

    try {
      const result = await db.query(
        `SELECT t.*, c.display_name as source_display_name, c.legal_name as source_legal_name,
                u.display_name as sender_name, u.email_normalized as sender_email
         FROM customization_transfers t
         JOIN companies c ON t.source_company_id = c.id
         JOIN users u ON t.created_by_user_id = u.id
         WHERE t.transfer_token = $1;`,
        [token]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'TRANSFER_NOT_FOUND', message: 'Customization transfer invitation not found or link is invalid.' } });
      }

      const transfer = result.rows[0];

      // Check expiration
      const isExpired = new Date(transfer.expires_at) < new Date();
      if (isExpired && transfer.status === 'PENDING') {
        await db.query(`UPDATE customization_transfers SET status = 'EXPIRED' WHERE id = $1;`, [transfer.id]);
        transfer.status = 'EXPIRED';
      }

      // If user is authenticated, retrieve their candidate organizations with customization checks
      let userOrganizations = [];
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const rawToken = authHeader.slice(7).trim();
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const sessionRes = await db.query(
          `SELECT user_id FROM sessions WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now();`,
          [tokenHash]
        );
        if (sessionRes.rows.length > 0) {
          const authUserId = sessionRes.rows[0].user_id;
          const userOrgsRes = await db.query(
            `SELECT c.id, c.display_name, c.legal_name, c.base_currency, r.role_name
             FROM company_memberships cm
             JOIN companies c ON cm.company_id = c.id
             LEFT JOIN user_role_assignments ura ON ura.company_id = c.id AND ura.user_id = cm.user_id
             LEFT JOIN roles r ON ura.role_id = r.id
             WHERE cm.user_id = $1 AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE'
             ORDER BY c.display_name ASC;`,
            [authUserId]
          );

          for (const org of userOrgsRes.rows) {
            const check = await checkOrgCustomizations(org.id);
            userOrganizations.push({
              id: org.id,
              displayName: org.display_name,
              legalName: org.legal_name,
              baseCurrency: org.base_currency,
              role: org.role_name,
              hasCustomizations: check.hasCustomizations,
              customizationDetails: check.details
            });
          }
        }
      }

      return res.status(200).json({
        data: {
          id: transfer.id,
          sourceCompany: {
            id: transfer.source_company_id,
            displayName: transfer.source_display_name,
            legalName: transfer.source_legal_name,
          },
          sender: {
            name: transfer.sender_name,
            email: transfer.sender_email
          },
          recipientEmail: transfer.recipient_email,
          targetCompanyName: transfer.target_company_name,
          status: transfer.status,
          manifest: transfer.customization_manifest,
          expiresAt: transfer.expires_at,
          acceptedAt: transfer.accepted_at,
          userOrganizations
        }
      });
    } catch (err) {
      console.error('[CustomizationTransfers] Inspect error:', err);
      return res.status(500).json({ error: { code: 'INSPECT_ERROR', message: 'Failed to inspect customization transfer.' } });
    }
  });

  // -------------------------------------------------------------
  // ACCEPT ENDPOINT: POST /accept
  // -------------------------------------------------------------
  router.post('/accept', authenticate, async (req, res) => {
    const { token, action, newOrg = {}, targetCompanyId } = req.body || {};

    if (!token) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Transfer token is required.' } });
    }

    try {
      // 1. Fetch transfer
      const transferRes = await db.query(
        `SELECT t.*, c.display_name as source_display_name 
         FROM customization_transfers t
         JOIN companies c ON t.source_company_id = c.id
         WHERE t.transfer_token = $1;`,
        [token]
      );

      if (transferRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customization transfer invitation not found.' } });
      }

      const transfer = transferRes.rows[0];

      if (transfer.status === 'ACCEPTED') {
        return res.status(400).json({ error: { code: 'ALREADY_ACCEPTED', message: 'This customization transfer has already been accepted.' } });
      }

      if (transfer.status === 'REVOKED') {
        return res.status(400).json({ error: { code: 'REVOKED', message: 'This customization transfer invitation has been revoked by the sender.' } });
      }

      if (new Date(transfer.expires_at) < new Date()) {
        await db.query(`UPDATE customization_transfers SET status = 'EXPIRED' WHERE id = $1;`, [transfer.id]);
        return res.status(400).json({ error: { code: 'EXPIRED', message: 'This customization transfer invitation has expired.' } });
      }

      await db.exec('BEGIN;');

      let finalTargetCompanyId = targetCompanyId;
      let finalTargetCompanyName = '';

      if (action === 'CREATE_NEW_ORG' || !targetCompanyId) {
        // Create brand new organization
        const orgName = (newOrg.displayName || transfer.target_company_name || `${transfer.source_display_name} (Copy)`).trim();
        const legalName = (newOrg.legalName || orgName).trim();
        const countryCode = (newOrg.countryCode || 'IN').toUpperCase();
        const baseCurrency = (newOrg.baseCurrency || 'INR').toUpperCase();

        const compResult = await db.query(
          `INSERT INTO companies (legal_name, display_name, country_code, timezone, base_currency, status)
           VALUES ($1, $2, $3, 'Asia/Kolkata', $4, 'ACTIVE')
           RETURNING *;`,
          [legalName, orgName, countryCode, baseCurrency]
        );
        const createdComp = compResult.rows[0];
        finalTargetCompanyId = createdComp.id;
        finalTargetCompanyName = createdComp.display_name;

        // Add user as Owner
        await db.query(
          `INSERT INTO company_memberships (company_id, user_id, status)
           VALUES ($1, $2, 'ACTIVE');`,
          [createdComp.id, req.user.id]
        );

        await db.query(
          `INSERT INTO user_role_assignments (company_id, user_id, role_id)
           VALUES ($1, $2, '00000000-0000-0000-0000-000000000001');`,
          [createdComp.id, req.user.id]
        );
      } else {
        // Applying to existing organization -> STRICT CUSTOMIZATION CHECK
        const compRes = await db.query(`SELECT id, display_name, legal_name FROM companies WHERE id = $1 AND status = 'ACTIVE';`, [targetCompanyId]);
        if (compRes.rows.length === 0) {
          await db.exec('ROLLBACK;');
          return res.status(404).json({ error: { code: 'TARGET_ORG_NOT_FOUND', message: 'Target organization not found.' } });
        }

        // Verify caller is member with permissions in target org
        const memberRes = await db.query(
          `SELECT id FROM company_memberships WHERE company_id = $1 AND user_id = $2 AND status = 'ACTIVE';`,
          [targetCompanyId, req.user.id]
        );
        if (memberRes.rows.length === 0) {
          await db.exec('ROLLBACK;');
          return res.status(403).json({ error: { code: 'PERMISSION_DENIED', message: 'You are not an active member of the selected organization.' } });
        }

        finalTargetCompanyId = compRes.rows[0].id;
        finalTargetCompanyName = compRes.rows[0].display_name;

        // Customization check on target org
        const check = await checkOrgCustomizations(finalTargetCompanyId);
        if (check.hasCustomizations) {
          await db.exec('ROLLBACK;');
          const d = check.details;
          const items = [];
          if (d.modulesCount > 0) items.push(`${d.modulesCount} custom module${d.modulesCount > 1 ? 's' : ''}`);
          if (d.fieldsCount > 0) items.push(`${d.fieldsCount} custom field${d.fieldsCount > 1 ? 's' : ''}`);
          if (d.workflowsCount > 0) items.push(`${d.workflowsCount} workflow${d.workflowsCount > 1 ? 's' : ''}`);
          if (d.customTemplatesCount > 0) items.push(`${d.customTemplatesCount} custom template${d.customTemplatesCount > 1 ? 's' : ''}`);
          if (d.customLayoutsCount > 0) items.push(`${d.customLayoutsCount} custom layout${d.customLayoutsCount > 1 ? 's' : ''}`);
          const summary = items.join(', ');

          return res.status(409).json({
            error: {
              code: 'ORGANIZATION_ALREADY_CUSTOMIZED',
              message: `Cannot copy customizations: Target organization '${finalTargetCompanyName}' already contains existing customizations (${summary}). Customizations can only be copied into a fresh, uncustomized organization to prevent overwriting or conflicting configurations.`
            }
          });
        }
      }

      // Perform deep copy of customizations
      await cloneCustomizations(transfer.source_company_id, finalTargetCompanyId, req.user.id);

      // Update transfer record
      await db.query(
        `UPDATE customization_transfers 
         SET status = 'ACCEPTED', target_company_id = $1, target_company_name = $2, accepted_at = now(), updated_at = now()
         WHERE id = $3;`,
        [finalTargetCompanyId, finalTargetCompanyName, transfer.id]
      );

      // Update user active session to target org
      if (req.sessionId) {
        await db.query(
          `UPDATE sessions SET active_company_id = $1 WHERE id = $2;`,
          [finalTargetCompanyId, req.sessionId]
        );
      }

      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId: finalTargetCompanyId,
        actorUserId: req.user.id,
        action: 'CUSTOMIZATION_TRANSFER_ACCEPTED',
        targetType: 'company',
        targetId: finalTargetCompanyId,
        details: {
          transferId: transfer.id,
          sourceCompanyId: transfer.source_company_id,
          targetCompanyName: finalTargetCompanyName
        },
        ipAddress: req.ip
      });

      return res.status(200).json({
        data: {
          success: true,
          targetCompany: {
            id: finalTargetCompanyId,
            displayName: finalTargetCompanyName
          },
          message: `Customizations from '${transfer.source_display_name}' were successfully copied to '${finalTargetCompanyName}'!`
        }
      });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[CustomizationTransfers] Accept error:', err);
      return res.status(500).json({ error: { code: 'ACCEPT_ERROR', message: 'Failed to accept customization transfer: ' + err.message } });
    }
  });

  // -------------------------------------------------------------
  // AUTHENTICATED ENDPOINTS FOR MANAGING TRANSFERS
  // -------------------------------------------------------------
  router.use(authenticate);

  // 1. GET / - List transfers strictly for active company (prevent cross-tenant override)
  router.get('/', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const result = await db.query(
        `SELECT t.*, u.display_name as creator_name, c.display_name as target_company_name_resolved
         FROM customization_transfers t
         LEFT JOIN users u ON t.created_by_user_id = u.id
         LEFT JOIN companies c ON t.target_company_id = c.id
         WHERE t.source_company_id = $1
         ORDER BY t.created_at DESC;`,
        [companyId]
      );

      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[CustomizationTransfers] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch customization transfers.' } });
    }
  });

  // Helper: Build and dispatch customization transfer invitation email
  async function sendTransferInvitationEmail({ req, sourceCompanyId, transfer, recipientEmail, inviteMessage = '', isResend = false }) {
    const baseUrl = resolveAppBaseUrl(req);
    const inviteUrl = `${baseUrl}/#/settings/copy_customizations?token=${transfer.transfer_token}`;
    const orgName = req.company.displayName || req.company.name || 'our company';

    const subject = isResend
      ? `Reminder: Invitation to create organization with customizations from ${orgName}`
      : `Invitation to create organization with customizations from ${orgName}`;

    const bodyText = isResend
      ? `Hello,\n\nThis is a reminder to set up your organization with pre-configured customizations from ${orgName}.\n\nNote: Invoices, customers, and other transactional records are NOT transferred.\n\nClick the link to accept:\n${inviteUrl}\n\nExpires in 7 days.`
      : `Hello,\n\nYou have been invited to set up a new organization configured with the custom modules, document templates, page layouts, workflows, and branding customizations from ${orgName}.\n\nNote: Invoices, customers, and other transactional records are NOT transferred.\n\nClick the link below to accept and create or configure your organization:\n${inviteUrl}\n\nThis invitation expires in 7 days.${inviteMessage ? '\n\nMessage from sender: ' + inviteMessage : ''}`;

    const bodyHtml = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;line-height:1.6;font-size:14px;">
        <h2 style="margin:0 0 12px 0;font-size:18px;color:#0f172a;">${escapeHtml(subject)}</h2>
        <p style="margin:0 0 12px 0;">Hello,</p>
        <p style="margin:0 0 12px 0;">${isResend ? 'This is a reminder that you' : 'You'} have been invited to set up an organization with pre-configured custom modules, document templates, page layouts, workflows, and branding from <strong>${escapeHtml(orgName)}</strong>.</p>
        <p style="margin:0 0 16px 0;padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#92400e;font-size:13px;"><strong>Note:</strong> Invoices, customers, and other transactional records are NOT transferred.</p>
        ${inviteMessage ? `<p style="margin:0 0 16px 0;padding:10px 14px;background:#f1f5f9;border-radius:8px;"><strong>Message from sender:</strong><br/>${escapeHtml(inviteMessage)}</p>` : ''}
        <p style="margin:20px 0;"><a href="${escapeHtml(inviteUrl)}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Accept Customization Transfer</a></p>
        <p style="margin:0 0 8px 0;font-size:12px;color:#475569;">Or copy this link into your browser:<br/><a href="${escapeHtml(inviteUrl)}" style="color:#4f46e5;word-break:break-all;">${escapeHtml(inviteUrl)}</a></p>
        <p style="margin:16px 0 0 0;font-size:12px;color:#64748b;">This invitation expires in 7 days.</p>
      </div>
    </body></html>`;

    const dispatchResult = await dispatchTrackedEmail(db, {
      companyId: sourceCompanyId,
      dispatchNumber: `DSP-TX-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      recipient: recipientEmail,
      recipientName: recipientEmail.split('@')[0],
      subject,
      bodyText,
      bodyHtml,
      templateKey: 'CUSTOMIZATION_TRANSFER',
      sourceType: 'CUSTOMIZATION_TRANSFER',
      sourceId: transfer.id,
      baseUrl,
      allowSimulatedInTest: false,
    });

    return { inviteUrl, ...dispatchResult };
  }

  // 2. POST / - Create and send customization transfer invitation
  router.post('/', requirePermission('company:manage'), async (req, res) => {
    const { recipientEmail, targetOrgName, message: inviteMessage } = req.body || {};
    const sourceCompanyId = req.company.id;

    if (!recipientEmail || !recipientEmail.trim() || !recipientEmail.includes('@')) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'A valid recipient email address is required.' } });
    }

    const emailClean = recipientEmail.trim().toLowerCase();

    try {
      // 1. Snapshot manifest
      const manifest = await buildCustomizationManifest(sourceCompanyId);

      // 2. Generate secure token
      const transferToken = crypto.randomBytes(32).toString('hex');

      // 3. Insert transfer record
      const insertRes = await db.query(
        `INSERT INTO customization_transfers (
          source_company_id, created_by_user_id, recipient_email, target_company_name,
          transfer_token, status, customization_manifest, expires_at
        ) VALUES (
          $1, $2, $3, $4,
          $5, 'PENDING', $6, now() + interval '7 days'
        ) RETURNING *;`,
        [
          sourceCompanyId, req.user.id, emailClean, targetOrgName ? targetOrgName.trim() : null,
          transferToken, JSON.stringify(manifest)
        ]
      );

      const transfer = insertRes.rows[0];

      // 4. Send email via configured transport & log tracked dispatch
      const { inviteUrl, emailSent, emailError, dispatch, status: dispatchStatus } = await sendTransferInvitationEmail({
        req,
        sourceCompanyId,
        transfer,
        recipientEmail: emailClean,
        inviteMessage,
        isResend: false,
      });

      await recordAudit(db, {
        companyId: sourceCompanyId,
        actorUserId: req.user.id,
        action: 'CUSTOMIZATION_TRANSFER_SENT',
        targetType: 'company',
        targetId: sourceCompanyId,
        details: {
          transferId: transfer.id,
          recipientEmail: emailClean,
          targetOrgName: targetOrgName || null,
          modulesCount: manifest.modulesCount,
          templatesCount: manifest.templatesCount,
          emailSent,
          dispatchStatus,
        },
        ipAddress: req.ip
      });

      return res.status(201).json({
        data: transfer,
        inviteUrl,
        manifest,
        emailSent,
        emailError,
        dispatch,
        message: emailSent
          ? `Customization transfer invitation emailed to ${emailClean}.`
          : `Invitation link created for ${emailClean}, but email delivery failed (${emailError || 'mail transport not configured'}).`
      });
    } catch (err) {
      console.error('[CustomizationTransfers] Create error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create customization transfer: ' + err.message } });
    }
  });

  // 3. POST /:id/resend - Resend invitation email
  router.post('/:id/resend', requirePermission('company:manage'), async (req, res) => {
    try {
      const sourceCompanyId = req.company.id;
      const transferRes = await db.query(
        `SELECT * FROM customization_transfers WHERE id = $1 AND source_company_id = $2;`,
        [req.params.id, sourceCompanyId]
      );

      if (transferRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Transfer invitation not found.' } });
      }

      const transfer = transferRes.rows[0];
      if (transfer.status !== 'PENDING') {
        return res.status(400).json({ error: { code: 'INVALID_STATUS', message: `Cannot resend transfer with status ${transfer.status}.` } });
      }

      // Refresh expiration and dispatch email
      await db.query(
        `UPDATE customization_transfers SET expires_at = now() + interval '7 days', updated_at = now() WHERE id = $1;`,
        [transfer.id]
      );

      const { inviteUrl, emailSent, emailError, dispatch } = await sendTransferInvitationEmail({
        req,
        sourceCompanyId,
        transfer,
        recipientEmail: transfer.recipient_email,
        isResend: true,
      });

      return res.status(200).json({
        data: transfer,
        inviteUrl,
        emailSent,
        emailError,
        dispatch,
        message: emailSent
          ? `Invitation reminder emailed to ${transfer.recipient_email}.`
          : `Invitation link refreshed for ${transfer.recipient_email}, but email delivery failed (${emailError || 'mail transport not configured'}).`
      });
    } catch (err) {
      console.error('[CustomizationTransfers] Resend error:', err);
      return res.status(500).json({ error: { code: 'RESEND_ERROR', message: 'Failed to resend invitation.' } });
    }
  });

  // 4. DELETE /:id - Revoke invitation
  router.delete('/:id', requirePermission('company:manage'), async (req, res) => {
    try {
      const sourceCompanyId = req.company.id;
      const transferRes = await db.query(
        `SELECT * FROM customization_transfers WHERE id = $1 AND source_company_id = $2;`,
        [req.params.id, sourceCompanyId]
      );

      if (transferRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Transfer invitation not found.' } });
      }

      await db.query(
        `UPDATE customization_transfers SET status = 'REVOKED', updated_at = now() WHERE id = $1;`,
        [req.params.id]
      );

      return res.status(200).json({ message: 'Customization transfer invitation revoked.' });
    } catch (err) {
      console.error('[CustomizationTransfers] Revoke error:', err);
      return res.status(500).json({ error: { code: 'REVOKE_ERROR', message: 'Failed to revoke invitation.' } });
    }
  });

  return router;
}
