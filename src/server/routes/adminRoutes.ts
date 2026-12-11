import { and, asc, count, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../db/index.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  orderItems,
  orders,
  reservations,
  restaurantTables,
  roles,
  users,
} from '../../db/schema.ts';
import { generateTemporaryPassword, hashPassword } from '../../lib/security.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import {
  customerStatusSchema,
  staffCreateSchema,
  staffResetPasswordSchema,
  staffUpdateSchema,
  tableSchema,
} from '../validators.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/overview', async (_req, res) => {
  try {
    await ensureSeeded();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const [customerRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'CUSTOMER'))
      .limit(1);

    const [{ value: totalOrders }] = await db.select({ value: count() }).from(orders);
    const [{ value: pendingOrders }] = await db
      .select({ value: count() })
      .from(orders)
      .where(eq(orders.status, 'PENDING'));
    const [{ value: completedOrders }] = await db
      .select({ value: count() })
      .from(orders)
      .where(eq(orders.status, 'COMPLETED'));
    const [{ value: totalCustomers }] = await db
      .select({ value: count() })
      .from(users)
      .where(eq(users.roleId, customerRole.id));
    const [{ value: totalReservations }] = await db
      .select({ value: count() })
      .from(reservations);

    const allOrders = await db
      .select()
      .from(orders)
      .where(ne(orders.status, 'CANCELLED'));

    let todaySalesCents = 0;
    let weeklyRevenueCents = 0;
    let monthlyRevenueCents = 0;
    const dailyMap = new Map<string, { revenueCents: number; orderCount: number }>();

    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(d.getDate() + i);
      dailyMap.set(d.toISOString().slice(0, 10), { revenueCents: 0, orderCount: 0 });
    }

    for (const o of allOrders) {
      if (o.createdAt >= todayStart) todaySalesCents += o.totalCents;
      if (o.createdAt >= sevenDaysAgo) weeklyRevenueCents += o.totalCents;
      if (o.createdAt >= thirtyDaysAgo) monthlyRevenueCents += o.totalCents;

      const dayKey = o.createdAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) {
        bucket.revenueCents += o.totalCents;
        bucket.orderCount += 1;
      }
    }

    const popularRows = await db
      .select({
        name: orderItems.itemNameSnapshot,
        totalQty: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        totalRevenueCents: sql<number>`COALESCE(SUM(${orderItems.lineTotalCents}), 0)::int`,
      })
      .from(orderItems)
      .groupBy(orderItems.itemNameSnapshot)
      .orderBy(desc(sql`SUM(${orderItems.quantity})`))
      .limit(5);

    const reservationBreakdown = await db
      .select({
        status: reservations.status,
        count: count(),
      })
      .from(reservations)
      .groupBy(reservations.status);

    const orderStatusBreakdown = await db
      .select({
        status: orders.status,
        count: count(),
      })
      .from(orders)
      .groupBy(orders.status);

    res.json({
      stats: {
        totalOrders,
        totalCustomers,
        totalReservations,
        todaySalesCents,
        weeklyRevenueCents,
        monthlyRevenueCents,
        pendingOrders,
        completedOrders,
      },
      dailyRevenue: Array.from(dailyMap.entries()).map(([date, v]) => ({
        date,
        revenueCents: v.revenueCents,
        orderCount: v.orderCount,
      })),
      popularDishes: popularRows,
      reservationStats: reservationBreakdown,
      orderStatusStats: orderStatusBreakdown,
    });
  } catch (err) {
    console.error('Admin overview failed:', err);
    res.status(500).json({ error: 'Unable to load dashboard analytics.' });
  }
});

adminRouter.get('/customers', async (_req, res) => {
  try {
    const [customerRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'CUSTOMER'))
      .limit(1);

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        address: users.address,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.roleId, customerRole.id))
      .orderBy(desc(users.createdAt));

    const orderCounts = await db
      .select({
        userId: orders.userId,
        orderCount: count(),
        totalSpentCents: sql<number>`COALESCE(SUM(${orders.totalCents}), 0)::int`,
      })
      .from(orders)
      .groupBy(orders.userId);

    const countMap = new Map(orderCounts.map((c) => [c.userId, c]));

    res.json({
      customers: rows.map((u) => ({
        ...u,
        phone: u.phone || '',
        address: u.address || '',
        createdAt: u.createdAt.toISOString(),
        orderCount: countMap.get(u.id)?.orderCount || 0,
        totalSpentCents: countMap.get(u.id)?.totalSpentCents || 0,
      })),
    });
  } catch (err) {
    console.error('Load customers failed:', err);
    res.status(500).json({ error: 'Unable to load customers.' });
  }
});

adminRouter.patch('/customers/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }

    const parsed = customerStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status update.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({ isActive: parsed.data.isActive, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        isActive: users.isActive,
      });

    if (!updated) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ customer: updated });
  } catch (err) {
    console.error('Update customer status failed:', err);
    res.status(500).json({ error: 'Unable to update customer account.' });
  }
});

