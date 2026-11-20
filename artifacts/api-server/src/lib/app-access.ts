import type { Request } from 'express';
import { authAccess, authUser, db } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { getSessionUser } from '../middlewares/auth';
import { appPermissions } from './app-permissions';
import { grantConfiguredOwner } from './owner-bootstrap';

export class AppError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function verifiedAppAccess(req: Request) {
  const sessionUser = getSessionUser(req);
  if (!sessionUser?.emailVerified) throw new AppError(401, 'Sign in to continue.');
  const [user] = await db.select().from(authUser).where(eq(authUser.id, sessionUser.id)).limit(1);
  if (!user?.emailVerified) throw new AppError(401, 'Verify your account to continue.');
  await grantConfiguredOwner(user);
  // Fetch roles fresh from a server-only table, never cached session claims.
  const [access] = await db.select().from(authAccess).where(eq(authAccess.userId, user.id)).limit(1);
  return { userId: user.id, access: appPermissions({ roles: access?.roles ?? [] }) };
}
