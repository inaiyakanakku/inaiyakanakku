import express from 'express';
import { getScopedCache } from '../lib/cache.js';

export function createLayoutsRouter(db, authenticate) {
  const router = express.Router();
  const cache = getScopedCache(db);

  router.use(authenticate);

  // 1. GET /api/v1/layouts - Fetch layout by entity and layout type, or list all layouts
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { entityType, layoutType } = req.query;

      if (!entityType && !layoutType) {
        const rows = await cache.getOrSet(
          `layouts:${companyId}:all`,
          120,
          async () => {
            const result = await db.query(
              `SELECT * FROM page_layouts WHERE company_id = $1 ORDER BY entity_type, layout_type`,
              [companyId]
            );
            return result.rows;
          },
          { jitterRatio: 0.1 }
        );
        return res.status(200).json({ success: true, data: rows });
      }

      const upperEntity = String(entityType || 'INVOICES').toUpperCase();
      const upperLayout = String(layoutType || 'CREATE').toUpperCase();

      const data = await cache.getOrSet(
        `layouts:${companyId}:${upperEntity}:${upperLayout}`,
        120,
        async () => {
          const result = await db.query(
            `SELECT * FROM page_layouts
             WHERE company_id = $1 AND (UPPER(entity_type) = UPPER($2) OR LOWER(entity_type) = LOWER($2)) AND layout_type = $3
             ORDER BY updated_at DESC LIMIT 1`,
            [companyId, upperEntity, upperLayout]
          );

          if (result.rows.length > 0) {
            return { ...result.rows[0], is_saved: true };
          }

          const defaultLayout = getDefaultLayoutForEntity(upperEntity, upperLayout);
          return { ...defaultLayout, is_saved: false };
        },
        { jitterRatio: 0.1 }
      );

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      console.error('[LayoutsRoute] Fetch error:', err);
      return res.status(500).json({ success: false, error: { code: 'FETCH_ERROR', message: err.message } });
    }
  });

  // 2. POST /api/v1/layouts - Save or update layout
  router.post('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const rawEntity = req.body.entityType || req.query.entityType || 'INVOICES';
      const rawLayout = req.body.layoutType || req.query.layoutType || 'CREATE';
      const name = req.body.name || `${rawEntity} Layout`;
      const fields = req.body.fields || [];
      const sections = req.body.sections || [];
      const settings = req.body.settings || {};

      const upperEntity = String(rawEntity).toUpperCase();
      const upperLayout = String(rawLayout).toUpperCase();

      const upsertRes = await db.query(
        `INSERT INTO page_layouts (
          company_id, entity_type, layout_type, name, fields, sections, settings, is_default, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, now())
        ON CONFLICT (company_id, entity_type, layout_type) DO UPDATE
        SET name = EXCLUDED.name,
            fields = EXCLUDED.fields,
            sections = EXCLUDED.sections,
            settings = EXCLUDED.settings,
            updated_at = now()
        RETURNING *;`,
        [
          companyId,
          upperEntity,
          upperLayout,
          name,
          JSON.stringify(fields),
          JSON.stringify(sections),
          JSON.stringify(settings),
        ]
      );

      await cache.delByPrefix(`layouts:${companyId}:`);
      return res.status(200).json({ success: true, data: upsertRes.rows[0], message: 'Layout updated successfully.' });
    } catch (err) {
      console.error('[LayoutsRoute] Save error:', err);
      return res.status(500).json({ success: false, error: { code: 'SAVE_ERROR', message: err.message } });
    }
  });

  // 3. POST /api/v1/layouts/reset - Reset layout to factory defaults
  router.post('/reset', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { entityType = 'INVOICES', layoutType = 'CREATE' } = req.body;

      const upperEntity = String(entityType).toUpperCase();
      const upperLayout = String(layoutType).toUpperCase();

      const defaultLayout = getDefaultLayoutForEntity(upperEntity, upperLayout);

      const updateRes = await db.query(
        `INSERT INTO page_layouts (
          company_id, entity_type, layout_type, name, fields, sections, settings, is_default, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, now())
        ON CONFLICT (company_id, entity_type, layout_type) DO UPDATE
        SET name = EXCLUDED.name,
            fields = EXCLUDED.fields,
            sections = EXCLUDED.sections,
            settings = EXCLUDED.settings,
            updated_at = now()
        RETURNING *;`,
        [
          companyId,
          upperEntity,
          upperLayout,
          defaultLayout.name,
          JSON.stringify(defaultLayout.fields),
          JSON.stringify(defaultLayout.sections),
          JSON.stringify(defaultLayout.settings || {}),
        ]
      );

      await cache.delByPrefix(`layouts:${companyId}:`);
      return res.status(200).json({ success: true, data: updateRes.rows[0], message: 'Layout reset to defaults.' });
    } catch (err) {
      console.error('[LayoutsRoute] Reset error:', err);
      return res.status(500).json({ success: false, error: { code: 'RESET_ERROR', message: err.message } });
    }
  });

  // 4. GET /api/v1/layouts/theme - Get company theme settings
  router.get('/theme', async (req, res) => {
    try {
      const companyId = req.company.id;
      const data = await cache.getOrSet(
        `theme:${companyId}`,
        120,
        async () => {
          const result = await db.query(
            `SELECT * FROM company_theme_settings WHERE company_id = $1`,
            [companyId]
          );
          if (result.rows.length > 0) {
            const row = result.rows[0];
            const extra = typeof row.extra_settings === 'string'
              ? JSON.parse(row.extra_settings)
              : (row.extra_settings || {});
            const supportedProductFonts = new Set([
              'inter',
              'roboto',
              'verdana',
              'segoe-ui',
              'ibm-plex-sans',
              'source-sans-3',
              'open-sans',
              'noto-sans',
              'lato',
              'arial',
            ]);
            const resolvedFontPreset = supportedProductFonts.has(row.font_preset) ? row.font_preset : 'segoe-ui';
            return {
              ...row,
              themePreset: row.theme_preset,
              displayMode: row.display_mode,
              customPrimary: row.custom_primary,
              radiusPreset: row.radius_preset,
              font_preset: resolvedFontPreset,
              fontPreset: resolvedFontPreset,
              saveButtonTheme: row.save_button_theme,
              saveButtonCustomColor: row.save_button_custom_color,
              cancelButtonTheme: row.cancel_button_theme,
              cancelButtonCustomColor: row.cancel_button_custom_color,
              sidebarIconStyle: extra.sidebarIconStyle || 'semantic',
              sidebarHeaderStyle: extra.sidebarHeaderStyle || 'subtle',
              fontSizePreset: extra.fontSizePreset || 'snug',
              ...extra,
              extra_settings: extra,
            };
          }
          return {
            theme_preset: 'emerald',
            themePreset: 'emerald',
            display_mode: 'light',
            displayMode: 'light',
            custom_primary: '#059669',
            customPrimary: '#059669',
            radius_preset: 'lg',
            radiusPreset: 'lg',
            font_preset: 'segoe-ui',
            fontPreset: 'segoe-ui',
            save_button_theme: 'primary',
            saveButtonTheme: 'primary',
            save_button_custom_color: '#059669',
            saveButtonCustomColor: '#059669',
            cancel_button_theme: 'outline_neutral',
            cancelButtonTheme: 'outline_neutral',
            cancel_button_custom_color: '#e2e8f0',
            cancelButtonCustomColor: '#e2e8f0',
            freezeScreenPreset: 'obsidian',
            freezeScreenCustom: '#000000',
            freezeScreenOpacity: 0.45,
            freezeScreenBlur: 'medium',
            sidebarStyle: 'lyte-canvas',
            sidebarActiveStyle: 'left-curve-gradient',
            sidebarHoverStyle: 'left-curve-gradient',
            sidebarHoverColor: '#059669',
            sidebarIconStyle: 'semantic',
            sidebarWidthPreset: 'balanced',
            sidebarShowGroupLabels: true,
            sidebarHeaderStyle: 'subtle',
            fontSizePreset: 'snug',
            contentWidthMode: 'full',
            customContentWidth: 1440,
            extra_settings: {},
          };
        },
        { jitterRatio: 0.1 }
      );
      return res.status(200).json({ success: true, data });
    } catch (err) {
      console.error('[LayoutsRoute] Theme fetch error:', err);
      return res.status(500).json({ success: false, error: { code: 'THEME_FETCH_ERROR', message: err.message } });
    }
  });

  // 5. POST /api/v1/layouts/theme - Update company theme settings
  router.post('/theme', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        theme_preset = req.body.themePreset || 'emerald',
        display_mode = req.body.displayMode || req.body.theme || 'light',
        custom_primary = req.body.customPrimary || req.body.primaryColor || '#059669',
        radius_preset = req.body.radiusPreset || req.body.radius || 'lg',
        raw_font_preset = req.body.fontPreset || 'segoe-ui',
        save_button_theme = req.body.saveButtonTheme || 'primary',
        save_button_custom_color = req.body.saveButtonCustomColor || req.body.saveButtonCustom || req.body.saveButtonCustomBg || null,
        cancel_button_theme = req.body.cancelButtonTheme || 'outline_neutral',
        cancel_button_custom_color = req.body.cancelButtonCustomColor || req.body.cancelButtonCustom || req.body.cancelButtonCustomBorder || null,
      } = req.body;

      const supportedProductFonts = new Set([
        'inter',
        'roboto',
        'verdana',
        'segoe-ui',
        'ibm-plex-sans',
        'source-sans-3',
        'open-sans',
        'noto-sans',
        'lato',
        'arial',
      ]);
      const font_preset = supportedProductFonts.has(raw_font_preset) ? raw_font_preset : 'segoe-ui';

      const extraSettings = {
        fontSizePreset: req.body.fontSizePreset ?? req.body.extra_settings?.fontSizePreset ?? 'snug',
        freezeScreenPreset: req.body.freezeScreenPreset ?? req.body.extra_settings?.freezeScreenPreset ?? 'obsidian',
        freezeScreenCustom: req.body.freezeScreenCustom ?? req.body.extra_settings?.freezeScreenCustom ?? '#000000',
        freezeScreenOpacity: typeof req.body.freezeScreenOpacity === 'number'
          ? req.body.freezeScreenOpacity
          : (req.body.extra_settings?.freezeScreenOpacity ?? 0.45),
        freezeScreenBlur: req.body.freezeScreenBlur ?? req.body.extra_settings?.freezeScreenBlur ?? 'medium',
        sidebarStyle: req.body.sidebarStyle ?? req.body.extra_settings?.sidebarStyle ?? 'lyte-canvas',
        sidebarActiveStyle: req.body.sidebarActiveStyle ?? req.body.extra_settings?.sidebarActiveStyle ?? 'left-curve-gradient',
        sidebarHoverStyle: req.body.sidebarHoverStyle ?? req.body.extra_settings?.sidebarHoverStyle ?? 'left-curve-gradient',
        sidebarHoverColor: req.body.sidebarHoverColor ?? req.body.extra_settings?.sidebarHoverColor ?? '#059669',
        sidebarIconStyle: req.body.sidebarIconStyle ?? req.body.extra_settings?.sidebarIconStyle ?? 'semantic',
        sidebarWidthPreset: req.body.sidebarWidthPreset ?? req.body.extra_settings?.sidebarWidthPreset ?? 'balanced',
        sidebarShowGroupLabels: req.body.sidebarShowGroupLabels !== undefined
          ? req.body.sidebarShowGroupLabels
          : (req.body.extra_settings?.sidebarShowGroupLabels !== false),
        sidebarHeaderStyle: req.body.sidebarHeaderStyle ?? req.body.extra_settings?.sidebarHeaderStyle ?? 'subtle',
        contentWidthMode: req.body.contentWidthMode ?? req.body.extra_settings?.contentWidthMode ?? 'full',
        customContentWidth: typeof req.body.customContentWidth === 'number'
          ? req.body.customContentWidth
          : (req.body.extra_settings?.customContentWidth ?? 1440),
        ...(req.body.extra_settings || {}),
      };

      const updateRes = await db.query(
        `INSERT INTO company_theme_settings (
          company_id, theme_preset, display_mode, custom_primary, radius_preset, font_preset,
          save_button_theme, save_button_custom_color, cancel_button_theme, cancel_button_custom_color,
          extra_settings, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
        ON CONFLICT (company_id) DO UPDATE
        SET theme_preset = EXCLUDED.theme_preset,
            display_mode = EXCLUDED.display_mode,
            custom_primary = EXCLUDED.custom_primary,
            radius_preset = EXCLUDED.radius_preset,
            font_preset = EXCLUDED.font_preset,
            save_button_theme = EXCLUDED.save_button_theme,
            save_button_custom_color = EXCLUDED.save_button_custom_color,
            cancel_button_theme = EXCLUDED.cancel_button_theme,
            cancel_button_custom_color = EXCLUDED.cancel_button_custom_color,
            extra_settings = EXCLUDED.extra_settings,
            updated_at = now()
        RETURNING *;`,
        [
          companyId,
          theme_preset,
          display_mode,
          custom_primary,
          radius_preset,
          font_preset,
          save_button_theme,
          save_button_custom_color,
          cancel_button_theme,
          cancel_button_custom_color,
          JSON.stringify(extraSettings),
        ]
      );

      const row = updateRes.rows[0];
      const extra = typeof row.extra_settings === 'string'
        ? JSON.parse(row.extra_settings)
        : (row.extra_settings || {});

      const formatted = {
        ...row,
        themePreset: row.theme_preset,
        displayMode: row.display_mode,
        customPrimary: row.custom_primary,
        radiusPreset: row.radius_preset,
        fontPreset: row.font_preset,
        saveButtonTheme: row.save_button_theme,
        saveButtonCustomColor: row.save_button_custom_color,
        cancelButtonTheme: row.cancel_button_theme,
        cancelButtonCustomColor: row.cancel_button_custom_color,
        ...extra,
        extra_settings: extra,
      };

      await cache.del(`theme:${companyId}`);
      return res.status(200).json({ success: true, data: formatted, message: 'Theme settings updated.' });
    } catch (err) {
      console.error('[LayoutsRoute] Theme save error:', err);
      return res.status(500).json({ success: false, error: { code: 'THEME_SAVE_ERROR', message: err.message } });
    }
  });

  return router;
}

