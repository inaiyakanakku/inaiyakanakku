import express from 'express';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import { allocateDocumentNumber } from '../services/documentSequence.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';

export function createExpensesRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/expenses/categories - List expense categories
  router.get('/categories', async (req, res) => {
    try {
      const companyId = req.company.id;
      const result = await db.query(
        `SELECT * FROM expense_categories WHERE company_id = $1 ORDER BY name ASC;`,
        [companyId]
      );
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[ExpensesRoute] Error fetching categories:', err);
      return res.status(500).json({ error: { code: 'FETCH_CATEGORIES_ERROR', message: 'Failed to fetch categories.' } });
    }
  });

  // 2. POST /api/v1/expenses/categories - Create custom category
  router.post('/categories', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { name, description = '', isTaxDeductible = true } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ error: { code: 'NAME_REQUIRED', message: 'Category name is required.' } });
      }

      const insertRes = await db.query(
        `INSERT INTO expense_categories (company_id, name, description, is_tax_deductible)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (company_id, name) DO UPDATE SET description = EXCLUDED.description
         RETURNING *;`,
        [companyId, name.trim(), description.trim(), Boolean(isTaxDeductible)]
      );

      return res.status(201).json({ data: insertRes.rows[0] });
    } catch (err) {
      console.error('[ExpensesRoute] Error creating category:', err);
      return res.status(500).json({ error: { code: 'CREATE_CATEGORY_ERROR', message: 'Failed to create category.' } });
    }
  });

  // 3. GET /api/v1/expenses - List expenses with filters
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { categoryId, status, search, limit = 50, offset = 0 } = req.query;

      let query = `
        SELECT e.*, c.name AS category_name_canonical
        FROM expenses e
        LEFT JOIN expense_categories c ON e.category_id = c.id
        WHERE e.company_id = $1 AND e.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (categoryId && categoryId !== 'ALL') {
        query += ` AND e.category_id = $${pIdx++}`;
        params.push(categoryId);
      }

      if (status && status !== 'ALL') {
        query += ` AND e.status = $${pIdx++}`;
        params.push(status);
      }

      if (search && search.trim()) {
        query += ` AND (e.expense_number ILIKE $${pIdx} OR e.vendor_name ILIKE $${pIdx} OR e.category_name ILIKE $${pIdx} OR e.notes ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY e.expense_date DESC, e.created_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++};`;
      params.push(parseInt(limit), parseInt(offset));

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[ExpensesRoute] Error listing expenses:', err);
      return res.status(500).json({ error: { code: 'EXPENSES_FETCH_ERROR', message: 'Failed to fetch expenses.' } });
    }
  });

  // 4. GET /api/v1/expenses/:id - Detail view
  const handleGetExpense = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT * FROM expenses WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [companyId, lookup.param]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'EXPENSE_NOT_FOUND', message: 'Expense record not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[ExpensesRoute] Error fetching expense:', err);
      return res.status(500).json({ error: { code: 'EXPENSE_FETCH_ERROR', message: 'Failed to fetch expense details.' } });
    }
  };

  router.get('/:id', handleGetExpense);
  router.get('/:id/edit', handleGetExpense);

  // 5. POST /api/v1/expenses - Create new expense
  const handleCreateExpense = async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;

      const {
        categoryId,
        categoryName,
        vendorId,
        vendorName = '',
        amount,
        taxAmount = 0.00,
        paymentMethod = 'BANK_TRANSFER',
        paymentAccountId,
        paymentAccountName,
        referenceNumber = '',
        expenseDate,
        receiptUrl = null,
        notes = '',
        status = 'PAID',
      } = req.body;

      if (!amount || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: { code: 'INVALID_AMOUNT', message: 'Positive expense amount is required.' } });
      }

      const amt = parseFloat(amount);
      const tax = parseFloat(taxAmount || 0);
      const totalAmount = amt + tax;

      // Determine category
      let finalCategoryName = categoryName || 'Operational Expense';
      if (categoryId) {
        const catRes = await db.query(`SELECT name FROM expense_categories WHERE id = $1 AND company_id = $2;`, [categoryId, companyId]);
        if (catRes.rows.length > 0) {
          finalCategoryName = catRes.rows[0].name;
        }
      }

      // Generate sequence number (collision-safe)
      const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const expSeqAlloc = await allocateDocumentNumber(db, companyId, null, {
        tableName: 'expenses',
        numberColumn: 'expense_number',
        fallbackPrefix: `EXP-${todayStr}-`,
        fallbackPaddingWidth: 4,
      });
      const expenseNumber = expSeqAlloc.number;

      const publicId = generatePublicId();
      const orgRecordId = await allocateOrgRecordId(companyId, 'expenses', db);

      const insertRes = await db.query(
        `INSERT INTO expenses (
          company_id, expense_number, category_id, category_name, vendor_id, vendor_name,
          amount, tax_amount, total_amount, payment_method, payment_account_id, payment_account_name,
          reference_number, expense_date, receipt_url, notes, status,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, COALESCE($14, CURRENT_DATE), $15, $16, $17, $18, $19)
        RETURNING *;`,
        [
          companyId,
          expenseNumber,
          categoryId || null,
          finalCategoryName,
          vendorId || null,
          vendorName.trim(),
          amt,
          tax,
          totalAmount,
          paymentMethod,
          paymentAccountId || null,
          paymentAccountName || null,
          referenceNumber.trim() || null,
          expenseDate || null,
          receiptUrl,
          notes,
          status,
          publicId,
          orgRecordId,
        ]
      );
      const createdExpense = insertRes.rows[0];

      // Audit Event
      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'expense.created', 'expense', $3, $4);`,
        [companyId, userId, createdExpense.id, JSON.stringify({ expenseNumber, totalAmount, category: finalCategoryName })]
      );

      return res.status(201).json({ data: serializeRecord(createdExpense) });
    } catch (err) {
      console.error('[ExpensesRoute] Error creating expense:', err);
      return res.status(500).json({ error: { code: 'EXPENSE_CREATE_ERROR', message: err.message || 'Failed to create expense.' } });
    }
  };

  router.post('/', handleCreateExpense);
  router.post('/create', handleCreateExpense);

  // 4b. PATCH /api/v1/expenses/:id - Update expense
  const handleUpdateExpense = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const {
        categoryId,
        vendorName,
        amount,
        taxAmount,
        totalAmount,
        paymentMethod,
        expenseDate,
        referenceNumber,
        notes,
      } = req.body;

      const lookup = buildRecordLookup(id, 'expenses');
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const calcTotal = totalAmount !== undefined
        ? parseFloat(totalAmount)
        : (amount !== undefined ? (parseFloat(amount) + (parseFloat(taxAmount) || 0)) : null);

      const updRes = await db.query(
        `UPDATE expenses
         SET category_id = COALESCE($1, category_id),
             vendor_name = COALESCE($2, vendor_name),
             amount = CASE WHEN $3::text IS NOT NULL THEN $3::numeric ELSE amount END,
             tax_amount = CASE WHEN $4::text IS NOT NULL THEN $4::numeric ELSE tax_amount END,
             total_amount = CASE WHEN $5::text IS NOT NULL THEN $5::numeric ELSE total_amount END,
             payment_method = COALESCE($6, payment_method),
             expense_date = COALESCE($7, expense_date),
             reference_number = COALESCE($8, reference_number),
             notes = COALESCE($9, notes),
             updated_at = now()
         WHERE company_id = $10 AND ${lookup.clause}
         RETURNING *;`,
        [
          categoryId || null,
          vendorName || null,
          amount !== undefined ? parseFloat(amount) : null,
          taxAmount !== undefined ? parseFloat(taxAmount) : null,
          calcTotal,
          paymentMethod || null,
          expenseDate || null,
          referenceNumber || null,
          notes || null,
          companyId,
          lookup.param,
        ]
      );

      if (updRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Expense not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(updRes.rows[0]) });
    } catch (err) {
      console.error('[ExpensesRoute] Error updating expense:', err);
      return res.status(500).json({ error: { code: 'EXPENSE_UPDATE_ERROR', message: err.message || 'Failed to update expense.' } });
    }
  };

  router.patch('/:id', handleUpdateExpense);
  router.put('/:id', handleUpdateExpense);
  router.post('/:id/edit', handleUpdateExpense);
  router.patch('/:id/edit', handleUpdateExpense);
  router.put('/:id/edit', handleUpdateExpense);

  // 5. POST /api/v1/expenses/bulk-delete & DELETE /api/v1/expenses/:id - Soft delete to Recycle Bin
  router.post('/bulk-delete', async (req, res) => {
    try {
      const ids = req.body?.expenseIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'expenses',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
        hasUpdatedAt: false,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'EXPENSE_BULK_DELETE_ERROR', message: 'Failed to delete selected expenses.' } });
    }
  });

  const handleDeleteExpense = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const delRes = await db.query(
        `UPDATE expenses
            SET deleted_at = now(), deleted_by_user_id = $3
          WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
          RETURNING id, public_id;`,
        [companyId, lookup.param, req.user?.id || null]
      );
      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Expense not found.' } });
      }
      return res.status(200).json({ success: true, message: 'Expense moved to Recycle Bin.', data: { id: delRes.rows[0].public_id || delRes.rows[0].id } });
    } catch (err) {
      console.error('[ExpensesRoute] Error deleting expense:', err);
      return res.status(500).json({ error: { code: 'EXPENSE_DELETE_ERROR', message: 'Failed to delete expense.' } });
    }
  };

  router.delete('/:id', handleDeleteExpense);
  router.delete('/:id/delete', handleDeleteExpense);
  router.post('/:id/delete', handleDeleteExpense);

  return router;
}
