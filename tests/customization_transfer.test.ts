import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { runMigrations } from '../server/db/migrate.js';

let db: any;
let app: any;
let ownerToken: string;
let sourceCompanyId: string;
let recipientToken: string;
let recipientUserId: string;

async function request(app: any, method: string, url: string, { body, headers = {} }: { body?: any; headers?: Record<string, string> } = {}) {
  const normalizedHeaders: Record<string, string> = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const req: any = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: normalizedHeaders,
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    connection: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  let responseHeaders: Record<string, string> = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: string) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return res; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end() { resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    try {
      app(req, res, (err: any) => {
        if (err) reject(err);
        else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
      });
    } catch (e) {
      reject(e);
    }
  });
}

describe('Organization Copy Customization Feature', () => {
  beforeAll(async () => {
    db = new PGlite();
    await runMigrations(db);
    app = createApp(db);

    // 1. Register Source Company Owner
    const regRes = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'source_owner@example.com',
        password: 'Password123!',
        displayName: 'Source Owner',
        companyName: 'Acme Master Corp',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });

    expect(regRes.status).toBe(201);
    ownerToken = regRes.body.data.token;
    sourceCompanyId = regRes.body.data.activeCompany.id;

    // 2. Register Recipient User
    const recipRes = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'recipient@example.com',
        password: 'Password123!',
        displayName: 'Recipient User',
        companyName: 'Recipient Blank Org',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });
    expect(recipRes.status).toBe(201);
    recipientToken = recipRes.body.data.token;
    recipientUserId = recipRes.body.data.user.id;

    // 3. Set up custom configurations in Source Company:
    // A. Custom module
    const modRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'asset_trackers',
        labelSingular: 'Asset Tracker',
        labelPlural: 'Asset Trackers',
        description: 'Track high-value physical equipment',
        icon: 'Cpu',
      },
    });
    expect(modRes.status).toBe(201);
    const modId = modRes.body.data.id;

    // B. Custom field on custom module
    const fieldRes = await request(app, 'POST', `/api/v1/custom-modules/${modId}/fields`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'warranty_expiry',
        label: 'Warranty Expiry Date',
        fieldType: 'DATE',
        isRequired: true,
      },
    });
    expect(fieldRes.status).toBe(201);

    // C. Custom document template (include >500-byte base64 image so template_image_assets is populated)
    const sampleBase64Logo = 'A'.repeat(600);
    const tmplRes = await request(app, 'POST', '/api/v1/templates', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Custom Luxury Tax Invoice',
        module_api_name: 'invoices',
        document_purpose: 'INVOICE',
        output_format: 'PDF',
        page_size: 'A4',
        content_html: `<h1>Master Tax Invoice</h1><img src="data:image/png;base64,${sampleBase64Logo}" alt="Logo" />`,
        content_css: 'h1 { color: #4f46e5; }',
      },
    });
    expect(tmplRes.status).toBe(201);

    // D. Document sequence rule & falsy company setting
    await db.query(
      `INSERT INTO document_sequences (company_id, document_type, prefix, next_number, padding_width, period_key, active)
       VALUES ($1, 'INVOICE', 'ACM-', 42, 5, 'ALL_TIME', true);`,
      [sourceCompanyId]
    );
    await db.query(
      `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type)
       VALUES ($1, 'show_gst_totals', 'false'::jsonb, 'BOOLEAN');`,
      [sourceCompanyId]
    );

    // E. Custom workflow definition
    const wfRes = await request(app, 'POST', '/api/v1/workflows', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Auto-Notify on High Value Invoice',
        trigger_type: 'RECORD_CREATE',
        trigger_module: 'invoices',
        conditions: [{ field: 'total_amount', operator: 'GREATER_THAN', value: 10000 }],
        actions: [{ type: 'SEND_NOTIFICATION', title: 'High Value Sale' }],
        is_active: true,
      },
    });
    expect(wfRes.status).toBe(201);

    // E. Transactional record (Must NOT be copied)
    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Confidential Client Inc',
        email: 'confidential@client.com',
      },
    });
    expect(custRes.status).toBe(201);
  });

  let transferToken: string;

  it('sends customization transfer invitation email with secure token', async () => {
    const res = await request(app, 'POST', '/api/v1/customization-transfers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        recipientEmail: 'recipient@example.com',
        targetOrgName: 'Acme Overseas Subsidiary',
        message: 'Here are our standardized company customizations and document designs.',
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.recipient_email).toBe('recipient@example.com');
    expect(res.body.data.transfer_token).toBeDefined();
    expect(res.body.inviteUrl).toContain(res.body.data.transfer_token);

    transferToken = res.body.data.transfer_token;

    // Verify manifest snapshot includes the custom module and template
    const manifest = res.body.manifest;
    expect(manifest.modulesCount).toBeGreaterThanOrEqual(1);
    expect(manifest.templatesCount).toBeGreaterThanOrEqual(1);
    expect(manifest.workflowsCount).toBeGreaterThanOrEqual(1);

    // Verify email dispatch created in message_dispatches
    const dispatches = await db.query(
      `SELECT * FROM message_dispatches WHERE recipient = 'recipient@example.com' AND source_type = 'CUSTOMIZATION_TRANSFER';`
    );
    expect(dispatches.rows.length).toBe(1);
    expect(dispatches.rows[0].body_text).toContain(transferToken);
    expect(dispatches.rows[0].body_text).toContain('Invoices, customers, and other transactional records are NOT transferred');
  });

  it('inspects customization transfer details via inspect endpoint', async () => {
    const res = await request(app, 'GET', `/api/v1/customization-transfers/inspect/${transferToken}`, {
      headers: { authorization: `Bearer ${recipientToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.sourceCompany.displayName).toBe('Acme Master Corp');
    expect(res.body.data.recipientEmail).toBe('recipient@example.com');
    expect(res.body.data.manifest.modulesCount).toBeGreaterThanOrEqual(1);
    expect(res.body.data.userOrganizations).toBeDefined();
    expect(Array.isArray(res.body.data.userOrganizations)).toBe(true);
  });

  it('fails with 409 if attempting to copy customizations into an organization that already has customizations', async () => {
    // 1. Create a customized org for recipient user
    const customizedOrgRes = await db.query(
      `INSERT INTO companies (legal_name, display_name, country_code, timezone, base_currency, status)
       VALUES ('Customized Org', 'Customized Org', 'IN', 'Asia/Kolkata', 'INR', 'ACTIVE')
       RETURNING *;`
    );
    const customizedOrgId = customizedOrgRes.rows[0].id;

    await db.query(
      `INSERT INTO company_memberships (company_id, user_id, status) VALUES ($1, $2, 'ACTIVE');`,
      [customizedOrgId, recipientUserId]
    );

    // Add a custom module in this org to simulate pre-existing customizations
    await db.query(
      `INSERT INTO custom_modules (id, company_id, api_name, label_singular, label_plural, created_by)
       VALUES (gen_random_uuid(), $1, 'existing_mod', 'Existing Mod', 'Existing Mods', $2);`,
      [customizedOrgId, recipientUserId]
    );

    // 2. Try to apply transfer to this already customized org
    const applyRes = await request(app, 'POST', '/api/v1/customization-transfers/accept', {
      headers: { authorization: `Bearer ${recipientToken}` },
      body: {
        token: transferToken,
        action: 'APPLY_TO_EXISTING_ORG',
        targetCompanyId: customizedOrgId,
      },
    });

    // 3. Must fail with failure message
    expect(applyRes.status).toBe(409);
    expect(applyRes.body.error.code).toBe('ORGANIZATION_ALREADY_CUSTOMIZED');
    expect(applyRes.body.error.message).toContain('already contains existing customizations');
    expect(applyRes.body.error.message).toContain('Customizations can only be copied into a fresh, uncustomized organization');
  });

  it('successfully creates a brand-new organization and deep-copies all customizations without records', async () => {
    const acceptRes = await request(app, 'POST', '/api/v1/customization-transfers/accept', {
      headers: { authorization: `Bearer ${recipientToken}` },
      body: {
        token: transferToken,
        action: 'CREATE_NEW_ORG',
        newOrg: {
          displayName: 'Acme Overseas Subsidiary',
          legalName: 'Acme Overseas Subsidiary Ltd',
          countryCode: 'IN',
          baseCurrency: 'INR',
        },
      },
    });

    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.success).toBe(true);
    const newCompanyId = acceptRes.body.data.targetCompany.id;
    expect(newCompanyId).toBeDefined();

    // Verify custom module was cloned
    const targetModules = await db.query(
      `SELECT * FROM custom_modules WHERE company_id = $1 AND api_name = 'asset_trackers';`,
      [newCompanyId]
    );
    expect(targetModules.rows.length).toBe(1);
    expect(targetModules.rows[0].label_singular).toBe('Asset Tracker');

    // Verify custom field was cloned under the new module
    const targetFields = await db.query(
      `SELECT * FROM custom_fields WHERE company_id = $1 AND api_name = 'warranty_expiry';`,
      [newCompanyId]
    );
    expect(targetFields.rows.length).toBe(1);
    expect(targetFields.rows[0].module_id).toBe(targetModules.rows[0].id);

    // Verify document template and cloned image asset (with rewritten URL)
    const sourceAssets = await db.query(
      `SELECT * FROM template_image_assets WHERE company_id = $1;`,
      [sourceCompanyId]
    );
    expect(sourceAssets.rows.length).toBe(1);

    const targetAssets = await db.query(
      `SELECT * FROM template_image_assets WHERE company_id = $1;`,
      [newCompanyId]
    );
    expect(targetAssets.rows.length).toBe(1);
    expect(targetAssets.rows[0].id).not.toBe(sourceAssets.rows[0].id);
    expect(targetAssets.rows[0].id).toMatch(/^img_/);
    expect(targetAssets.rows[0].mime_type).toBe('image/png');
    expect(targetAssets.rows[0].image_data).toBe(sourceAssets.rows[0].image_data);

    const targetTemplates = await db.query(
      `SELECT * FROM document_templates WHERE company_id = $1 AND name = 'Custom Luxury Tax Invoice';`,
      [newCompanyId]
    );
    expect(targetTemplates.rows.length).toBe(1);
    expect(targetTemplates.rows[0].content_html).toContain('<h1>Master Tax Invoice</h1>');
    expect(targetTemplates.rows[0].content_html).toContain(`/api/v1/templates/images/${targetAssets.rows[0].id}`);
    expect(targetTemplates.rows[0].content_html).not.toContain(sourceAssets.rows[0].id);

    // Verify document sequence cloned with next_number reset to 1
    const targetSequences = await db.query(
      `SELECT * FROM document_sequences WHERE company_id = $1 AND document_type = 'INVOICE';`,
      [newCompanyId]
    );
    expect(targetSequences.rows.length).toBe(1);
    expect(targetSequences.rows[0].prefix).toBe('ACM-');
    expect(targetSequences.rows[0].padding_width).toBe(5);
    expect(String(targetSequences.rows[0].next_number)).toBe('1');

    // Verify falsy boolean company setting cloned cleanly
    const targetSettings = await db.query(
      `SELECT * FROM company_settings WHERE company_id = $1 AND setting_key = 'show_gst_totals';`,
      [newCompanyId]
    );
    expect(targetSettings.rows.length).toBe(1);
    expect(targetSettings.rows[0].setting_value).toBe(false);

    // Verify workflow definition was cloned
    const targetWorkflows = await db.query(
      `SELECT * FROM workflow_definitions WHERE company_id = $1 AND name = 'Auto-Notify on High Value Invoice';`,
      [newCompanyId]
    );
    expect(targetWorkflows.rows.length).toBe(1);

    // Verify NO transactional records were copied!
    const targetCustomers = await db.query(
      `SELECT * FROM customers WHERE company_id = $1;`,
      [newCompanyId]
    );
    expect(targetCustomers.rows.length).toBe(0);

    const targetInvoices = await db.query(
      `SELECT * FROM invoices WHERE company_id = $1;`,
      [newCompanyId]
    );
    expect(targetInvoices.rows.length).toBe(0);

    // Verify transfer record status updated to ACCEPTED
    const transferCheck = await db.query(
      `SELECT * FROM customization_transfers WHERE transfer_token = $1;`,
      [transferToken]
    );
    expect(transferCheck.rows[0].status).toBe('ACCEPTED');
    expect(transferCheck.rows[0].target_company_id).toBe(newCompanyId);
  });
});
