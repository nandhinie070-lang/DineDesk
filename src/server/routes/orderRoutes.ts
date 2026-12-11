import crypto from 'node:crypto';
import { desc, eq, inArray } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../db/index.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  menuItems,
  orderItems,
  orders,
  payments,
  restaurantTables,
} from '../../db/schema.ts';
import { rateLimit } from '../../lib/security.ts';
import { TAX_RATE, type OrderDTO, type OrderStatus } from '../../shared/types.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { createOrderSchema, orderStatusSchema } from '../validators.ts';

export const orderRouter = Router();

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

async function hydrateOrders(orderRows: (typeof orders.$inferSelect)[]): Promise<OrderDTO[]> {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const allItems = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));
  const allPayments = await db
    .select()
    .from(payments)
    .where(inArray(payments.orderId, orderIds));
  const allTables = await db.select().from(restaurantTables);

  const tableMap = new Map(allTables.map((t) => [t.id, t.tableNumber]));
  const itemsByOrder = new Map<number, typeof allItems>();
  for (const item of allItems) {
    const arr = itemsByOrder.get(item.orderId) || [];
    arr.push(item);
    itemsByOrder.set(item.orderId, arr);
  }
  const paymentByOrder = new Map(allPayments.map((p) => [p.orderId, p]));

  return orderRows.map((o) => {
    const pay = paymentByOrder.get(o.id);
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      userId: o.userId,
      orderType: o.orderType as OrderDTO['orderType'],
      tableId: o.tableId,
      tableNumber: o.tableId ? tableMap.get(o.tableId) || null : null,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      deliveryAddress: o.deliveryAddress,
      specialInstructions: o.specialInstructions,
      status: o.status as OrderStatus,
      subtotalCents: o.subtotalCents,
      taxCents: o.taxCents,
      totalCents: o.totalCents,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items: (itemsByOrder.get(o.id) || []).map((it) => ({
        id: it.id,
        menuItemId: it.menuItemId,
        itemNameSnapshot: it.itemNameSnapshot,
        unitPriceCentsSnapshot: it.unitPriceCentsSnapshot,
        quantity: it.quantity,
        lineTotalCents: it.lineTotalCents,
        itemInstructions: it.itemInstructions,
      })),
      payment: pay
        ? {
            id: pay.id,
            orderId: pay.orderId,
            method: pay.method as OrderDTO['payment'] extends infer P
              ? P extends { method: infer M }
                ? M
                : never
              : never,
            status: pay.status as 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED',
            amountCents: pay.amountCents,
            transactionRef: pay.transactionRef,
            isDemo: pay.isDemo,
            paidAt: pay.paidAt ? pay.paidAt.toISOString() : null,
          }
        : null,
    };
  });
}

orderRouter.post(
  '/orders',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  rateLimit(20, 60_000),
  async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order details' });
      return;
    }

    const input = parsed.data;
    if (input.orderType === 'DELIVERY' && input.deliveryAddress.trim().length < 5) {
      res.status(400).json({ error: 'Delivery address is required for delivery orders.' });
      return;
    }

    const createdOrder = await db.transaction(async (tx) => {
      const requestedIds = input.items.map((i) => i.menuItemId);
      const dbMenuItems = await tx
        .select()
        .from(menuItems)
        .where(inArray(menuItems.id, requestedIds));

      const menuMap = new Map(dbMenuItems.map((m) => [m.id, m]));

      let subtotalCents = 0;
      const resolvedLines: Array<{
        menuItemId: number;
        itemNameSnapshot: string;
        unitPriceCentsSnapshot: number;
        quantity: number;
        lineTotalCents: number;
        itemInstructions: string;
      }> = [];

      for (const line of input.items) {
        const dbItem = menuMap.get(line.menuItemId);
        if (!dbItem) {
          throw Object.assign(new Error(`Menu item #${line.menuItemId} does not exist.`), {
            statusCode: 400,
          });
        }
        if (!dbItem.isAvailable) {
          throw Object.assign(new Error(`${dbItem.name} is currently out of stock.`), {
            statusCode: 400,
          });
        }
        const lineTotalCents = dbItem.priceCents * line.quantity;
        subtotalCents += lineTotalCents;
        resolvedLines.push({
          menuItemId: dbItem.id,
          itemNameSnapshot: dbItem.name,
          unitPriceCentsSnapshot: dbItem.priceCents,
          quantity: line.quantity,
          lineTotalCents,
          itemInstructions: line.instructions,
        });
      }

      if (input.orderType === 'DINE_IN' && input.tableId) {
        const [tbl] = await tx
          .select()
          .from(restaurantTables)
          .where(eq(restaurantTables.id, input.tableId))
          .limit(1);
        if (!tbl) {
          throw Object.assign(new Error('Selected restaurant table was not found.'), {
            statusCode: 400,
          });
        }
      }

      const taxCents = Math.round(subtotalCents * TAX_RATE);
      const totalCents = subtotalCents + taxCents;
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const orderNumber = `DD-${stamp}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const [orderRow] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: req.currentUser!.id,
          orderType: input.orderType,
          tableId: input.orderType === 'DINE_IN' ? input.tableId ?? null : null,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          deliveryAddress: input.orderType === 'DELIVERY' ? input.deliveryAddress : '',
          specialInstructions: input.specialInstructions,
          status: 'PENDING',
          subtotalCents,
          taxCents,
          totalCents,
        })
        .returning();

      await tx.insert(orderItems).values(
        resolvedLines.map((line) => ({
          orderId: orderRow.id,
          ...line,
        })),
      );

      const isInstantDemoPay = input.paymentMethod !== 'CASH_AT_RESTAURANT';
      await tx.insert(payments).values({
        orderId: orderRow.id,
        userId: req.currentUser!.id,
        method: input.paymentMethod,
        status: isInstantDemoPay ? 'PAID' : 'PENDING',
        amountCents: totalCents,
        transactionRef: isInstantDemoPay
          ? `DEMO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
          : `CASH-${orderNumber}`,
        isDemo: isInstantDemoPay,
        paidAt: isInstantDemoPay ? new Date() : null,
      });

      return orderRow;
    });

    const [hydrated] = await hydrateOrders([createdOrder]);
    res.status(201).json({ order: hydrated });
  } catch (err: unknown) {
    const status =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode: number }).statusCode)
        : 500;
    const message =
      status < 500 && err instanceof Error
        ? err.message
        : 'Unable to place order right now. Please try again.';
    if (status >= 500) console.error('Create order failed:', err);
    res.status(status).json({ error: message });
  }
});

orderRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const role = req.currentUser!.role;
    const statusFilter = String(req.query['status'] || '').trim();
    const search = String(req.query['search'] || '').trim().toLowerCase();

    const rows =
      role === 'CUSTOMER'
        ? await db
            .select()
            .from(orders)
            .where(eq(orders.userId, req.currentUser!.id))
            .orderBy(desc(orders.createdAt))
        : await db.select().from(orders).orderBy(desc(orders.createdAt));

    const filtered = rows.filter((o) => {
      if (statusFilter && statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (search) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.customerPhone}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const hydrated = await hydrateOrders(filtered);
    res.json({ orders: hydrated });
  } catch (err) {
    console.error('List orders failed:', err);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

orderRouter.get('/orders/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const [row] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (req.currentUser!.role === 'CUSTOMER' && row.userId !== req.currentUser!.id) {
      res.status(403).json({ error: 'You are not authorized to view this order.' });
      return;
    }

    const [hydrated] = await hydrateOrders([row]);
    res.json({ order: hydrated });
  } catch (err) {
    console.error('Get order failed:', err);
    res.status(500).json({ error: 'Unable to load order details.' });
  }
});

orderRouter.patch(
  '/orders/:id/status',
  requireAuth,
  requireRole('KITCHEN', 'ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }

      const parsed = orderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid target order status.' });
        return;
      }

      const [existing] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const currentStatus = existing.status as OrderStatus;
      const nextStatus = parsed.data.status;
      if (currentStatus === nextStatus) {
        const [hydrated] = await hydrateOrders([existing]);
        res.json({ order: hydrated });
        return;
      }

      const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
      if (!allowed.includes(nextStatus)) {
        res.status(400).json({
          error: `Cannot transition order from ${currentStatus} to ${nextStatus}.`,
        });
        return;
      }

      const [updated] = await db.transaction(async (tx) => {
        const rows = await tx
          .update(orders)
          .set({ status: nextStatus, updatedAt: new Date() })
          .where(eq(orders.id, id))
          .returning();

        // Mark cash payment as settled upon order completion if still pending
        if (nextStatus === 'COMPLETED') {
          await tx
            .update(payments)
            .set({ status: 'PAID', paidAt: new Date(), updatedAt: new Date() })
            .where(eq(payments.orderId, id));
        }
        return rows;
      });

      const [hydrated] = await hydrateOrders([updated]);
      res.json({ order: hydrated });
    } catch (err) {
      console.error('Update order status failed:', err);
      res.status(500).json({ error: 'Unable to update order status.' });
    }
  },
);

orderRouter.post(
  '/orders/:id/cancel',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const [existing] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (req.currentUser!.role === 'CUSTOMER' && existing.userId !== req.currentUser!.id) {
      res.status(403).json({ error: 'Not authorized to cancel this order.' });
      return;
    }

    if (existing.status !== 'PENDING') {
      res.status(400).json({
        error: 'Only pending orders before kitchen confirmation can be cancelled.',
      });
      return;
    }

    const [updated] = await db
      .update(orders)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    const [hydrated] = await hydrateOrders([updated]);
    res.json({ order: hydrated });
  } catch (err) {
    console.error('Cancel order failed:', err);
    res.status(500).json({ error: 'Unable to cancel order.' });
  }
});

orderRouter.get('/payments/:orderId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params['orderId']);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, orderId))
      .limit(1);

    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    if (req.currentUser!.role === 'CUSTOMER' && payment.userId !== req.currentUser!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    res.json({
      payment: {
        ...payment,
        paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
      },
    });
  } catch (err) {
    console.error('Fetch payment failed:', err);
    res.status(500).json({ error: 'Unable to fetch payment status.' });
  }
});

orderRouter.post(
  '/payments/:orderId/verify',
  requireAuth,
  requireRole('ADMIN', 'KITCHEN'),
  async (req, res) => {
    try {
      const orderId = Number(req.params['orderId']);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }

      const [updated] = await db
        .update(payments)
        .set({ status: 'PAID', paidAt: new Date(), updatedAt: new Date() })
        .where(eq(payments.orderId, orderId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }

      res.json({
        payment: {
          ...updated,
          paidAt: updated.paidAt ? updated.paidAt.toISOString() : null,
        },
      });
    } catch (err) {
      console.error('Verify payment failed:', err);
      res.status(500).json({ error: 'Unable to verify payment.' });
    }
  },
);
