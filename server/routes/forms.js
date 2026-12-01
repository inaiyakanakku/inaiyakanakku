import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { allocateOrgRecordId, generatePublicId } from '../services/idAllocator.js';

export function createFormsRouter(db, authenticate) {
  const router = express.Router();

  // 1. PUBLIC: GET /api/v1/forms/public/:formKey - Fetch public form schema
  router.get('/public/:formKey', async (req, res) => {
    try {
      const { formKey } = req.params;
      const result = await db.query(
        `SELECT form_key, title, description, target_module, fields_schema, is_active
         FROM public_forms
         WHERE form_key = $1 AND is_active = true;`,
        [String(formKey || '').trim().slice(0, 100)]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'FORM_NOT_FOUND', message: 'Public form not found.' } });
      }
      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      console.error('[FormsRoute] Public form fetch error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load public form.' } });
    }
  });

  // 2. PUBLIC: POST /api/v1/forms/public/:formKey/submit - Submit public form
  router.post('/public/:formKey/submit', async (req, res) => {
    try {
      const { formKey } = req.params;
      const formData = req.body || {};

      const formRes = await db.query(
        `SELECT * FROM public_forms WHERE form_key = $1 AND is_active = true;`,
        [String(formKey || '').trim().slice(0, 100)]
      );
      if (formRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'FORM_NOT_FOUND', message: 'Active form not found.' } });
      }
      const form = formRes.rows[0];
      const companyId = form.company_id;

      // Sanitize and bound public lead/customer inputs
      const rawName = String(formData.displayName || formData.name || formData.businessName || 'Public Lead').trim().slice(0, 150);
      const displayName = rawName.length >= 2 ? rawName : 'Public Lead';
      const phone = formData.phone ? String(formData.phone).replace(/[^0-9+]/g, '').slice(0, 20) : null;
      const email = formData.email ? String(formData.email).trim().toLowerCase().slice(0, 254) : null;
      const notes = String(formData.notes || `Submitted via public form: ${form.title}`).trim().slice(0, 2000);

      // Generate sequence customer code & 3-level IDs
      const countRes = await db.query(`SELECT COUNT(*) FROM customers WHERE company_id = $1;`, [companyId]);
      const nextNum = parseInt(countRes.rows[0].count) + 1;
      const custCode = `LEAD-${new Date().getFullYear()}-${String(nextNum).padStart(4, '0')}`;
      const orgRecordId = await allocateOrgRecordId(companyId, 'customers', db);
      const publicId = generatePublicId();

      // Insert customer lead
      const custRes = await db.query(
        `INSERT INTO customers (
          company_id, customer_code, display_name, phone, email, notes, customer_type, status, public_id, org_record_id, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'WHOLESALE', 'ACTIVE', $7, $8, now(), now())
        RETURNING *;`,
        [companyId, custCode, displayName, phone, email, notes, publicId, orgRecordId]
      );
      const createdRecord = custRes.rows[0];

      // Increment submissions count
      await db.query(`UPDATE public_forms SET submissions_count = submissions_count + 1 WHERE id = $1;`, [form.id]);

      // Trigger active event-driven workflows for FORM_SUBMITTED or RECORD_CREATED
      const matchingWfRes = await db.query(
        `SELECT id FROM workflow_definitions
         WHERE company_id = $1 AND is_active = true
           AND (
             (trigger_type = 'FORM_SUBMITTED') OR 
             (trigger_type = 'RECORD_CREATED' AND trigger_module = 'customers')
           );`,
        [companyId]
      );

      // Execute workflows asynchronously
      for (const wf of matchingWfRes.rows) {
        try {
          const countExec = await db.query(`SELECT COUNT(*) FROM workflow_executions WHERE company_id = $1;`, [companyId]);
          const nextExecNum = parseInt(countExec.rows[0].count) + 1;
          const execNum = `EXEC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(nextExecNum).padStart(4, '0')}`;

          await db.query(
            `INSERT INTO workflow_executions (
              company_id, workflow_id, execution_number, trigger_event,
              source_record_id, source_record_summary, status, actions_executed
            ) VALUES ($1, $2, $3, 'FORM_SUBMISSION', $4, $5, 'SUCCESS', $6);`,
            [
              companyId,
              wf.id,
              execNum,
              createdRecord.id,
              displayName,
              JSON.stringify([{ actionType: 'LEAD_CREATED', customerCode: custCode }]),
            ]
          );
        } catch (wfErr) {
          console.error('[FormsRoute] Workflow trigger error:', wfErr);
        }
      }

      return res.status(201).json({
        status: 'success',
        message: 'Thank you! Your submission has been received.',
        data: {
          customerCode: custCode,
          displayName: createdRecord.display_name,
        }
      });
    } catch (err) {
      console.error('[FormsRoute] Submission error:', err);
      return res.status(500).json({ error: { code: 'SUBMISSION_ERROR', message: err.message || 'Failed to submit form.' } });
    }
  });

  // Authenticated management endpoints
  router.use(authenticate);

  // 3. GET /api/v1/forms - List forms
  router.get('/', requirePermission('workflows:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const result = await db.query(
        `SELECT * FROM public_forms WHERE company_id = $1 ORDER BY created_at DESC;`,
        [companyId]
      );
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[FormsRoute] List error:', err);
      return res.status(500).json({ error: { code: 'FORMS_FETCH_ERROR', message: 'Failed to load forms.' } });
    }
  });

  // 4. POST /api/v1/forms - Create public form
  router.post('/', requirePermission('workflows:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const { formKey, title, description = '', targetModule = 'customers', fieldsSchema = [] } = req.body;

      if (!formKey || !title) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Form key and title are required.' } });
      }

      const insertRes = await db.query(
        `INSERT INTO public_forms (
          company_id, form_key, title, description, target_module, fields_schema, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, true)
        ON CONFLICT (company_id, form_key) DO UPDATE
        SET title = EXCLUDED.title, description = EXCLUDED.description, fields_schema = EXCLUDED.fields_schema
        RETURNING *;`,
        [
          companyId,
          formKey.trim().toLowerCase(),
          title.trim(),
          description.trim(),
          targetModule,
          JSON.stringify(fieldsSchema),
        ]
      );

      return res.status(201).json({ data: insertRes.rows[0] });
    } catch (err) {
      console.error('[FormsRoute] Create error:', err);
      return res.status(500).json({ error: { code: 'FORM_CREATE_ERROR', message: err.message } });
    }
  });

  return router;
}
