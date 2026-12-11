import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../db/index.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { authBootstrap, roles, users } from '../../db/schema.ts';
import {
  hashPassword,
  rateLimit,
  signSessionToken,
  verifyPassword,
} from '../../lib/security.ts';
import type { AuthUser, UserRoleName } from '../../shared/types.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  adminClaimSchema,
  adminPasscodeSchema,
  changePasswordSchema,
  loginSchema,
  profileUpdateSchema,
  registerSchema,
} from '../validators.ts';

export const authRouter = Router();

function serializeUser(row: {
  id: number;
  uid: string | null;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt: Date;
  roleName: string;
}): AuthUser {
  return {
    id: row.id,
    uid: row.uid,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    address: row.address || '',
    role: row.roleName as UserRoleName,
    isActive: row.isActive,
    mustChangePassword: Boolean(row.mustChangePassword),
    createdAt: row.createdAt.toISOString(),
  };
}

authRouter.get('/bootstrap-status', async (_req, res) => {
  try {
    await ensureSeeded();
    const envPasscodeEnabled = Boolean(process.env['ADMIN_PASSCODE']?.trim());
    const claimed = await db.select({ id: authBootstrap.id }).from(authBootstrap).limit(1);
    res.json({
      envPasscodeEnabled,
      firstRunClaimed: claimed.length > 0,
    });
  } catch (err) {
    console.error('Failed to read auth bootstrap status:', err);
    res.status(500).json({ error: 'Unable to check portal configuration.' });
  }
});

authRouter.post('/claim-admin', rateLimit(10, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    if (process.env['ADMIN_PASSCODE']?.trim()) {
      res.status(403).json({
        error: 'Admin passcode is configured by the server environment. Use passcode sign-in.',
      });
      return;
    }

    const parsed = adminClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const passwordHash = hashPassword(parsed.data.password);

    const outcome = await db.transaction(async (tx) => {
      const existingClaim = await tx.select().from(authBootstrap).limit(1);
      if (existingClaim.length > 0) {
        return { kind: 'ALREADY_CLAIMED' as const };
      }

      const [adminRole] = await tx
        .select()
        .from(roles)
        .where(eq(roles.name, 'ADMIN'))
        .limit(1);

      const existingAdmins = await tx
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(eq(users.roleId, adminRole.id));

      const mismatchAdmin = existingAdmins.find((a) => a.email !== email);
      if (mismatchAdmin) {
        return { kind: 'DUPLICATE_ADMIN' as const };
      }

      await tx.insert(authBootstrap).values({
        id: 1,
        adminPasswordHash: passwordHash,
        claimedByEmail: email,
      });

      const [existingUser] = await tx
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      let userId: number;
      if (existingUser) {
        await tx
          .update(users)
          .set({
            name: parsed.data.name,
            passwordHash,
            roleId: adminRole.id,
            isActive: true,
            mustChangePassword: false,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existingUser.id));
        userId = existingUser.id;
      } else {
        const inserted = await tx
          .insert(users)
          .values({
            name: parsed.data.name,
            email,
            passwordHash,
            roleId: adminRole.id,
            isActive: true,
            mustChangePassword: false,
          })
          .returning({ id: users.id });
        userId = inserted[0].id;
      }

      const [fullRow] = await tx
        .select({
          id: users.id,
          uid: users.uid,
          name: users.name,
          email: users.email,
          phone: users.phone,
          address: users.address,
          isActive: users.isActive,
          mustChangePassword: users.mustChangePassword,
          createdAt: users.createdAt,
          roleName: roles.name,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(users.id, userId))
        .limit(1);

      return { kind: 'OK' as const, user: fullRow };
    });

    if (outcome.kind === 'ALREADY_CLAIMED') {
      res.status(409).json({
        error: 'Admin access has already been claimed. Sign in with your admin email and password.',
      });
      return;
    }

    if (outcome.kind === 'DUPLICATE_ADMIN') {
      res.status(409).json({
        error:
          'A primary administrator account already exists for this workspace. Sign in via authorized Google Sign-In or enter the primary administrator email to claim its local password.',
      });
      return;
    }

    const dto = serializeUser(outcome.user);
    const token = signSessionToken({ userId: dto.id, email: dto.email, role: dto.role });
    res.status(201).json({ user: dto, token });
  } catch (err) {
    console.error('Claim admin failed:', err);
    res.status(500).json({ error: 'Unable to complete admin setup.' });
  }
});

