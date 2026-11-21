import { clerkClient, getAuth as getClerkAuth } from '@clerk/express';
import type { Request } from 'express';
import { eq, sql } from 'drizzle-orm';
import { authAccess, authUser, db } from '@workspace/db';
import { appPermissions } from './app-permissions';
import { grantConfiguredOwner } from './owner-bootstrap';

export class AppError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type ClerkUser = Awaited<ReturnType<typeof clerkClient.users.getUser>>;

async function syncClerkAccount(user: ClerkUser) {
  const primary = user.primaryEmailAddress;
  if (!primary?.emailAddress || primary.verification?.status !== 'verified') {
    throw new AppError(401, 'Verify your primary email address to continue.');
  }
  const email = primary.emailAddress.trim().toLowerCase();
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Beauty lover';
  const image = user.imageUrl || null;
  const initialRoles = appPermissions(user.publicMetadata as Record<string, unknown>).roles;

  await db.transaction(async tx => {
    const [byId] = await tx.select().from(authUser).where(eq(authUser.id, user.id)).limit(1);
    const [byEmail] = await tx.select().from(authUser)
      .where(sql`lower(${authUser.email}) = ${email}`).limit(1);
    if (byEmail && byEmail.id !== user.id) {
      throw new AppError(409, 'This Clerk account conflicts with existing Swatch account data. Contact support before signing in.');
    }

    if (byId) {
      await tx.update(authUser).set({
        name, email, emailVerified: true, image, updatedAt: new Date(),
      }).where(eq(authUser.id, user.id));
    } else {
      await tx.insert(authUser).values({
        id: user.id, name, email, emailVerified: true, image,
      });
    }
    // A migrated account keeps its server-managed role row; new Clerk accounts
    // may only receive roles present in Clerk's server-owned public metadata.
    await tx.insert(authAccess).values({ userId: user.id, roles: initialRoles }).onConflictDoNothing();
  });

  const [account] = await db.select().from(authUser).where(eq(authUser.id, user.id)).limit(1);
  if (!account) throw new AppError(503, 'Your account could not be prepared. Please retry.');
  return account;
}

export async function verifiedAppAccess(req: Request) {
  const userId = getClerkAuth(req).userId;
  if (!userId) throw new AppError(401, 'Sign in to continue.');
  const clerkUser = await clerkClient.users.getUser(userId);
  const account = await syncClerkAccount(clerkUser);
  await grantConfiguredOwner(account);

  const [access] = await db.select().from(authAccess).where(eq(authAccess.userId, userId)).limit(1);
  return { userId, access: appPermissions({ roles: access?.roles ?? [] }) };
}
