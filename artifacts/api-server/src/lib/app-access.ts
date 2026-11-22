import { clerkClient } from '@clerk/express';
import { getAuth } from '../middlewares/clerk-auth';
import type { Request } from 'express';
import { eq, sql } from 'drizzle-orm';
import { authAccess, authUser, db } from '@workspace/db';
import { appPermissions } from './app-permissions';
import { canBindLegacyOwner, grantConfiguredOwner } from './owner-bootstrap';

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
      // Only the explicitly configured owner may reclaim a legacy non-Clerk
      // identity through a verified primary email. No content or IDs are moved.
      if (canBindLegacyOwner(
        byEmail.id, { email, emailVerified: true }, process.env.SWATCH_ADMIN_EMAIL ?? '',
      )) {
        await tx.update(authUser).set({ emailVerified: true, updatedAt: new Date() }).where(eq(authUser.id, byEmail.id));
        return;
      }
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

  const [account] = await db.select().from(authUser).where(
    sql`lower(${authUser.email}) = ${email}`,
  ).limit(1);
  if (!account) throw new AppError(503, 'Your account could not be prepared. Please retry.');
  return account;
}

export async function verifiedAppAccess(req: Request) {
  const userId = getAuth(req).userId;
  if (!userId) throw new AppError(401, 'Sign in to continue.');
  const clerkUser = await clerkClient.users.getUser(userId);
  const account = await syncClerkAccount(clerkUser);
  await grantConfiguredOwner(account);

  const [access] = await db.select().from(authAccess).where(eq(authAccess.userId, account.id)).limit(1);
  // Authorization and audit records must use the canonical application account,
  // including when the configured owner is bound to a legacy identity.
  return { userId: account.id, access: appPermissions({ roles: access?.roles ?? [] }) };
}
