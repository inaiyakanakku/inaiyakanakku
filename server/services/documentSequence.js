const ALLOWED_TABLES = new Map([
  ['invoices', 'invoice_number'],
  ['quotations', 'quotation_number'],
  ['orders', 'order_number'],
  ['payments', 'payment_number'],
  ['credit_notes', 'note_number'],
  ['expenses', 'expense_number'],
]);

const ALLOWED_FILTER_COLUMNS = new Set(['note_type']);

export const SUPPORTED_SEQUENCE_TYPES = new Set([
  'INVOICE',
  'QUOTATION',
  'ORDER',
  'RECEIPT',
  'CREDIT_NOTE',
]);

/**
 * Formats a sequence prefix, numeric counter, and zero-padding width into a document number string.
 */
export function formatSequenceNumber(prefix = '', numericValue = 1, paddingWidth = 4) {
  const safePrefix = typeof prefix === 'string' ? prefix : '';
  const safeWidth = Math.max(1, Math.min(18, parseInt(paddingWidth, 10) || 4));
  const safeNum = String(numericValue ?? 1).replace(/[^\d]/g, '') || '1';
  return `${safePrefix}${safeNum.padStart(safeWidth, '0')}`;
}

async function documentNumberExists(db, { companyId, tableName, numberColumn, candidate }) {
  if (!tableName || !numberColumn) return false;
  if (ALLOWED_TABLES.get(tableName) !== numberColumn) {
    throw new Error(`Unsupported sequence target table/column: ${tableName}.${numberColumn}`);
  }

  const res = await db.query(
    `SELECT 1 FROM ${tableName} WHERE company_id = $1 AND ${numberColumn} = $2 LIMIT 1;`,
    [companyId, candidate]
  );
  return res.rows.length > 0;
}

async function findHighestNumericSuffix(db, { companyId, tableName, numberColumn, prefix }) {
  if (!tableName || !numberColumn) return 0;
  if (ALLOWED_TABLES.get(tableName) !== numberColumn) {
    throw new Error(`Unsupported sequence target table/column: ${tableName}.${numberColumn}`);
  }
  const escapedPrefix = String(prefix || '').replace(/[\\%_]/g, '\\$&');
  const res = await db.query(
    `SELECT ${numberColumn} AS num_val FROM ${tableName} WHERE company_id = $1 AND ${numberColumn} LIKE $2;`,
    [companyId, `${escapedPrefix}%`]
  );
  let maxVal = 0;
  const prefixLen = String(prefix || '').length;
  for (const row of res.rows) {
    const val = String(row.num_val || '');
    if (!val.startsWith(String(prefix || ''))) continue;
    const suffix = val.slice(prefixLen);
    if (/^\d+$/.test(suffix)) {
      const parsed = parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed > maxVal) {
        maxVal = parsed;
      }
    }
  }
  return maxVal;
}

/**
 * Atomically allocates the next document number from `document_sequences` when an active
 * sequence rule is configured for `(companyId, documentType)`, falling back to legacy numbering
 * if no sequence rule exists yet. Ensures collision-free allocation across deletions and concurrency.
 */