adminRouter.get('/staff', async (_req, res) => {
  try {
    const [kitchenRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'KITCHEN'))
      .limit(1);

    const staff = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.roleId, kitchenRole.id))
      .orderBy(desc(users.createdAt));

    res.json({
      staff: staff.map((s) => ({
        ...s,
        phone: s.phone || '',
        role: 'KITCHEN',
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Load staff failed:', err);
    res.status(500).json({ error: 'Unable to load kitchen staff.' });
  }
});

adminRouter.post('/staff', async (req, res) => {
  try {
    const parsed = staffCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff details' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const [kitchenRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'KITCHEN'))
      .limit(1);

    const generated = parsed.data.generateTemporaryPassword;
    const plainPassword = generated ? generateTemporaryPassword(14) : parsed.data.password!;
    const mustChangePassword = generated ? true : parsed.data.requirePasswordChange;
    const passwordHash = hashPassword(plainPassword);

    const [created] = await db
      .insert(users)
      .values({
        name: parsed.data.name,
        email,
        passwordHash,
        phone: parsed.data.phone,
        roleId: kitchenRole.id,
        isActive: true,
        mustChangePassword,
      })
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
      });

    res.status(201).json({
      staff: {
        ...created,
        phone: created.phone || '',
        role: 'KITCHEN',
        createdAt: created.createdAt.toISOString(),
      },
      temporaryPassword: generated ? plainPassword : null,
    });
  } catch (err) {
    console.error('Create kitchen staff failed:', err);
    res.status(500).json({ error: 'Unable to create kitchen staff account.' });
  }
});

adminRouter.patch('/staff/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid staff ID.' });
      return;
    }

    const parsed = staffUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update' });
      return;
    }

    const [kitchenRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'KITCHEN'))
      .limit(1);

    const [updated] = await db
      .update(users)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(users.id, id), eq(users.roleId, kitchenRole.id)))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
      });

    if (!updated) {
      res.status(404).json({ error: 'Kitchen staff member not found.' });
      return;
    }

    res.json({
      staff: {
        ...updated,
        phone: updated.phone || '',
        role: 'KITCHEN',
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Update staff failed:', err);
    res.status(500).json({ error: 'Unable to update staff member.' });
  }
});

adminRouter.post('/staff/:id/reset-password', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid staff ID.' });
      return;
    }

    const parsed = staffResetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
      return;
    }

    const [kitchenRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'KITCHEN'))
      .limit(1);

    const isGenerated = parsed.data.mode === 'generate';
    const plainPassword = isGenerated ? generateTemporaryPassword(14) : parsed.data.newPassword!;
    const mustChangePassword = isGenerated ? true : parsed.data.requirePasswordChange;
    const passwordHash = hashPassword(plainPassword);

    const [updated] = await db
      .update(users)
      .set({
        passwordHash,
        mustChangePassword,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), eq(users.roleId, kitchenRole.id)))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
      });

    if (!updated) {
      res.status(404).json({ error: 'Kitchen staff member not found.' });
      return;
    }

    res.json({
      ok: true,
      staff: {
        ...updated,
        phone: updated.phone || '',
        role: 'KITCHEN',
        createdAt: updated.createdAt.toISOString(),
      },
      temporaryPassword: isGenerated ? plainPassword : null,
    });
  } catch (err) {
    console.error('Reset kitchen staff password failed:', err);
    res.status(500).json({ error: 'Unable to reset staff password.' });
  }
});

adminRouter.get('/tables', async (_req, res) => {
  try {
    const tables = await db
      .select()
      .from(restaurantTables)
      .orderBy(asc(restaurantTables.tableNumber));
    res.json({ tables });
  } catch (err) {
    console.error('Admin load tables failed:', err);
    res.status(500).json({ error: 'Unable to load dining tables.' });
  }
});

adminRouter.post('/tables', async (req, res) => {
  try {
    const parsed = tableSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid table input' });
      return;
    }

    const [created] = await db
      .insert(restaurantTables)
      .values(parsed.data)
      .returning();

    res.status(201).json({ table: created });
  } catch (err) {
    console.error('Create table failed:', err);
    res.status(500).json({ error: 'Unable to create table. Table number must be unique.' });
  }
});

adminRouter.patch('/tables/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid table ID.' });
      return;
    }

    const parsed = tableSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid table update' });
      return;
    }

    const [updated] = await db
      .update(restaurantTables)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(restaurantTables.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }

    res.json({ table: updated });
  } catch (err) {
    console.error('Update table failed:', err);
    res.status(500).json({ error: 'Unable to update table.' });
  }
});

adminRouter.delete('/tables/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid table ID.' });
      return;
    }

    const deleted = await db
      .delete(restaurantTables)
      .where(eq(restaurantTables.id, id))
      .returning({ id: restaurantTables.id });

    if (!deleted[0]) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }

    res.json({ ok: true, id });
  } catch (err) {
    console.error('Delete table failed:', err);
    res.status(400).json({
      error: 'Cannot delete a table that has active or historical reservations. Mark it unavailable instead.',
    });
  }
});

// Keep gte referenced if needed
void gte;
