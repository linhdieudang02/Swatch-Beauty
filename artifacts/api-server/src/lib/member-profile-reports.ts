import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import {
  db,
  memberProfileReportNotificationsTable as notifications,
  memberProfileReportsTable as reports,
  memberProfilesTable as profiles,
} from '@workspace/db';
import type { MemberProfileReportInput } from '@workspace/api-zod';

export type MemberProfileReportStatus = 'open' | 'resolved' | 'dismissed';

export class MemberProfileReportError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function submitMemberProfileReport(memberId: string, reporterId: string, input: MemberProfileReportInput) {
  if (memberId === reporterId) throw new MemberProfileReportError(400, 'You cannot report your own profile.');
  const details = input.details?.trim() ?? '';
  if (details.length > 1000) throw new MemberProfileReportError(400, 'Report details must be 1,000 characters or fewer.');

  return db.transaction(async tx => {
    // Lock by reporter so duplicate and hourly limits hold across server instances.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${reporterId}))`);
    const recent = await tx.select({ id: reports.id }).from(reports).where(and(
      eq(reports.reporterId, reporterId),
      gte(reports.createdAt, new Date(Date.now() - 3_600_000)),
    ));
    if (recent.length >= 10) throw new MemberProfileReportError(429, 'You have sent several reports. Please try again in an hour.');
    const [duplicate] = await tx.select({ id: reports.id }).from(reports).where(and(
      eq(reports.memberId, memberId),
      eq(reports.reporterId, reporterId),
      eq(reports.status, 'open'),
    )).limit(1);
    if (duplicate) throw new MemberProfileReportError(409, 'You have already reported this profile.');

    const [row] = await tx.insert(reports).values({
      id: randomUUID(), memberId, reporterId, reason: input.reason, details,
    }).returning();
    await tx.insert(notifications).values({ reportId: row!.id });
    return { id: row!.id, status: row!.status as MemberProfileReportStatus };
  });
}

export async function listMemberProfileReports(status: MemberProfileReportStatus) {
  const rows = await db.select().from(reports).where(eq(reports.status, status))
    .orderBy(desc(reports.createdAt)).limit(100);
  const memberIds = [...new Set(rows.map(row => row.memberId))];
  const members = memberIds.length
    ? await db.select({ id: profiles.id, name: profiles.name, handle: profiles.handle, avatar: profiles.avatar })
      .from(profiles).where(inArray(profiles.id, memberIds))
    : [];
  const memberById = new Map(members.map(member => [member.id, member]));
  return rows.map(row => {
    const member = memberById.get(row.memberId);
    return {
      id: row.id,
      status: row.status as MemberProfileReportStatus,
      memberId: row.memberId,
      memberName: member?.name ?? 'Swatch member',
      memberHandle: member?.handle ?? `member${row.memberId.slice(-8).toLowerCase()}`,
      memberAvatar: member?.avatar ?? '',
      reason: row.reason,
      details: row.details,
      createdAt: row.createdAt.toISOString(),
      ...(row.resolvedAt ? { resolvedAt: row.resolvedAt.toISOString() } : {}),
      resolutionNote: row.resolutionNote,
    };
  });
}

export async function listMyMemberProfileReports(reporterId: string) {
  const rows = await db.select({
    id: reports.id,
    status: reports.status,
    reason: reports.reason,
    details: reports.details,
    createdAt: reports.createdAt,
    resolvedAt: reports.resolvedAt,
    resolutionNote: reports.resolutionNote,
  }).from(reports)
    .where(eq(reports.reporterId, reporterId))
    .orderBy(desc(reports.createdAt))
    .limit(100);
  return rows.map(row => ({
    id: row.id,
    status: row.status as MemberProfileReportStatus,
    reason: row.reason,
    details: row.details,
    createdAt: row.createdAt.toISOString(),
    ...(row.resolvedAt ? { resolvedAt: row.resolvedAt.toISOString() } : {}),
    resolutionNote: row.resolutionNote,
  }));
}

export async function withdrawMyMemberProfileReport(id: string, reporterId: string) {
  return db.transaction(async tx => {
    // Use the same lock as review decisions so withdrawal cannot race a decision.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const [current] = await tx.select().from(reports).where(eq(reports.id, id)).limit(1).for('update');
    if (!current || current.reporterId !== reporterId) {
      throw new MemberProfileReportError(404, 'Report not found.');
    }
    if (current.status !== 'open') {
      throw new MemberProfileReportError(409, 'This report was already reviewed.');
    }
    const [withdrawn] = await tx.delete(reports).where(and(
      eq(reports.id, id),
      eq(reports.reporterId, reporterId),
      eq(reports.status, 'open'),
    )).returning({ id: reports.id });
    if (!withdrawn) throw new MemberProfileReportError(409, 'This report was already reviewed.');
    return { id: withdrawn.id, withdrawn: true as const };
  });
}

export async function resolveMemberProfileReport(
  id: string,
  reviewerId: string,
  input: { status: 'resolved' | 'dismissed'; note: string },
) {
  const note = input.note.trim();
  if (!note) throw new MemberProfileReportError(400, 'Add a resolution note.');
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const [current] = await tx.select().from(reports).where(eq(reports.id, id)).limit(1).for('update');
    if (!current) throw new MemberProfileReportError(404, 'Report not found.');
    if (current.status !== 'open') throw new MemberProfileReportError(409, 'This report was already reviewed.');
    const [updated] = await tx.update(reports).set({
      status: input.status,
      reviewerId,
      resolvedAt: new Date(),
      resolutionNote: note,
    }).where(eq(reports.id, id)).returning();
    return { id: updated!.id, status: updated!.status as MemberProfileReportStatus };
  });
}
