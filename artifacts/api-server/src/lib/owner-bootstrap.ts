import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db, authUser, authAccess, appRoleBootstrapTable as grants } from '@workspace/db';
import { logger } from './logger';

type Account = Pick<typeof authUser.$inferSelect, 'id' | 'email' | 'emailVerified'>;
export const verifiedOwnerEmail = (user: Pick<Account, 'email' | 'emailVerified'>, configuredEmail: string) =>
  !!configuredEmail && user.emailVerified && user.email.toLowerCase() === configuredEmail.trim().toLowerCase();

export async function grantConfiguredOwner(
  user: Account,
  configuredEmail = process.env.SWATCH_ADMIN_EMAIL ?? '',
) {
  if (!verifiedOwnerEmail(user, configuredEmail)) return user;
  const key = createHash('sha256').update(`owner:${configuredEmail.trim().toLowerCase()}`).digest('hex');
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(734928161)`);
    const [previous] = await tx.select().from(grants).where(eq(grants.key, key)).limit(1);
    // Preserve the one-time grant ledger across providers; revocation stays final.
    if (previous) return;
    const [current] = await tx.select().from(authAccess).where(eq(authAccess.userId, user.id)).limit(1);
    const roles = [...new Set([...(current?.roles ?? []), 'admin', 'developer'])];
    await tx.insert(authAccess).values({ userId: user.id, roles }).onConflictDoUpdate({
      target: authAccess.userId, set: { roles, updatedAt: new Date() },
    });
    await tx.insert(grants).values({ key, userId: user.id });
    logger.info('Configured account received initial Swatch admin and developer permissions');
  });
  return user;
}

export async function bootstrapConfiguredOwner() {
  const email = process.env.SWATCH_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return;
  const [user] = await db.select().from(authUser).where(eq(authUser.email, email)).limit(1);
  if (user) await grantConfiguredOwner(user, email);
}