authRouter.post('/admin-passcode', rateLimit(10, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const configured = process.env['ADMIN_PASSCODE']?.trim();
    if (!configured) {
      res.status(400).json({ error: 'Server admin passcode is not configured.' });
      return;
    }

    const parsed = adminPasscodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const expectedBuf = Buffer.from(configured, 'utf8');
    const providedBuf = Buffer.from(parsed.data.passcode, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }

    const [adminRow] = await db
      .select({
        id: users.id,
        uid: users.uid,
        name: users.name,
        email: users.email,
        phone: users.phone,
        address: users.address,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(roles.name, 'ADMIN'))
      .limit(1);

    if (!adminRow) {
      res.status(404).json({ error: 'No admin account provisioned.' });
      return;
    }

    const dto = serializeUser(adminRow);
    const token = signSessionToken({ userId: dto.id, email: dto.email, role: dto.role });
    res.json({ user: dto, token });
  } catch (err) {
    console.error('Admin passcode login failed:', err);
    res.status(500).json({ error: 'Unable to verify passcode.' });
  }
});

// Public registration ALWAYS assigns CUSTOMER role
authRouter.post('/register', rateLimit(15, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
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

    const [customerRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'CUSTOMER'))
      .limit(1);

    const passwordHash = hashPassword(parsed.data.password);
    const inserted = await db
      .insert(users)
      .values({
        name: parsed.data.name,
        email,
        passwordHash,
        phone: parsed.data.phone,
        address: parsed.data.address,
        roleId: customerRole.id,
        isActive: true,
      })
      .returning();

    const dto = serializeUser({
      ...inserted[0],
      roleName: 'CUSTOMER',
    });
    const token = signSessionToken({ userId: dto.id, email: dto.email, role: dto.role });
    res.status(201).json({ user: dto, token });
  } catch (err) {
    console.error('Customer registration failed:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/login', rateLimit(20, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        name: users.name,
        email: users.email,
        passwordHash: users.passwordHash,
        phone: users.phone,
        address: users.address,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
        roleName: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.email, email))
      .limit(1);

    const row = rows[0];
    if (!row || !row.passwordHash || !verifyPassword(parsed.data.password, row.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!row.isActive) {
      res.status(403).json({ error: 'This account has been disabled by an administrator.' });
      return;
    }

    const dto = serializeUser(row);
    const token = signSessionToken({ userId: dto.id, email: dto.email, role: dto.role });
    res.json({ user: dto, token });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Unable to sign in. Please try again.' });
  }
});

authRouter.post('/logout', (_req, res) => {
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.currentUser });
});

authRouter.post('/change-password', requireAuth, rateLimit(10, 60_000), async (req: AuthRequest, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password update.' });
      return;
    }

    const [row] = await db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.id, req.currentUser!.id))
      .limit(1);

    if (!row || !row.passwordHash) {
      res.status(400).json({
        error: 'This account uses Google Sign-In and does not have a local password to rotate.',
      });
      return;
    }

    if (!verifyPassword(parsed.data.currentPassword, row.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({
        passwordHash: nextHash,
        mustChangePassword: false,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.currentUser!.id));

    res.json({
      ok: true,
      user: {
        ...req.currentUser!,
        mustChangePassword: false,
      },
    });
  } catch (err) {
    console.error('Change password failed:', err);
    res.status(500).json({ error: 'Unable to update password right now.' });
  }
});

authRouter.patch('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
      return;
    }

    const updated = await db
      .update(users)
      .set({
        name: parsed.data.name,
        phone: parsed.data.phone,
        address: parsed.data.address,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.currentUser!.id))
      .returning();

    const row = updated[0];
    res.json({
      user: {
        ...req.currentUser!,
        name: row.name,
        phone: row.phone || '',
        address: row.address || '',
      },
    });
  } catch (err) {
    console.error('Profile update failed:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});
