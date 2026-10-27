import express from 'express';

export function createAccountsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/accounts - List chart of accounts
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { type } = req.query;

      let query = `
        SELECT a.*
        FROM accounts a
        WHERE a.company_id = $1
      `;
      const params = [companyId];
      let pIdx = 2;

      if (type && type !== 'ALL') {
        query += ` AND a.account_type = $${pIdx++}`;
        params.push(type);
      }

      query += ` ORDER BY a.account_code ASC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[AccountsRoute] Error listing accounts:', err);
      return res.status(500).json({ error: { code: 'ACCOUNTS_FETCH_ERROR', message: 'Failed to fetch accounts.' } });
    }
  });

  // 2. POST /api/v1/accounts - Create new ledger account
  router.post('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        accountCode,
        accountName,
        accountType = 'ASSET',
        classification = 'CURRENT_ASSET',
        initialBalance = 0,
      } = req.body;

      if (!accountCode || !accountName) {
        return res.status(400).json({ error: { code: 'INVALID_ACCOUNT', message: 'Account code and name are required.' } });
      }

      const insertRes = await db.query(
        `INSERT INTO accounts (company_id, account_code, account_name, account_type, classification, balance)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *;`,
        [
          companyId,
          accountCode.trim(),
          accountName.trim(),
          accountType,
          classification,
          parseFloat(initialBalance) || 0,
        ]
      );

      return res.status(201).json({ data: insertRes.rows[0] });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: { code: 'DUPLICATE_ACCOUNT', message: 'An account with this code already exists.' } });
      }
      console.error('[AccountsRoute] Error creating account:', err);
      return res.status(500).json({ error: { code: 'ACCOUNT_CREATE_ERROR', message: 'Failed to create account.' } });
    }
  });

  return router;
}