export async function allocateDocumentNumber(
  db,
  companyId,
  documentType,
  {
    tableName,
    numberColumn,
    fallbackFilterColumn = null,
    fallbackFilterValue = null,
    fallbackPrefix = 'DOC-',
    fallbackPaddingWidth = 4,
    manualNumber = null,
  } = {}
) {
  if (!companyId) {
    throw new Error('companyId is required for document sequence allocation.');
  }

  // 1. Honor explicit manual override when supplied (checking uniqueness first)
  if (typeof manualNumber === 'string' && manualNumber.trim()) {
    const trimmed = manualNumber.trim();
    const exists = await documentNumberExists(db, {
      companyId,
      tableName,
      numberColumn,
      candidate: trimmed,
    });
    if (exists) {
      const err = new Error(`Document number "${trimmed}" already exists.`);
      err.status = 409;
      err.code = 'DUPLICATE_DOCUMENT_NUMBER';
      throw err;
    }

    // When creating a new document with a manual number, advance the active sequence counter
    // so subsequent creations allocate (last number + 1). Edits use PUT and do not call this.
    const normalizedManualType = documentType ? String(documentType).trim().toUpperCase() : null;
    if (normalizedManualType && SUPPORTED_SEQUENCE_TYPES.has(normalizedManualType)) {
      const seqRes = await db.query(
        `SELECT id, prefix, next_number
         FROM document_sequences
         WHERE company_id = $1 AND document_type = $2 AND active = true
         ORDER BY CASE WHEN period_key = 'ALL_TIME' THEN 0 ELSE 1 END, updated_at DESC
         LIMIT 1;`,
        [companyId, normalizedManualType]
      );
      if (seqRes.rows.length > 0) {
        const seq = seqRes.rows[0];
        const prefix = String(seq.prefix ?? '');
        let numericSuffix = null;
        if (!prefix || trimmed.toLowerCase().startsWith(prefix.toLowerCase())) {
          const tail = prefix ? trimmed.slice(prefix.length).trim() : trimmed;
          if (/^\d+$/.test(tail)) {
            numericSuffix = parseInt(tail, 10);
          }
        }
        if (numericSuffix !== null && Number.isFinite(numericSuffix) && numericSuffix >= 0) {
          await db.query(
            `UPDATE document_sequences
             SET next_number = GREATEST(next_number, $2),
                 updated_at = now()
             WHERE id = $1;`,
            [seq.id, numericSuffix + 1]
          );
        }
      }
    }

    return {
      number: trimmed,
      source: 'MANUAL',
    };
  }

  const normalizedType = documentType ? String(documentType).trim().toUpperCase() : null;

  // 2. Allocate atomically from active `document_sequences` rule when configured
  if (normalizedType && SUPPORTED_SEQUENCE_TYPES.has(normalizedType)) {
    const seqRes = await db.query(
      `SELECT id, prefix, padding_width, next_number
       FROM document_sequences
       WHERE company_id = $1 AND document_type = $2 AND active = true
       ORDER BY CASE WHEN period_key = 'ALL_TIME' THEN 0 ELSE 1 END, updated_at DESC
       LIMIT 1;`,
      [companyId, normalizedType]
    );

    if (seqRes.rows.length > 0) {
      const seqId = seqRes.rows[0].id;
      let fastForwarded = false;

      for (let attempt = 0; attempt < 50; attempt++) {
        const incRes = await db.query(
          `UPDATE document_sequences
           SET next_number = next_number + 1,
               updated_at = now()
           WHERE id = $1
           RETURNING prefix, padding_width, (next_number - 1) AS assigned_num;`,
          [seqId]
        );

        const row = incRes.rows[0];
        const prefix = row.prefix ?? '';
        const width = Math.max(1, Math.min(18, parseInt(row.padding_width, 10) || 4));
        const assignedNum = String(row.assigned_num);
        const candidate = formatSequenceNumber(prefix, assignedNum, width);

        const collision = await documentNumberExists(db, {
          companyId,
          tableName,
          numberColumn,
          candidate,
        });

        if (!collision) {
          return {
            number: candidate,
            source: 'SEQUENCE',
            sequenceId: seqId,
            prefix,
            paddingWidth: width,
            assignedNum: Number(row.assigned_num),
          };
        }

        // Fast-forward counter past highest colliding suffix on first collision
        if (!fastForwarded) {
          fastForwarded = true;
          const maxExisting = await findHighestNumericSuffix(db, {
            companyId,
            tableName,
            numberColumn,
            prefix,
          });
          if (maxExisting >= Number(row.assigned_num)) {
            await db.query(
              `UPDATE document_sequences
               SET next_number = GREATEST(next_number, $2),
                   updated_at = now()
               WHERE id = $1;`,
              [seqId, maxExisting + 1]
            );
          }
        }
      }
    }
  }

  // 3. Fallback numbering when no `document_sequences` rule exists for this document type
  if (ALLOWED_TABLES.get(tableName) !== numberColumn) {
    throw new Error(`Unsupported sequence target table/column: ${tableName}.${numberColumn}`);
  }
  let countSql = `SELECT COUNT(*) AS c FROM ${tableName} WHERE company_id = $1`;
  const countParams = [companyId];
  if (fallbackFilterColumn && ALLOWED_FILTER_COLUMNS.has(fallbackFilterColumn) && fallbackFilterValue != null) {
    countSql += ` AND ${fallbackFilterColumn} = $2`;
    countParams.push(fallbackFilterValue);
  }
  countSql += `;`;

  const countRes = await db.query(countSql, countParams);
  const highestSuffix = await findHighestNumericSuffix(db, {
    companyId,
    tableName,
    numberColumn,
    prefix: fallbackPrefix,
  });
  let nextNum = Math.max((parseInt(countRes.rows[0]?.c, 10) || 0) + 1, highestSuffix + 1);

  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate = formatSequenceNumber(fallbackPrefix, nextNum, fallbackPaddingWidth);
    const collision = await documentNumberExists(db, {
      companyId,
      tableName,
      numberColumn,
      candidate,
    });
    if (!collision) {
      return {
        number: candidate,
        source: 'FALLBACK',
        prefix: fallbackPrefix,
        paddingWidth: fallbackPaddingWidth,
        assignedNum: nextNum,
      };
    }
    nextNum += 1;
  }

  return {
    number: formatSequenceNumber(fallbackPrefix, Date.now(), fallbackPaddingWidth),
    source: 'FALLBACK_TIMESTAMP',
  };
}
