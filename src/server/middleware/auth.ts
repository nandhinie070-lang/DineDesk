import { eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../../db/index.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { roles, users } from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { verifySessionToken } from '../../lib/security.ts';
import type { AuthUser, UserRoleName } from '../../shared/types.ts';

export interface AuthRequest extends Request {
  currentUser?: AuthUser;
}

const OWNER_ADMIN_EMAIL = 'nandhinie070@gmail.com';

async function findUserById(id: number): Promise<AuthUser | null> {
  const rows = await db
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
    .where(eq(users.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    uid: row.uid,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    address: row.address || '',
    role: row.roleName as UserRoleName,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    createdAt: row.createdAt.toISOString(),
  };
}

async function upsertFirebaseUser(
  uid: string,
  email: string,
  displayName: string,
): Promise<AuthUser | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const allRoles = await db.select().from(roles);
  const roleByName = new Map(allRoles.map((r) => [r.name, r.id]));

  const existingByUid = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (existingByUid[0]) {
    return findUserById(existingByUid[0].id);
  }

  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existingByEmail[0]) {
    await db
      .update(users)
      .set({
        uid,
        name: existingByEmail[0].name || displayName,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existingByEmail[0].id));
    return findUserById(existingByEmail[0].id);
  }

  const assignedRole =
    normalizedEmail === OWNER_ADMIN_EMAIL
      ? roleByName.get('ADMIN')!
      : roleByName.get('CUSTOMER')!;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      name: displayName || normalizedEmail.split('@')[0] || 'Guest',
      roleId: assignedRole,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        updatedAt: new Date(),
      },
    })
    .returning({ id: users.id });

  return findUserById(inserted[0].id);
}

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  // 1. Check signed DineDesk session token first
  if (token.startsWith('dd.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    return findUserById(payload.userId);
  }

  // 2. Otherwise verify Firebase ID token
  const decoded = await adminAuth.verifyIdToken(token);
  const email = decoded.email;
  if (!email) return null;
  return upsertFirebaseUser(
    decoded.uid,
    email,
    decoded.name || email.split('@')[0] || 'DineDesk Guest',
  );
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await ensureSeeded();
  } catch (err) {
    console.error('Database initialization failed:', err);
    res.status(503).json({ error: 'Database is currently unavailable.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'This account has been deactivated. Contact an administrator.' });
      return;
    }

    const fullPath = `${req.baseUrl}${req.path}`;
    const allowedWhilePasswordReset =
      fullPath === '/api/auth/me' && req.method === 'GET' ||
      fullPath === '/api/auth/change-password' ||
      fullPath === '/api/auth/logout';

    if (user.mustChangePassword && !allowedWhilePasswordReset) {
      res.status(403).json({
        error: 'Password update required on first login before accessing DineDesk operations.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
      return;
    }

    req.currentUser = user;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        await ensureSeeded();
        const user = await resolveUserFromToken(token);
        if (user && user.isActive) {
          req.currentUser = user;
        }
      } catch {
        // Ignore invalid optional token on public endpoints
      }
    }
  }
  next();
};

export const requireRole = (...allowedRoles: UserRoleName[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.currentUser.role)) {
      res.status(403).json({
        error: 'Access denied. You do not have permission for this operation.',
      });
      return;
    }
    next();
  };
};
