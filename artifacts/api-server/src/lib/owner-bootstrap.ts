import { createHash } from 'node:crypto';
import { clerkClient } from '@clerk/express';
import { eq, sql } from 'drizzle-orm';
import { db, appRoleBootstrapTable as grants } from '@workspace/db';
import { logger } from './logger';

type ClerkUser = Awaited<ReturnType<typeof clerkClient.users.getUser>>;
type UserClient = Pick<typeof clerkClient.users, 'updateUserMetadata'>;
export const verifiedOwnerEmail = (user: Pick<ClerkUser, 'emailAddresses'>, configuredEmail: string) =>
  !!configuredEmail && user.emailAddresses.some(e =>
    e.emailAddress.toLowerCase() === configuredEmail.trim().toLowerCase() && e.verification?.status === 'verified');

export async function grantConfiguredOwner(
  user: ClerkUser,
  configuredEmail = process.env.SWATCH_ADMIN_EMAIL ?? '',
  client: UserClient = clerkClient.users,
): Promise<ClerkUser> {
  if (!verifiedOwnerEmail(user, configuredEmail)) return user;
  const key = createHash('sha256').update(`owner:${configuredEmail.trim().toLowerCase()}`).digest('hex');
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(734928161)`);
    const [previous] = await tx.select().from(grants).where(eq(grants.key, key)).limit(1);
    // A completed one-time grant is never repeated, even after revocation or
    // account recreation. An email allowlist is not a permanent bypass.
    if (previous) return user;
    const currentRoles = Array.isArray(user.publicMetadata.roles)
      ? user.publicMetadata.roles.filter((r): r is string => typeof r === 'string') : [];
    const updated = await client.updateUserMetadata(user.id, { publicMetadata: {
      ...user.publicMetadata, roles: [...new Set([...currentRoles, 'admin', 'developer'])],
    } });
    await tx.insert(grants).values({ key, userId: user.id });
    logger.info('Configured account received initial Swatch admin and developer permissions');
    return updated;
  });
}

export async function bootstrapConfiguredOwner() {
  const email = process.env.SWATCH_ADMIN_EMAIL?.trim();
  if (!email) return;
  const result = await clerkClient.users.getUserList({ emailAddress: [email] });
  const user = result.data.find(u => verifiedOwnerEmail(u, email));
  if (user) await grantConfiguredOwner(user, email);
  else logger.info('Configured administrator has not completed verified sign-in; initial permissions will be assigned after sign-in');
}
