import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../db/index.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { reservations, restaurantTables } from '../../db/schema.ts';
import { rateLimit } from '../../lib/security.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { createReservationSchema, reservationStatusSchema } from '../validators.ts';

export const reservationRouter = Router();

reservationRouter.get('/tables', async (req, res) => {
  try {
    await ensureSeeded();
    const date = String(req.query['date'] || '').trim();
    const timeSlot = String(req.query['timeSlot'] || '').trim();
    const partySize = Number(req.query['partySize'] || 0);

    const tables = await db
      .select()
      .from(restaurantTables)
      .orderBy(asc(restaurantTables.tableNumber));

    let bookedTableIds = new Set<number>();
    if (date && timeSlot) {
      const activeBookings = await db
        .select({ tableId: reservations.tableId })
        .from(reservations)
        .where(
          and(
            eq(reservations.reservationDate, date),
            eq(reservations.timeSlot, timeSlot),
            inArray(reservations.status, ['PENDING', 'CONFIRMED']),
          ),
        );
      bookedTableIds = new Set(activeBookings.map((b) => b.tableId));
    }

    res.json({
      tables: tables.map((t) => ({
        id: t.id,
        tableNumber: t.tableNumber,
        name: t.name,
        capacity: t.capacity,
        locationArea: t.locationArea,
        isAvailable:
          t.isAvailable &&
          !bookedTableIds.has(t.id) &&
          (partySize > 0 ? t.capacity >= partySize : true),
        isBookedForSlot: bookedTableIds.has(t.id),
      })),
    });
  } catch (err) {
    console.error('Failed to list tables:', err);
    res.status(500).json({ error: 'Unable to load dining tables.' });
  }
});

reservationRouter.get(
  '/reservations',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const isStaff = req.currentUser!.role === 'ADMIN';
    const baseQuery = db
      .select({
        id: reservations.id,
        reservationCode: reservations.reservationCode,
        userId: reservations.userId,
        tableId: reservations.tableId,
        tableNumber: restaurantTables.tableNumber,
        tableName: restaurantTables.name,
        tableCapacity: restaurantTables.capacity,
        locationArea: restaurantTables.locationArea,
        customerName: reservations.customerName,
        customerEmail: reservations.customerEmail,
        customerPhone: reservations.customerPhone,
        reservationDate: reservations.reservationDate,
        timeSlot: reservations.timeSlot,
        partySize: reservations.partySize,
        status: reservations.status,
        specialRequests: reservations.specialRequests,
        createdAt: reservations.createdAt,
      })
      .from(reservations)
      .innerJoin(restaurantTables, eq(reservations.tableId, restaurantTables.id));

    const rows = isStaff
      ? await baseQuery.orderBy(desc(reservations.reservationDate), asc(reservations.timeSlot))
      : await baseQuery
          .where(eq(reservations.userId, req.currentUser!.id))
          .orderBy(desc(reservations.createdAt));

    res.json({
      reservations: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Failed to load reservations:', err);
    res.status(500).json({ error: 'Unable to load reservations.' });
  }
});

reservationRouter.post(
  '/reservations',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  rateLimit(15, 60_000),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const parsed = createReservationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reservation' });
        return;
      }

      const input = parsed.data;
      const todayStr = new Date().toISOString().slice(0, 10);
      if (input.reservationDate < todayStr) {
        res.status(400).json({ error: 'Reservation date cannot be in the past.' });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [table] = await tx
          .select()
          .from(restaurantTables)
          .where(eq(restaurantTables.id, input.tableId))
          .limit(1);

        if (!table || !table.isAvailable) {
          throw Object.assign(new Error('Selected table is currently unavailable.'), {
            statusCode: 400,
          });
        }
        if (input.partySize > table.capacity) {
          throw Object.assign(
            new Error(
              `${table.name} seats up to ${table.capacity} guests. Choose a larger table.`,
            ),
            { statusCode: 400 },
          );
        }

        const conflicts = await tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(
            and(
              eq(reservations.tableId, input.tableId),
              eq(reservations.reservationDate, input.reservationDate),
              eq(reservations.timeSlot, input.timeSlot),
              inArray(reservations.status, ['PENDING', 'CONFIRMED']),
            ),
          )
          .limit(1);

        if (conflicts.length > 0) {
          throw Object.assign(
            new Error('This table is already booked for that date and time slot.'),
            { statusCode: 409 },
          );
        }

        const code = `RES-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const [row] = await tx
          .insert(reservations)
          .values({
            reservationCode: code,
            userId: req.currentUser!.id,
            tableId: input.tableId,
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            customerPhone: input.customerPhone,
            reservationDate: input.reservationDate,
            timeSlot: input.timeSlot,
            partySize: input.partySize,
            status: 'PENDING',
            specialRequests: input.specialRequests,
          })
          .returning();

        return {
          ...row,
          tableNumber: table.tableNumber,
          tableName: table.name,
          tableCapacity: table.capacity,
          locationArea: table.locationArea,
          createdAt: row.createdAt.toISOString(),
        };
      });

      res.status(201).json({ reservation: created });
    } catch (err: unknown) {
      // Catch unique index violation from concurrent booking race
      const pgCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (pgCode === '23505') {
        res.status(409).json({
          error: 'This table was just reserved for that time slot. Please choose another table or time.',
        });
        return;
      }
      const status =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode: number }).statusCode)
          : 500;
      const message =
        status < 500 && err instanceof Error ? err.message : 'Unable to create reservation.';
      if (status >= 500) console.error('Create reservation failed:', err);
      res.status(status).json({ error: message });
    }
  },
);

reservationRouter.post(
  '/reservations/:id/cancel',
  requireAuth,
  requireRole('CUSTOMER', 'ADMIN'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid reservation ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }

    if (req.currentUser!.role === 'CUSTOMER' && existing.userId !== req.currentUser!.id) {
      res.status(403).json({ error: 'You cannot cancel another guest’s reservation.' });
      return;
    }

    if (!['PENDING', 'CONFIRMED'].includes(existing.status)) {
      res.status(400).json({ error: 'Only pending or confirmed reservations can be cancelled.' });
      return;
    }

    const [updated] = await db
      .update(reservations)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(reservations.id, id))
      .returning();

    res.json({ reservation: { ...updated, createdAt: updated.createdAt.toISOString() } });
  } catch (err) {
    console.error('Cancel reservation failed:', err);
    res.status(500).json({ error: 'Unable to cancel reservation.' });
  }
});

reservationRouter.patch(
  '/reservations/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid reservation ID.' });
        return;
      }

      const parsed = reservationStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid reservation status.' });
        return;
      }

      const [updated] = await db
        .update(reservations)
        .set({ status: parsed.data.status, updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Reservation not found.' });
        return;
      }

      res.json({ reservation: { ...updated, createdAt: updated.createdAt.toISOString() } });
    } catch (err) {
      console.error('Update reservation status failed:', err);
      res.status(500).json({ error: 'Unable to update reservation status.' });
    }
  },
);