function getDefaultLayoutForEntity(entityType, layoutType) {
  const upperEntity = String(entityType || 'INVOICES').toUpperCase();
  const upperLayout = String(layoutType || 'CREATE').toUpperCase();

  if (upperLayout === 'CANVAS_VIEW') {
    return {
      entity_type: upperEntity,
      layout_type: 'CANVAS_VIEW',
      name: `${upperEntity} Canvas Views`,
      fields: [],
      sections: [],
      settings: {
        canvasViews: [],
        activeCanvasViewId: null,
      },
    };
  }

  // Handle DOCUMENT_SETTINGS for all modules
  if (upperLayout === 'DOCUMENT_SETTINGS') {
    const titles = {
      INVOICES: 'TAX INVOICE',
      QUOTATIONS: 'ESTIMATE / QUOTATION',
      ORDERS: 'SALES ORDER',
      PAYMENTS: 'PAYMENT RECEIPT',
      DELIVERY_CHALLANS: 'DELIVERY CHALLAN',
      CREDIT_NOTES: 'CREDIT NOTE',
      PURCHASE_ORDERS: 'PURCHASE ORDER',
      EXPENSES: 'EXPENSE VOUCHER',
      PRODUCTS: 'PRODUCT CATALOG',
      CUSTOMERS: 'CUSTOMER PROFILE',
    };
    const prefixes = {
      INVOICES: 'INV-2026-',
      QUOTATIONS: 'EST-2026-',
      ORDERS: 'ORD-2026-',
      PAYMENTS: 'PAY-2026-',
      DELIVERY_CHALLANS: 'DC-2026-',
      CREDIT_NOTES: 'CN-2026-',
      PURCHASE_ORDERS: 'PO-2026-',
      EXPENSES: 'EXP-2026-',
    };
    return {
      entity_type: upperEntity,
      layout_type: 'DOCUMENT_SETTINGS',
      name: `${upperEntity} Document Settings`,
      fields: [],
      sections: [],
      settings: {
        pdfFontSize: 'normal',
        pdfOrientation: 'portrait',
        repeatHeader: true,
        enableItemHeaders: true,
        showStripedRows: true,
        showPercentagePerPage: false,
        margins: { top: 0, bottom: 0, left: 24, right: 24 },
        export: { showConversionRate: false, showInPrint: false },
        branding: {
          accentColor: '#2196F3',
          watermarkText: 'ORIGINAL',
          showWatermark: false,
          watermarkOpacity: 18,
          watermarkColor: '#64748b',
          pdfFooter: 'Debit: Karunakaran Srinivasan, GPay: 9841788855',
          thermalFooter: 'Powered by Swipe POS, https://getswipe.in',
          headerImageUrl: '',
          footerImageUrl: '',
          bannerTopUrl: '',
          bannerBottomUrl: '',
        },
        display: {
          filenameFormula: '{invoice_number}_{company_name}',
          dateFormat: 'DD-MM-YYYY',
          documentPrefix: prefixes[upperEntity] || `${upperEntity.slice(0, 3)}-`,
          documentSuffix: '',
          nextNumber: '0001',
          resetCycle: 'fiscal_year',
        },
        print: {
          pageSize: 'A4',
          copiesCount: 1,
          autoCut: true,
          openCashDrawer: false,
          printDuplicate: false,
        },
        labels: {
          documentTitle: titles[upperEntity] || 'DOCUMENT',
          itemHeader: 'Item',
          hsnHeader: 'HSN/SAC',
          rateHeader: 'Rate',
          qtyHeader: 'Qty',
          amountHeader: 'Amount',
          dueDateLabel: 'Due Date',
        },
        email: {
          subjectTemplate: `${titles[upperEntity] || 'Document'} {invoice_number} from {company_name}`,
          bodyTemplate: `Dear {customer_name},\n\nPlease find attached {invoice_number} for {total}.\n\nThank you!\n{company_name}`,
          whatsappTemplate: `Hello {customer_name}, here is your {invoice_number} from {company_name}. Total: {total}.`,
        },
      },
    };
  }

  // Handle LIST_VIEW (List View Columns & Reordering) for all modules
  if (upperLayout === 'LIST_VIEW') {
    const listFieldsByEntity = {
      INVOICES: [
        { key: 'invoice_number', label: 'Invoice #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'issue_date', label: 'Issue Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'due_date', label: 'Due Date', type: 'DATE', required: false, visible: true, order: 4 },
        { key: 'total_amount', label: 'Grand Total (₹)', type: 'NUMBER', required: true, visible: true, order: 5 },
        { key: 'amount_paid', label: 'Paid (₹)', type: 'NUMBER', required: false, visible: true, order: 6 },
        { key: 'balance_due', label: 'Balance (₹)', type: 'NUMBER', required: false, visible: true, order: 7 },
        { key: 'status', label: 'Payment Status', type: 'BADGE', required: true, visible: true, order: 8 },
        { key: 'sales_person', label: 'Sales Person', type: 'TEXT', required: false, visible: false, order: 9 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 10 },
      ],
      PRODUCTS: [
        { key: 'sku', label: 'SKU / Code', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'category_name', label: 'Category', type: 'TEXT', required: false, visible: true, order: 3 },
        { key: 'measurement_type', label: 'Measure Type', type: 'TEXT', required: false, visible: true, order: 4 },
        { key: 'price', label: 'Selling Price (₹)', type: 'NUMBER', required: true, visible: true, order: 5 },
        { key: 'tax_rate', label: 'GST Tax %', type: 'NUMBER', required: false, visible: true, order: 6 },
        { key: 'hsn_sac', label: 'HSN / SAC', type: 'TEXT', required: false, visible: false, order: 7 },
        { key: 'sale_status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 8 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 9 },
      ],
      CUSTOMERS: [
        { key: 'image', label: 'Photo', type: 'IMAGE', required: false, visible: true, order: 1 },
        { key: 'customer_code', label: 'Code', type: 'TEXT', required: false, visible: true, order: 2 },
        { key: 'display_name', label: 'Customer Name', type: 'TEXT', required: true, visible: true, order: 3 },
        { key: 'legal_name', label: 'Legal Name', type: 'TEXT', required: false, visible: false, order: 4 },
        { key: 'phone', label: 'Phone', type: 'TEXT', required: true, visible: true, order: 5 },
        { key: 'email', label: 'Email', type: 'TEXT', required: false, visible: true, order: 6 },
        { key: 'customer_type', label: 'Type', type: 'BADGE', required: false, visible: true, order: 7 },
        { key: 'default_discount_percent', label: 'Default Discount (%)', type: 'NUMBER', required: false, visible: false, order: 8 },
        { key: 'gstin', label: 'GSTIN', type: 'TEXT', required: false, visible: true, order: 9 },
        { key: 'gst_registration_status', label: 'GST Status', type: 'BADGE', required: false, visible: false, order: 10 },
        { key: 'billing_address', label: 'Billing Address', type: 'TEXT', required: false, visible: false, order: 11 },
        { key: 'billing_address_line1', label: 'Billing Line 1', type: 'TEXT', required: false, visible: false, order: 12 },
        { key: 'billing_address_line2', label: 'Billing Line 2', type: 'TEXT', required: false, visible: false, order: 13 },
        { key: 'billing_city', label: 'Billing City', type: 'TEXT', required: false, visible: false, order: 14 },
        { key: 'billing_state', label: 'Billing State', type: 'TEXT', required: false, visible: false, order: 15 },
        { key: 'billing_pincode', label: 'Billing Pincode', type: 'TEXT', required: false, visible: false, order: 16 },
        { key: 'billing_country', label: 'Billing Country', type: 'TEXT', required: false, visible: false, order: 17 },
        { key: 'shipping_address', label: 'Shipping Address', type: 'TEXT', required: false, visible: false, order: 18 },
        { key: 'shipping_address_line1', label: 'Shipping Line 1', type: 'TEXT', required: false, visible: false, order: 19 },
        { key: 'shipping_address_line2', label: 'Shipping Line 2', type: 'TEXT', required: false, visible: false, order: 20 },
        { key: 'shipping_city', label: 'Shipping City', type: 'TEXT', required: false, visible: false, order: 21 },
        { key: 'shipping_state', label: 'Shipping State', type: 'TEXT', required: false, visible: false, order: 22 },
        { key: 'shipping_pincode', label: 'Shipping Pincode', type: 'TEXT', required: false, visible: false, order: 23 },
        { key: 'shipping_country', label: 'Shipping Country', type: 'TEXT', required: false, visible: false, order: 24 },
        { key: 'notes', label: 'Notes', type: 'TEXT', required: false, visible: false, order: 25 },
        { key: 'created_at', label: 'Created Date', type: 'DATE', required: false, visible: false, order: 26 },
        { key: 'updated_at', label: 'Updated Date', type: 'DATE', required: false, visible: false, order: 27 },
        { key: 'org_record_id', label: 'Record ID', type: 'TEXT', required: false, visible: false, order: 28 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 29 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 30 },
      ],
      QUOTATIONS: [
        { key: 'quotation_number', label: 'Quotation #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'issue_date', label: 'Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'validity_date', label: 'Valid Until', type: 'DATE', required: false, visible: true, order: 4 },
        { key: 'grand_total', label: 'Amount (₹)', type: 'NUMBER', required: true, visible: true, order: 5 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 6 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 7 },
      ],
      ORDERS: [
        { key: 'order_number', label: 'Order #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'order_date', label: 'Order Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'total_amount', label: 'Total (₹)', type: 'NUMBER', required: true, visible: true, order: 4 },
        { key: 'fulfillment_status', label: 'Fulfillment', type: 'BADGE', required: true, visible: true, order: 5 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 6 },
      ],
      PAYMENTS: [
        { key: 'payment_number', label: 'Payment #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'payment_date', label: 'Payment Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'amount', label: 'Amount (₹)', type: 'NUMBER', required: true, visible: true, order: 4 },
        { key: 'payment_method', label: 'Method', type: 'TEXT', required: false, visible: true, order: 5 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 6 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 7 },
      ],
      DELIVERY_CHALLANS: [
        { key: 'challan_number', label: 'Challan #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'challan_date', label: 'Dispatch Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'total_qty', label: 'Total Quantity', type: 'NUMBER', required: true, visible: true, order: 4 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 5 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 6 },
      ],
      CREDIT_NOTES: [
        { key: 'credit_note_number', label: 'Credit Note #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'issue_date', label: 'Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'total_amount', label: 'Amount (₹)', type: 'NUMBER', required: true, visible: true, order: 4 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 5 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 6 },
      ],
      PURCHASE_ORDERS: [
        { key: 'po_number', label: 'PO #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'vendor_name', label: 'Vendor', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'order_date', label: 'Order Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'grand_total', label: 'Total (₹)', type: 'NUMBER', required: true, visible: true, order: 4 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 5 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 6 },
      ],
      EXPENSES: [
        { key: 'expense_number', label: 'Expense #', type: 'TEXT', required: true, visible: true, order: 1 },
        { key: 'category', label: 'Category', type: 'TEXT', required: true, visible: true, order: 2 },
        { key: 'expense_date', label: 'Date', type: 'DATE', required: false, visible: true, order: 3 },
        { key: 'amount', label: 'Amount (₹)', type: 'NUMBER', required: true, visible: true, order: 4 },
        { key: 'payment_mode', label: 'Payment Mode', type: 'TEXT', required: false, visible: true, order: 5 },
        { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, order: 6 },
        { key: 'actions', label: 'Actions', type: 'ACTIONS', required: true, visible: true, order: 7 },
      ],
    };

    const fields = listFieldsByEntity[upperEntity] || listFieldsByEntity.INVOICES;
    return {
      entity_type: upperEntity,
      layout_type: 'LIST_VIEW',
      name: `${upperEntity} List View Layout`,
      fields,
      sections: [{ id: 'columns', title: 'Table Columns' }],
      settings: {
        density: 'balanced',
        draggableReorder: true,
      },
    };
  }

  // 1. INVOICES
  if (upperEntity === 'INVOICES') {
    if (upperLayout === 'CREATE') {
      return {
        entity_type: 'INVOICES',
        layout_type: 'CREATE',
        name: 'Standard Invoice Creation Form',
        settings: { density: 'two_columns', customWidths: true },
        fields: [
          { key: 'customer_id', label: 'Customer', type: 'SELECT', required: true, visible: true, section: 'header', colSpan: 1, order: 1 },
          { key: 'issue_date', label: 'Invoice Date', type: 'DATE', required: true, visible: true, section: 'header', colSpan: 1, order: 2 },
          { key: 'due_date', label: 'Payment Due Date', type: 'DATE', required: false, visible: true, section: 'header', colSpan: 1, order: 3 },
          { key: 'sales_person', label: 'Sales Person', type: 'TEXT', required: false, visible: true, section: 'header', colSpan: 1, order: 4 },
          { key: 'place_of_supply', label: 'Place of Supply', type: 'SELECT', required: true, visible: false, section: 'header', colSpan: 1, order: 5 },
          { key: 'global_discount_percent', label: 'Apply discount(%) to all items', type: 'NUMBER', required: false, visible: true, section: 'discount', colSpan: 2, order: 6 },
          { key: 'items', label: 'Line Items & Taxes', type: 'ITEMS_TABLE', required: true, visible: true, section: 'items', colSpan: 2, order: 7 },
          { key: 'payment_method', label: 'Default Payment Mode', type: 'SELECT', required: false, visible: true, section: 'settlement', colSpan: 1, order: 8 },
          { key: 'notes', label: 'Customer Notes & Terms', type: 'TEXTAREA', required: false, visible: true, section: 'footer', colSpan: 2, order: 9 },
        ],
        sections: [
          { id: 'header', title: 'Billed Entity & Dates' },
          { id: 'discount', title: 'Global Discounts' },
          { id: 'items', title: 'Itemized Charges & Taxes' },
          { id: 'settlement', title: 'Payment Preferences' },
          { id: 'footer', title: 'Terms & Notes' },
        ],
      };
    }
    if (upperLayout === 'QUICK_CREATE') {
      return {
        entity_type: 'INVOICES',
        layout_type: 'QUICK_CREATE',
        name: 'Rapid Counter Invoice Entry',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'customer_id', label: 'Customer', type: 'SELECT', required: true, visible: true, section: 'quick', colSpan: 2, order: 1 },
          { key: 'issue_date', label: 'Issue Date', type: 'DATE', required: true, visible: true, section: 'quick', colSpan: 1, order: 2 },
          { key: 'quick_amount', label: 'Total Amount (₹)', type: 'NUMBER', required: true, visible: true, section: 'quick', colSpan: 1, order: 3 },
          { key: 'payment_method', label: 'Payment Mode', type: 'SELECT', required: true, visible: true, section: 'quick', colSpan: 2, order: 4 },
        ],
        sections: [{ id: 'quick', title: 'Express Fields' }],
      };
    }
    if (upperLayout === 'QUICK_VIEW') {
      return {
        entity_type: 'INVOICES',
        layout_type: 'QUICK_VIEW',
        name: 'Sidebar Glance Card',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'invoice_number', label: 'Invoice #', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 1, order: 1 },
          { key: 'customer_name', label: 'Billed Customer', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 1, order: 2 },
          { key: 'issue_date', label: 'Invoice Date', type: 'DATE', required: true, visible: true, section: 'glance', colSpan: 1, order: 3 },
          { key: 'due_date', label: 'Due Date', type: 'DATE', required: false, visible: true, section: 'glance', colSpan: 1, order: 4 },
          { key: 'grand_total', label: 'Invoice Total (₹)', type: 'NUMBER', required: true, visible: true, section: 'glance', colSpan: 1, order: 5 },
          { key: 'balance_due', label: 'Balance Due (₹)', type: 'NUMBER', required: true, visible: true, section: 'glance', colSpan: 1, order: 6 },
          { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, section: 'glance', colSpan: 2, order: 7 },
        ],
        sections: [{ id: 'glance', title: 'Summary Glance' }],
      };
    }
    return {
      entity_type: 'INVOICES',
      layout_type: 'DETAILED_VIEW',
      name: 'Comprehensive Record View',
      settings: { density: 'custom' },
      fields: [
        { key: 'invoice_number', label: 'Invoice Number', type: 'TEXT', required: true, visible: true, section: 'header', colSpan: 1, order: 1 },
        { key: 'customer_info', label: 'Customer & GST Details', type: 'CARD', required: true, visible: true, section: 'header', colSpan: 1, order: 2 },
        { key: 'financial_summary', label: 'Totals & Balance Due', type: 'METRICS', required: true, visible: true, section: 'metrics', colSpan: 2, order: 3 },
        { key: 'items_table', label: 'Itemized Breakdown', type: 'ITEMS_TABLE', required: true, visible: true, section: 'items', colSpan: 2, order: 4 },
        { key: 'payment_history', label: 'Payment Settlements', type: 'TABLE', required: false, visible: true, section: 'settlements', colSpan: 2, order: 5 },
        { key: 'credit_notes', label: 'Credit / Debit Notes', type: 'TABLE', required: false, visible: true, section: 'adjustments', colSpan: 2, order: 6 },
        { key: 'audit_trail', label: 'Activity & Audit Log', type: 'TIMELINE', required: false, visible: true, section: 'timeline', colSpan: 2, order: 7 },
      ],
      sections: [
        { id: 'header', title: 'Invoice Overview' },
        { id: 'metrics', title: 'Financial Reconciliations' },
        { id: 'items', title: 'Line Items' },
        { id: 'settlements', title: 'Receipts & Collections' },
        { id: 'adjustments', title: 'Notes & Adjustments' },
        { id: 'timeline', title: 'Audit Trail' },
      ],
    };
  }

  // 2. QUOTATIONS
  if (upperEntity === 'QUOTATIONS') {
    if (upperLayout === 'CREATE') {
      return {
        entity_type: 'QUOTATIONS',
        layout_type: 'CREATE',
        name: 'New Quotation & Estimate Proposal',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'customer_id', label: 'Customer / Lead', type: 'SELECT', required: true, visible: true, section: 'header', colSpan: 1, order: 1 },
          { key: 'issue_date', label: 'Proposal Date', type: 'DATE', required: true, visible: true, section: 'header', colSpan: 1, order: 2 },
          { key: 'validity_date', label: 'Valid Until', type: 'DATE', required: true, visible: true, section: 'header', colSpan: 1, order: 3 },
          { key: 'sales_person', label: 'Sales Representative', type: 'TEXT', required: false, visible: true, section: 'header', colSpan: 1, order: 4 },
          { key: 'items', label: 'Proposed Products / Services', type: 'ITEMS_TABLE', required: true, visible: true, section: 'items', colSpan: 2, order: 5 },
          { key: 'notes', label: 'Proposal Terms & Commercials', type: 'TEXTAREA', required: false, visible: true, section: 'terms', colSpan: 2, order: 6 },
        ],
        sections: [
          { id: 'header', title: 'Client & Validity' },
          { id: 'items', title: 'Proposed Products' },
          { id: 'terms', title: 'Terms & Conditions' },
        ],
      };
    }
    if (upperLayout === 'QUICK_VIEW') {
      return {
        entity_type: 'QUOTATIONS',
        layout_type: 'QUICK_VIEW',
        name: 'Quotation Glance Card',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'quotation_number', label: 'Quote #', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 1, order: 1 },
          { key: 'customer_name', label: 'Client Name', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 1, order: 2 },
          { key: 'grand_total', label: 'Estimated Total (₹)', type: 'NUMBER', required: true, visible: true, section: 'glance', colSpan: 1, order: 3 },
          { key: 'validity_date', label: 'Valid Until', type: 'DATE', required: true, visible: true, section: 'glance', colSpan: 1, order: 4 },
          { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, section: 'glance', colSpan: 2, order: 5 },
        ],
        sections: [{ id: 'glance', title: 'Quotation Glance' }],
      };
    }
    return {
      entity_type: 'QUOTATIONS',
      layout_type: upperLayout,
      name: `Quotation ${upperLayout} Layout`,
      settings: { density: 'custom' },
      fields: [
        { key: 'quotation_number', label: 'Quote #', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
        { key: 'customer_name', label: 'Client Account', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 2 },
        { key: 'grand_total', label: 'Total Value (₹)', type: 'NUMBER', required: true, visible: true, section: 'main', colSpan: 1, order: 3 },
        { key: 'status', label: 'Proposal Status', type: 'BADGE', required: true, visible: true, section: 'main', colSpan: 1, order: 4 },
        { key: 'items_table', label: 'Line Item Specifications', type: 'ITEMS_TABLE', required: true, visible: true, section: 'items', colSpan: 2, order: 5 },
      ],
      sections: [{ id: 'main', title: 'Quotation Details' }, { id: 'items', title: 'Items' }],
    };
  }

  // 3. CUSTOMERS
  if (upperEntity === 'CUSTOMERS') {
    if (upperLayout === 'CREATE') {
      return {
        entity_type: 'CUSTOMERS',
        layout_type: 'CREATE',
        name: 'New Customer Account Form',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'display_name', label: 'Primary Contact / Display Name', type: 'TEXT', required: true, visible: true, section: 'basic', colSpan: 1, order: 1 },
          { key: 'company_name', label: 'Company / Trade Name', type: 'TEXT', required: false, visible: true, section: 'basic', colSpan: 1, order: 2 },
          { key: 'gstin', label: 'GSTIN (15 Digits)', type: 'TEXT', required: false, visible: true, section: 'gst', colSpan: 1, order: 3 },
          { key: 'pan', label: 'PAN Number', type: 'TEXT', required: false, visible: true, section: 'gst', colSpan: 1, order: 4 },
          { key: 'email', label: 'Billing Email Address', type: 'TEXT', required: false, visible: true, section: 'contact', colSpan: 1, order: 5 },
          { key: 'phone', label: 'Contact Phone Number', type: 'TEXT', required: false, visible: true, section: 'contact', colSpan: 1, order: 6 },
          { key: 'billing_address', label: 'Billing Address', type: 'TEXTAREA', required: false, visible: true, section: 'address', colSpan: 1, order: 7 },
          { key: 'shipping_address', label: 'Shipping Address', type: 'TEXTAREA', required: false, visible: true, section: 'address', colSpan: 1, order: 8 },
          { key: 'credit_limit', label: 'Credit Limit (₹)', type: 'NUMBER', required: false, visible: true, section: 'credit', colSpan: 1, order: 9 },
          { key: 'payment_terms_days', label: 'Payment Terms (Days)', type: 'NUMBER', required: false, visible: true, section: 'credit', colSpan: 1, order: 10 },
        ],
        sections: [
          { id: 'basic', title: 'Basic Identity' },
          { id: 'gst', title: 'Tax & GST Identification' },
          { id: 'contact', title: 'Communications' },
          { id: 'address', title: 'Locations & Addresses' },
          { id: 'credit', title: 'Credit Terms & Limits' },
        ],
      };
    }
    if (upperLayout === 'QUICK_VIEW') {
      return {
        entity_type: 'CUSTOMERS',
        layout_type: 'QUICK_VIEW',
        name: 'Customer Glance Card',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'display_name', label: 'Account Name', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 1, order: 1 },
          { key: 'gstin', label: 'GSTIN', type: 'TEXT', required: false, visible: true, section: 'glance', colSpan: 1, order: 2 },
          { key: 'email', label: 'Email', type: 'TEXT', required: false, visible: true, section: 'glance', colSpan: 1, order: 3 },
          { key: 'phone', label: 'Phone', type: 'TEXT', required: false, visible: true, section: 'glance', colSpan: 1, order: 4 },
          { key: 'current_balance', label: 'Outstanding Balance (₹)', type: 'NUMBER', required: true, visible: true, section: 'glance', colSpan: 1, order: 5 },
          { key: 'status', label: 'Status', type: 'BADGE', required: true, visible: true, section: 'glance', colSpan: 1, order: 6 },
        ],
        sections: [{ id: 'glance', title: 'Customer Summary' }],
      };
    }
    return {
      entity_type: 'CUSTOMERS',
      layout_type: upperLayout,
      name: `Customer ${upperLayout} Layout`,
      settings: { density: 'custom' },
      fields: [
        { key: 'display_name', label: 'Customer Name', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
        { key: 'company_name', label: 'Company Name', type: 'TEXT', required: false, visible: true, section: 'main', colSpan: 1, order: 2 },
        { key: 'gstin', label: 'GSTIN', type: 'TEXT', required: false, visible: true, section: 'main', colSpan: 1, order: 3 },
        { key: 'email', label: 'Email', type: 'TEXT', required: false, visible: true, section: 'main', colSpan: 1, order: 4 },
        { key: 'billing_address', label: 'Registered Address', type: 'TEXTAREA', required: false, visible: true, section: 'main', colSpan: 2, order: 5 },
      ],
      sections: [{ id: 'main', title: 'Customer Profile' }],
    };
  }

  // 4. PRODUCTS
  if (upperEntity === 'PRODUCTS') {
    if (upperLayout === 'CREATE') {
      return {
        entity_type: 'PRODUCTS',
        layout_type: 'CREATE',
        name: 'New Product / SKU Master',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'name', label: 'Product Name', type: 'TEXT', required: true, visible: true, section: 'core', colSpan: 1, order: 1 },
          { key: 'sku', label: 'SKU / Barcode', type: 'TEXT', required: false, visible: true, section: 'core', colSpan: 1, order: 2 },
          { key: 'hsn_sac', label: 'HSN / SAC Code', type: 'TEXT', required: true, visible: true, section: 'tax', colSpan: 1, order: 3 },
          { key: 'tax_rate_percent', label: 'GST Rate (%)', type: 'NUMBER', required: true, visible: true, section: 'tax', colSpan: 1, order: 4 },
          { key: 'selling_price', label: 'Selling Price (₹)', type: 'NUMBER', required: true, visible: true, section: 'pricing', colSpan: 1, order: 5 },
          { key: 'purchase_price', label: 'Purchase Cost (₹)', type: 'NUMBER', required: false, visible: true, section: 'pricing', colSpan: 1, order: 6 },
          { key: 'unit_of_measure', label: 'Unit of Measure (UOM)', type: 'SELECT', required: true, visible: true, section: 'stock', colSpan: 1, order: 7 },
          { key: 'current_stock', label: 'Initial Stock Count', type: 'NUMBER', required: false, visible: true, section: 'stock', colSpan: 1, order: 8 },
          { key: 'description', label: 'Product Description & Specs', type: 'TEXTAREA', required: false, visible: true, section: 'notes', colSpan: 2, order: 9 },
        ],
        sections: [
          { id: 'core', title: 'Product Identification' },
          { id: 'tax', title: 'Tax & Classification' },
          { id: 'pricing', title: 'Pricing & Valuation' },
          { id: 'stock', title: 'Inventory Units' },
          { id: 'notes', title: 'Specifications' },
        ],
      };
    }
    if (upperLayout === 'QUICK_VIEW') {
      return {
        entity_type: 'PRODUCTS',
        layout_type: 'QUICK_VIEW',
        name: 'Product Glance Card',
        settings: { density: 'two_columns' },
        fields: [
          { key: 'name', label: 'Product Name', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 2, order: 1 },
          { key: 'sku', label: 'SKU', type: 'TEXT', required: false, visible: true, section: 'glance', colSpan: 1, order: 2 },
          { key: 'hsn_sac', label: 'HSN Code', type: 'TEXT', required: true, visible: true, section: 'glance', colSpan: 1, order: 3 },
          { key: 'selling_price', label: 'Price (₹)', type: 'NUMBER', required: true, visible: true, section: 'glance', colSpan: 1, order: 4 },
          { key: 'current_stock', label: 'Stock Level', type: 'NUMBER', required: true, visible: true, section: 'glance', colSpan: 1, order: 5 },
        ],
        sections: [{ id: 'glance', title: 'Item Summary' }],
      };
    }
    return {
      entity_type: 'PRODUCTS',
      layout_type: upperLayout,
      name: `Product ${upperLayout} Layout`,
      settings: { density: 'custom' },
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
        { key: 'sku', label: 'SKU Code', type: 'TEXT', required: false, visible: true, section: 'main', colSpan: 1, order: 2 },
        { key: 'selling_price', label: 'Selling Price (₹)', type: 'NUMBER', required: true, visible: true, section: 'main', colSpan: 1, order: 3 },
        { key: 'current_stock', label: 'In Stock', type: 'NUMBER', required: true, visible: true, section: 'main', colSpan: 1, order: 4 },
        { key: 'description', label: 'Description', type: 'TEXTAREA', required: false, visible: true, section: 'main', colSpan: 2, order: 5 },
      ],
      sections: [{ id: 'main', title: 'Product Information' }],
    };
  }

  // 5. DELIVERY CHALLANS
  if (upperEntity === 'DELIVERY_CHALLANS') {
    return {
      entity_type: 'DELIVERY_CHALLANS',
      layout_type: upperLayout,
      name: `Delivery Challan ${upperLayout} Layout`,
      settings: { density: 'two_columns' },
      fields: [
        { key: 'challan_number', label: 'Challan #', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
        { key: 'customer_id', label: 'Consignee / Client', type: 'SELECT', required: true, visible: true, section: 'main', colSpan: 1, order: 2 },
        { key: 'issue_date', label: 'Dispatch Date', type: 'DATE', required: true, visible: true, section: 'main', colSpan: 1, order: 3 },
        { key: 'e_way_bill_no', label: 'E-Way Bill Number', type: 'TEXT', required: false, visible: true, section: 'logistics', colSpan: 1, order: 4 },
        { key: 'vehicle_number', label: 'Vehicle Number', type: 'TEXT', required: false, visible: true, section: 'logistics', colSpan: 1, order: 5 },
        { key: 'items', label: 'Dispatched Goods Table', type: 'ITEMS_TABLE', required: true, visible: true, section: 'items', colSpan: 2, order: 6 },
      ],
      sections: [
        { id: 'main', title: 'Challan Header' },
        { id: 'logistics', title: 'Transportation & Logistics' },
        { id: 'items', title: 'Dispatched Goods' },
      ],
    };
  }

  // 6. PAYMENTS
  if (upperEntity === 'PAYMENTS') {
    return {
      entity_type: 'PAYMENTS',
      layout_type: upperLayout,
      name: `Payment ${upperLayout} Layout`,
      settings: { density: 'two_columns' },
      fields: [
        { key: 'payment_number', label: 'Receipt #', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
        { key: 'customer_id', label: 'Received From', type: 'SELECT', required: true, visible: true, section: 'main', colSpan: 1, order: 2 },
        { key: 'payment_date', label: 'Payment Date', type: 'DATE', required: true, visible: true, section: 'main', colSpan: 1, order: 3 },
        { key: 'amount', label: 'Amount Collected (₹)', type: 'NUMBER', required: true, visible: true, section: 'main', colSpan: 1, order: 4 },
        { key: 'payment_mode', label: 'Payment Mode', type: 'SELECT', required: true, visible: true, section: 'main', colSpan: 1, order: 5 },
        { key: 'reference_number', label: 'Bank / UTR Reference', type: 'TEXT', required: false, visible: true, section: 'main', colSpan: 1, order: 6 },
      ],
      sections: [{ id: 'main', title: 'Payment Collection Details' }],
    };
  }

  // 7. CREDIT NOTES
  if (upperEntity === 'CREDIT_NOTES') {
    return {
      entity_type: 'CREDIT_NOTES',
      layout_type: upperLayout,
      name: `Credit Note ${upperLayout} Layout`,
      settings: { density: 'two_columns' },
      fields: [
        { key: 'credit_note_number', label: 'Credit Note #', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
        { key: 'invoice_id', label: 'Original Invoice', type: 'SELECT', required: true, visible: true, section: 'main', colSpan: 1, order: 2 },
        { key: 'customer_id', label: 'Customer', type: 'SELECT', required: true, visible: true, section: 'main', colSpan: 1, order: 3 },
        { key: 'issue_date', label: 'Credit Date', type: 'DATE', required: true, visible: true, section: 'main', colSpan: 1, order: 4 },
        { key: 'amount', label: 'Adjustment Amount (₹)', type: 'NUMBER', required: true, visible: true, section: 'main', colSpan: 1, order: 5 },
        { key: 'reason', label: 'Reason for Credit', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 6 },
      ],
      sections: [{ id: 'main', title: 'Credit Note Particulars' }],
    };
  }

  // 8. Generic Fallback
  return {
    entity_type: upperEntity,
    layout_type: upperLayout,
    name: `${upperEntity} ${upperLayout} Layout`,
    settings: { density: 'two_columns' },
    fields: [
      { key: 'name', label: 'Name / Title', type: 'TEXT', required: true, visible: true, section: 'main', colSpan: 1, order: 1 },
      { key: 'code', label: 'Code / Reference', type: 'TEXT', required: false, visible: true, section: 'main', colSpan: 1, order: 2 },
      { key: 'status', label: 'Status', type: 'SELECT', required: true, visible: true, section: 'main', colSpan: 1, order: 3 },
      { key: 'notes', label: 'Internal Notes', type: 'TEXTAREA', required: false, visible: true, section: 'details', colSpan: 2, order: 4 },
    ],
    sections: [
      { id: 'main', title: 'Primary Details' },
      { id: 'details', title: 'Additional Information' },
    ],
  };
}
