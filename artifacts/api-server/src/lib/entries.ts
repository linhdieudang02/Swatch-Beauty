import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod/v4';
import { db, entriesTable as entries, entryUploadsTable as uploads } from '@workspace/db';
import type { MemberEntryInput } from '@workspace/api-zod';
import { canReadEntry, entryAudience, type Audience, type Visibility } from './entry-privacy';

export class EntryError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const text = z.string().max(2000);
const asset = z.string().max(2000).refine(value => !value.startsWith('data:'), 'Upload files before saving.');
const tags = text.array().max(50);
const visibility = z.enum(['public', 'friends', 'private']);
const pin = z.object({
  id: z.string().max(200).optional(),
  kind: z.enum(['image', 'product', 'note', 'look', 'link']),
  title: text.optional(), description: text.optional(), siteName: text.optional(),
  img: asset.optional(), productId: text.optional(), lookId: text.optional(),
  text: text.optional(), caption: text.optional(), link: asset.optional(),
  tone: z.enum(['blush', 'butter', 'sage', 'espresso', 'ivory']).optional(),
  tall: z.number().min(0.1).max(10).optional(), visibility: visibility.optional(),
}).strict();
const contentSchemas = {
  look: z.object({ title: text.min(1), img: asset, desc: text, occasion: text, tags, productIds: text.array().max(100), tutorialPath: asset.optional() }).strict(),
  board: z.object({ title: text.min(1), desc: text, cover: asset, tags, pins: pin.array().max(500) }).strict(),
  pin,
  shelf: z.object({ productId: z.string().min(1).max(200), status: z.enum(['owned', 'wishlist', 'holygrail', 'empty']) }).strict(),
};

export function entryMediaPaths(value: unknown): string[] {
  const paths = new Set<string>();
  function scan(item: unknown) {
    if (typeof item === 'string') {
      const match = item.match(/(?:^|\/)(objects\/uploads\/[a-zA-Z0-9-]+)$/);
      if (match) paths.add(`/${match[1]}`);
    } else if (Array.isArray(item)) item.forEach(scan);
    else if (item && typeof item === 'object') Object.values(item).forEach(scan);
  }
  scan(value);
  return [...paths];
}

function response(row: typeof entries.$inferSelect, audience: Audience) {
  const content = { ...row.content };
  if (row.kind === 'board' && Array.isArray(content.pins)) {
    content.pins = content.pins.filter(p => canReadEntry(row.ownerId, (p as { visibility?: Visibility }).visibility ?? row.visibility, audience));
  }
  return { ...row, content, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

export async function listEntries(viewerId?: string) {
  const audience = await entryAudience(viewerId);
  const rows = await db.select().from(entries).orderBy(desc(entries.createdAt)).limit(2000);
  return rows.filter(row => canReadEntry(row.ownerId, row.visibility, audience)).map(row => response(row, audience));
}

export async function getEntry(id: string, viewerId?: string) {
  const [row] = await db.select().from(entries).where(eq(entries.id, id));
  const audience = await entryAudience(viewerId);
  if (!row || !canReadEntry(row.ownerId, row.visibility, audience)) throw new EntryError(404, 'Entry not found.');
  return response(row, audience);
}

export async function saveEntry(ownerId: string, input: MemberEntryInput) {
  const parsed = contentSchemas[input.kind].safeParse(input.content);
  if (!parsed.success) throw new EntryError(400, 'Check the entry fields and upload any files before saving.');
  const content = parsed.data as Record<string, unknown>;
  if (input.kind === 'look' && content.tutorialPath && !/^\/objects\/uploads\/[a-zA-Z0-9-]+$/.test(String(content.tutorialPath)))
    throw new EntryError(400, 'Upload the tutorial video before attaching it.');
  const paths = entryMediaPaths(content);
  if (paths.length) {
    const owned = await db.select().from(uploads).where(and(eq(uploads.ownerId, ownerId), eq(uploads.state, 'complete'), inArray(uploads.objectPath, paths)));
    if (new Set(owned.map(upload => upload.objectPath)).size !== paths.length)
      throw new EntryError(400, 'Only verified files uploaded by this account can be attached.');
    if (input.kind === 'look' && content.tutorialPath) {
      const tutorial = owned.find(upload => upload.objectPath === content.tutorialPath);
      if (!tutorial?.contentType.startsWith('video/')) throw new EntryError(400, 'Choose a video for the tutorial.');
    }
  }
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.id}))`);
    const [current] = await tx.select().from(entries).where(eq(entries.id, input.id)).for('update');
    if (current && current.ownerId !== ownerId) throw new EntryError(403, 'You can only change your own entries.');
    if (current && current.kind !== input.kind) throw new EntryError(400, 'An entry type cannot be changed.');
    if (current && current.version !== input.version) throw new EntryError(409, 'This entry changed. Refresh before saving.');
    const now = new Date();
    const [row] = current
      ? await tx.update(entries).set({ content, visibility: input.visibility, version: current.version + 1, updatedAt: now }).where(eq(entries.id, input.id)).returning()
      : await tx.insert(entries).values({ id: input.id, ownerId, kind: input.kind, visibility: input.visibility, content }).returning();
    return response(row!, { viewerId: ownerId, friends: new Set(), blocked: new Set() });
  });
}

export async function deleteEntry(id: string, ownerId: string) {
  const [row] = await db.select().from(entries).where(eq(entries.id, id));
  if (!row) throw new EntryError(404, 'Entry not found.');
  if (row.ownerId !== ownerId) throw new EntryError(403, 'You can only delete your own entries.');
  await db.delete(entries).where(and(eq(entries.id, id), eq(entries.ownerId, ownerId)));
}

export async function canReadEntryMedia(objectPath: string, viewerId?: string) {
  const [upload] = await db.select().from(uploads).where(eq(uploads.objectPath, objectPath));
  if (!upload || upload.state !== 'complete') return false;
  if (upload.ownerId === viewerId) return true;
  const audience = await entryAudience(viewerId);
  const rows = await db.select().from(entries).where(eq(entries.ownerId, upload.ownerId));
  return rows.some(row => canReadEntry(row.ownerId, row.visibility, audience) && entryMediaPaths(response(row, audience).content).includes(objectPath));
}
