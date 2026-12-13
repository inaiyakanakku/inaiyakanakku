import express from 'express';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
  resolveCustomerId,
} from '../services/idAllocator.js';
import { allocateDocumentNumber } from '../services/documentSequence.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';

export function createOrdersRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/orders - List orders
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { status, search } = req.query;

      let query = `
        SELECT o.*, 
               c.phone as customer_phone,
               c.email as customer_email
        FROM orders o
        LEFT JOIN customers c ON c.id = o.customer_id
        WHERE o.company_id = $1 AND o.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (status && status !== 'ALL') {
        query += ` AND o.status = $${pIdx++}`;
        params.push(status);
      }

      if (search && search.trim()) {
        query += ` AND (o.order_number ILIKE $${pIdx} OR o.customer_name ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY o.order_date DESC, o.created_at DESC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[OrdersRoute] Error listing orders:', err);
      return res.status(500).json({ error: { code: 'ORDERS_FETCH_ERROR', message: 'Failed to fetch orders.' } });
    }
  });

  // 1.1 GET /api/v1/orders/:id - Get single order by public_id or org_record_id
  const handleGetOrder = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, 'o', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT o.*, 
                c.phone as customer_phone,
                c.email as customer_email
         FROM orders o
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.company_id = $1 AND ${lookup.clause} AND o.deleted_at IS NULL;`,
        [companyId, lookup.param]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'ORDER_NOT_FOUND', message: 'Order not found.' } });
      }

      // Fetch items
      const itemsRes = await db.query(
        `SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC;`,
        [result.rows[0].id]
      );

      const orderData = {
        ...result.rows[0],
        items: itemsRes.rows,
      };

      return res.status(200).json({ data: serializeRecord(orderData) });
    } catch (err) {
      console.error('[OrdersRoute] Error fetching order:', err);
      return res.status(500).json({ error: { code: 'ORDER_FETCH_ERROR', message: 'Failed to fetch order.' } });
    }
  };

  router.get('/:id', handleGetOrder);
  router.get('/:id/edit', handleGetOrder);

  // 2. POST /api/v1/orders - Create new order
  const handleCreateOrder = async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        customerName,
        customerId,
        dueDate,
        status = 'CONFIRMED',
        paymentStatus = 'UNPAID',
        subtotal = 0,
        taxTotal = 0,
        totalAmount = 0,
        notes = '',
        items = [],
      } = req.body;

      if (!customerName || !customerName.trim()) {
        return res.status(400).json({ error: { code: 'INVALID_ORDER', message: 'Customer name is required.' } });
      }

      // Safely resolve customerId across UUID, public_id, org_record_id, 'SHOP_SALES', or name match
      const resolvedCustomerId = await resolveCustomerId(companyId, customerId, customerName, db);

      // Generate sequence order number (uses Settings -> Document Sequences when configured)
      const ordSeqAlloc = await allocateDocumentNumber(db, companyId, 'ORDER', {
        tableName: 'orders',
        numberColumn: 'order_number',
        fallbackPrefix: `ORD-${new Date().getFullYear()}-`,
        fallbackPaddingWidth: 4,
        manualNumber: req.body.orderNumber || null,
      });
      const orderNumber = ordSeqAlloc.number;

      const publicId = generatePublicId();
      const orgRecordId = await allocateOrgRecordId(companyId, 'orders', db);

      const insertRes = await db.query(
        `INSERT INTO orders (
          company_id, order_number, customer_id, customer_name, order_date, due_date,
          status, payment_status, subtotal, tax_total, total_amount, notes, items_count,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, CURRENT_DATE, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *;`,
        [
          companyId,
          orderNumber,
          resolvedCustomerId,
          customerName.trim(),
          dueDate || null,
          status,
          paymentStatus,
          subtotal,
          taxTotal,
          totalAmount,
          notes,
          items.length || 1,
          publicId,
          orgRecordId,
        ]
      );

      const createdOrder = insertRes.rows[0];

      // Insert line items if provided
      if (items.length > 0) {
        for (const it of items) {
          await db.query(
            `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, tax_rate, line_total)
             VALUES ($1, $2, $3, $4, $5, $6, $7);`,
            [
              createdOrder.id,
              it.productId || null,
              it.productName || 'Custom Item',
              it.quantity || 1,
              it.unitPrice || 0,
              it.taxRate || 0,
              it.lineTotal || 0,
            ]
          );
        }
      }

      return res.status(201).json({ data: serializeRecord(createdOrder) });
    } catch (err) {
      if (err?.status === 409) {
        return res.status(409).json({ error: { code: err.code || 'DUPLICATE_ORDER_NUMBER', message: err.message } });
      }
      console.error('[OrdersRoute] Error creating order:', err);
      return res.status(500).json({ error: { code: 'ORDER_CREATE_ERROR', message: 'Failed to create order.' } });
    }
  };

  router.post('/', handleCreateOrder);
  router.post('/create', handleCreateOrder);

  // 3. PATCH /api/v1/orders/:id - Partial or status update for an order
  const handleUpdateOrder = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const { status, paymentStatus, dueDate, orderDate, notes } = req.body || {};

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const updates = [];
      const params = [companyId, lookup.param];
      let pIdx = 3;

      if (status !== undefined) {
        const validStatuses = ['DRAFT', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Invalid order status.' } });
        }
        updates.push(`status = $${pIdx++}`);
        params.push(status);
      }
      if (paymentStatus !== undefined) {
        const validPay = ['UNPAID', 'PARTIAL', 'PAID'];
        if (!validPay.includes(paymentStatus)) {
          return res.status(400).json({ error: { code: 'INVALID_PAYMENT_STATUS', message: 'Invalid payment status.' } });
        }
        updates.push(`payment_status = $${pIdx++}`);
        params.push(paymentStatus);
      }
      if (dueDate !== undefined) {
        updates.push(`due_date = $${pIdx++}`);
        params.push(dueDate === '' || dueDate === null ? null : dueDate);
      }
      if (orderDate !== undefined && orderDate !== '' && orderDate !== null) {
        updates.push(`order_date = $${pIdx++}`);
        params.push(orderDate);
      }
      if (notes !== undefined) {
        updates.push(`notes = $${pIdx++}`);
        params.push(notes === null ? null : String(notes));
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: { code: 'NO_CHANGES', message: 'No updatable fields provided.' } });
      }
      updates.push(`updated_at = now()`);

      const query = `
        UPDATE orders
        SET ${updates.join(', ')}
        WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
        RETURNING *;
      `;

      const result = await db.query(query, params);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'ORDER_NOT_FOUND', message: 'Order not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[OrdersRoute] Error updating order status:', err);
      return res.status(500).json({ error: { code: 'ORDER_UPDATE_ERROR', message: 'Failed to update order.' } });
    }
  };

  router.patch('/:id/status', handleUpdateOrder);
  router.patch('/:id', handleUpdateOrder);
  router.put('/:id', handleUpdateOrder);
  router.post('/:id/edit', handleUpdateOrder);
  router.patch('/:id/edit', handleUpdateOrder);
  router.put('/:id/edit', handleUpdateOrder);

  // 4. POST /api/v1/orders/bulk-delete & DELETE /api/v1/orders/:id - Soft delete to Recycle Bin
  router.post('/bulk-delete', async (req, res) => {
    try {
      const ids = req.body?.orderIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'orders',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'ORDER_BULK_DELETE_ERROR', message: 'Failed to delete selected orders.' } });
    }
  });

  const handleDeleteOrder = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const delRes = await db.query(
        `UPDATE orders
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
          WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
          RETURNING id, public_id;`,
        [companyId, lookup.param, req.user?.id || null]
      );
      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found.' } });
      }
      return res.status(200).json({ success: true, message: 'Order moved to Recycle Bin.', data: { id: delRes.rows[0].public_id || delRes.rows[0].id } });
    } catch (err) {
      console.error('[OrdersRoute] Error deleting order:', err);
      return res.status(500).json({ error: { code: 'ORDER_DELETE_ERROR', message: 'Failed to delete order.' } });
    }
  };

  router.delete('/:id', handleDeleteOrder);
  router.delete('/:id/delete', handleDeleteOrder);
  router.post('/:id/delete', handleDeleteOrder);

  return router;
}
