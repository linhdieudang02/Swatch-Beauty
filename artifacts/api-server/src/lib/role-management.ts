import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { appRoleAudit, authAccess, authUser, db } from '@workspace/db';
import type { MemberRoleUpdate } from '@workspace/api-zod';
import { AppError } from './app-access';
import { appPermissions } from './app-permissions';

export const ROLE_CHANGE_LOCK = 734928161; // Shared with the one-time owner grant.
const sameRoles = (left: string[], right: string[]) =>
  JSON.stringify([...new Set(left)].sort()) === JSON.stringify([...new Set(right)].sort());

// Only accounts whose primary email has been verified and synced by the server
// are eligible. No identity-provider/browser metadata is accepted by this API.
export async function listRoleMembers(actorId: string, query = '', offset = 0) {
  const literalQuery = query.trim().replace(/[\\%_]/g, '\\$&');
  const rows = await db.select({
    id: authUser.id, name: authUser.name, email: authUser.email, roles: authAccess.roles,
  }).from(authUser).leftJoin(authAccess, eq(authAccess.userId, authUser.id))
    .where(and(eq(authUser.emailVerified, true), literalQuery ? or(
      ilike(authUser.name, `%${literalQuery}%`),
      ilike(authUser.email, `%${literalQuery}%`),
      eq(authUser.id, query.trim()),
    ) : undefined))
    .orderBy(asc(authUser.name), asc(authUser.id)).limit(26).offset(offset);
  return {
    actorId,
    members: rows.slice(0, 25).map(row => ({ ...row, roles: row.roles ?? [] })),
    hasMore: rows.length > 25,
  };
}

export async function changeMemberRole(actorId: string, targetId: string, input: MemberRoleUpdate) {
  const reason = input.reason.trim();
  if (!reason || input.confirmed !== true || !['admin', 'catalog_reviewer'].includes(input.role)) {
    throw new AppError(400, 'Confirm the role change and give a reason.');
  }
  if (actorId === targetId && input.grant) throw new AppError(403, 'You cannot grant yourself roles.');

  return db.transaction(async tx => {
    // Serialize concurrent revocations AND recheck the actor after acquiring the
    // lock: a queued request must not retain permissions that were just revoked.
    await tx.execute(sql`select pg_advisory_xact_lock(${ROLE_CHANGE_LOCK})`);
    const [actor] = await tx.select({
      id: authUser.id, name: authUser.name, verified: authUser.emailVerified, roles: authAccess.roles,
    }).from(authUser).leftJoin(authAccess, eq(authAccess.userId, authUser.id))
      .where(eq(authUser.id, actorId)).limit(1);
    if (!actor?.verified || !appPermissions({ roles: actor.roles ?? [] }).canAdmin) {
      throw new AppError(403, 'Your account no longer has administrator access.');
    }
    const [target] = await tx.select().from(authUser).where(eq(authUser.id, targetId)).limit(1);
    if (!target?.emailVerified) throw new AppError(404, 'Verified member not found.');
    const [current] = await tx.select().from(authAccess).where(eq(authAccess.userId, targetId)).limit(1);
    const beforeRoles = current?.roles ?? [];
    if (!sameRoles(beforeRoles, input.expectedRoles)) {
      throw new AppError(409, 'This member’s roles changed. Refresh, review the latest roles, then confirm again.');
    }
    const afterRoles = input.grant
      ? [...new Set([...beforeRoles, input.role])]
      : beforeRoles.filter(role => role !== input.role);
    if (sameRoles(beforeRoles, afterRoles)) throw new AppError(409, 'This member already has that role state. Refresh before making another change.');

    if (!input.grant && input.role === 'admin') {
      // Keep an explicit verified admin, even if developers can also administer
      // the workspace. Developer is intentionally not assignable by this API.
      const others = await tx.select({ id: authUser.id }).from(authAccess)
        .innerJoin(authUser, eq(authUser.id, authAccess.userId))
        .where(and(eq(authUser.emailVerified, true),
          sql`${authAccess.roles} @> '["admin"]'::jsonb`,
          sql`${authUser.id} <> ${targetId}`)).limit(1);
      if (!others.length) throw new AppError(409, 'The last administrator cannot be removed. Grant another verified member admin access first.');
    }
    await tx.insert(authAccess).values({ userId: targetId, roles: afterRoles }).onConflictDoUpdate({
      target: authAccess.userId, set: { roles: afterRoles, updatedAt: new Date() },
    });
    await tx.insert(appRoleAudit).values({
      id: randomUUID(), actorId, actorName: actor.name, targetId, targetName: target.name,
      role: input.role, grant: input.grant, beforeRoles, afterRoles, reason,
    });
    return { id: target.id, name: target.name, email: target.email, roles: afterRoles };
  });
}

export async function listRoleHistory(offset = 0) {
  const rows = await db.select().from(appRoleAudit)
    .orderBy(desc(appRoleAudit.createdAt), desc(appRoleAudit.id)).limit(25).offset(offset);
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() }));
}
