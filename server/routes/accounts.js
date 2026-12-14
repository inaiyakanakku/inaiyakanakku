import express from 'express';
import { withTransaction } from '../db/connection.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';
import { resolveAssetUrlForStorage } from '../services/objectStorage.js';
import {
  ensureDefaultChartOfAccounts,
  getTrialBalance,
  postJournalEntry,
} from '../services/accountingService.js';

export function createAccountsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/accounts - List chart of accounts (seeding default ledger accounts if company is brand new)
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { type, ensureDefaults } = req.query;

      if (ensureDefaults === 'true') {
        await ensureDefaultChartOfAccounts(db, companyId);
      }

      let query = `
        SELECT a.*
        FROM accounts a
        WHERE a.company_id = $1 AND a.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (type && type !== 'ALL') {
        query += ` AND a.account_type = $${pIdx++}`;
        params.push(type);
      }

      query += ` ORDER BY a.account_code ASC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[AccountsRoute] Error listing accounts:', err);
      return res.status(500).json({ error: { code: 'ACCOUNTS_FETCH_ERROR', message: 'Failed to fetch accounts.' } });
    }
  });

  // 1a. GET /api/v1/accounts/ledger/trial-balance - Live balanced Trial Balance
  router.get('/ledger/trial-balance', async (req, res) => {
    try {
      const companyId = req.company.id;
      const startDate = req.query.startDate ? String(req.query.startDate) : null;
      const endDate = req.query.endDate ? String(req.query.endDate) : null;
      const data = await getTrialBalance(db, companyId, { startDate, endDate });
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[AccountsRoute] Trial balance error:', err);
      return res.status(500).json({ error: { code: 'TRIAL_BALANCE_ERROR', message: 'Failed to calculate trial balance.' } });
    }
  });

  // 1b. GET /api/v1/accounts/ledger/journal-entries - General Ledger Journal Entries + lines
  router.get('/ledger/journal-entries', async (req, res) => {
    try {
      const companyId = req.company.id;
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10)));
      const entriesRes = await db.query(
        `SELECT * FROM journal_entries WHERE company_id = $1 ORDER BY entry_date DESC, created_at DESC LIMIT $2;`,
        [companyId, limit]
      );
      const entryIds = entriesRes.rows.map((e) => e.id);
      const linesByEntry = new Map();
      if (entryIds.length > 0) {
        const linesRes = await db.query(
          `SELECT * FROM journal_lines WHERE company_id = $1 AND journal_entry_id = ANY($2::uuid[]) ORDER BY debit DESC, id ASC;`,
          [companyId, entryIds]
        );
        for (const ln of linesRes.rows) {
          if (!linesByEntry.has(ln.journal_entry_id)) linesByEntry.set(ln.journal_entry_id, []);
          linesByEntry.get(ln.journal_entry_id).push(ln);
        }
      }
      const data = entriesRes.rows.map((e) => ({
        ...e,
        lines: linesByEntry.get(e.id) || [],
      }));
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[AccountsRoute] Journal entries list error:', err);
      return res.status(500).json({ error: { code: 'JOURNAL_FETCH_ERROR', message: 'Failed to load journal entries.' } });
    }
  });

  // 1c. POST /api/v1/accounts/ledger/journal-entries - Record balanced Manual Journal Entry
  router.post('/ledger/journal-entries', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { entryDate, description = '', lines = [] } = req.body || {};
      const result = await withTransaction(db, async (client) => {
        return postJournalEntry(client, {
          companyId,
          entryDate,
          sourceType: 'MANUAL',
          description,
          lines,
          createdByUserId: userId,
        });
      });
      return res.status(201).json({ data: { ...result.entry, lines: result.lines } });
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        error: { code: err.code || 'JOURNAL_POST_ERROR', message: err.message },
      });
    }
  });

  // 1.1 GET /api/v1/accounts/:id - Get single account
  const handleGetAccount = async (req, res) => {
    try {
      const companyId = req.company.id;
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT * FROM accounts WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [companyId, lookup.param]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[AccountsRoute] Error fetching account:', err);
      return res.status(500).json({ error: { code: 'ACCOUNT_FETCH_ERROR', message: 'Failed to fetch account.' } });
    }
  };

  router.get('/:id', handleGetAccount);
  router.get('/:id/edit', handleGetAccount);

  // 2. POST /api/v1/accounts - Create new ledger account
  const handleCreateAccount = async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        accountCode,
        accountName,
        accountType = 'ASSET',
        classification = 'CURRENT_ASSET',
        initialBalance = 0,
        imageUrl,
        image_url,
      } = req.body;

      if (!accountCode || !String(accountCode).trim() || !accountName || !String(accountName).trim()) {
        return res.status(400).json({ error: { code: 'INVALID_ACCOUNT', message: 'Account code and name are required.' } });
      }
      const parsedBalance = Number(initialBalance === '' || initialBalance === null || initialBalance === undefined ? 0 : initialBalance);
      if (!Number.isFinite(parsedBalance)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Initial balance must be a valid number.' } });
      }

      const resolvedAccountImg = await resolveAssetUrlForStorage(imageUrl || image_url || null, {
        companyId,
        folder: 'accounts',
      });
      const targetImageUrl = resolvedAccountImg.url;

      const publicId = generatePublicId();
      const orgRecordId = await allocateOrgRecordId(companyId, 'accounts', db);

      const insertRes = await db.query(
        `INSERT INTO accounts (company_id, account_code, account_name, account_type, classification, balance, image_url, public_id, org_record_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *;`,
        [
          companyId,
          accountCode.trim(),
          accountName.trim(),
          accountType,
          classification,
          parsedBalance,
          targetImageUrl,
          publicId,
          orgRecordId,
        ]
      );

      return res.status(201).json({ data: serializeRecord(insertRes.rows[0]) });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: { code: 'DUPLICATE_ACCOUNT', message: 'An account with this code already exists.' } });
      }
      console.error('[AccountsRoute] Error creating account:', err);
      return res.status(500).json({ error: { code: 'ACCOUNT_CREATE_ERROR', message: 'Failed to create account.' } });
    }
  };

  router.post('/', handleCreateAccount);
  router.post('/create', handleCreateAccount);

  // 3. PATCH /api/v1/accounts/:id - Update ledger account & photo
  const handleUpdateAccount = async (req, res) => {
    try {
      const companyId = req.company.id;
      const accountId = req.params.id;
      const {
        accountName,
        accountType,
        classification,
        balance,
        status,
        imageUrl,
        image_url,
      } = req.body;

      if (accountName !== undefined && !String(accountName).trim()) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Account name cannot be empty.' } });
      }
      if (balance !== undefined && (balance === '' || balance === null || !Number.isFinite(Number(balance)))) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Balance must be a valid number.' } });
      }

      const lookup = buildRecordLookup(accountId, 'accounts', 9);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const hasImageUpdate = imageUrl !== undefined || image_url !== undefined;
      const resolvedAccountImg = hasImageUpdate
        ? await resolveAssetUrlForStorage(imageUrl !== undefined ? imageUrl : image_url, {
            companyId,
            folder: 'accounts',
          })
        : { url: undefined };
      const targetImageUrl = resolvedAccountImg.url;

      const result = await db.query(
        `UPDATE accounts
         SET account_name = COALESCE($1, account_name),
             account_type = COALESCE($2, account_type),
             classification = COALESCE($3, classification),
             balance = CASE WHEN $4::text IS NOT NULL THEN $4::numeric ELSE balance END,
             status = COALESCE($5, status),
             image_url = CASE WHEN $6::boolean THEN $7 ELSE image_url END,
             updated_at = now()
         WHERE company_id = $8 AND ${lookup.clause}
         RETURNING *;`,
        [
          accountName ? accountName.trim() : null,
          accountType || null,
          classification || null,
          balance !== undefined ? parseFloat(balance) : null,
          status || null,
          hasImageUpdate,
          targetImageUrl || null,
          companyId,
          lookup.param,
        ]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[AccountsRoute] Error updating account:', err);
      return res.status(500).json({ error: { code: 'ACCOUNT_UPDATE_ERROR', message: 'Failed to update account.' } });
    }
  };

  router.patch('/:id', handleUpdateAccount);
  router.put('/:id', handleUpdateAccount);
  router.post('/:id/edit', handleUpdateAccount);
  router.patch('/:id/edit', handleUpdateAccount);
  router.put('/:id/edit', handleUpdateAccount);

  // 4. POST /api/v1/accounts/bulk-delete & DELETE /api/v1/accounts/:id - Soft delete to Recycle Bin
  router.post('/bulk-delete', async (req, res) => {
    try {
      const ids = req.body?.accountIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'accounts',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'ACCOUNT_BULK_DELETE_ERROR', message: 'Failed to delete selected accounts.' } });
    }
  });

  const handleDeleteAccount = async (req, res) => {
    try {
      const companyId = req.company.id;
      const accountId = req.params.id;

      const lookup = buildRecordLookup(accountId, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE accounts
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
         WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
         RETURNING id, public_id, account_name;`,
        [companyId, lookup.param, req.user?.id || null]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found.' } });
      }

      return res.status(200).json({
        data: { message: `Account '${result.rows[0].account_name}' moved to Recycle Bin.` }
      });
    } catch (err) {
      console.error('[AccountsRoute] Error deleting account:', err);
      return res.status(500).json({ error: { code: 'ACCOUNT_DELETE_ERROR', message: 'Failed to delete account.' } });
    }
  };

  router.delete('/:id', handleDeleteAccount);
  router.delete('/:id/delete', handleDeleteAccount);
  router.post('/:id/delete', handleDeleteAccount);

  return router;
}
