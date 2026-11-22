import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import {
  db, pool, entriesTable, entryUploadsTable, memberProfilesTable, memberFollowsTable, memberBlocksTable,
} from '@workspace/db';
import { SaveEntryBody } from '@workspace/api-zod';
import { canReadEntryMedia, deleteEntry, getEntry, listEntries, saveEntry } from './entries';
import { deleteMemberReview, listMemberReviews, reportMemberReview, saveMemberReview } from './review-moderation';

const run = randomUUID();
const owner = `privacy-owner-${run}`;
const friend = `privacy-friend-${run}`;
const stranger = `privacy-stranger-${run}`;
const ids: string[] = [];
const uploadIds: string[] = [];
const profiles = [owner, friend, stranger];
const look = (id: string, visibility: 'public' | 'friends' | 'private', content = {}) => ({
  id, kind: 'look' as const, visibility,
  content: { title: 'QA look', img: '/img/m-berry.jpg', desc: '', occasion: 'Everyday', tags: [], productIds: [], ...content },
});

after(async () => {
  if (ids.length) await db.delete(entriesTable).where(inArray(entriesTable.id, ids));
  if (uploadIds.length) await db.delete(entryUploadsTable).where(inArray(entryUploadsTable.id, uploadIds));
  await deleteMemberReview(owner, 'rare-soft-pinch');
  await db.delete(memberProfilesTable).where(inArray(memberProfilesTable.id, profiles));
  await pool.end();
});

test('privacy is owner-only, mutual-friends-only or public and blocks override sharing', async () => {
  await db.insert(memberProfilesTable).values(profiles.map(id => ({ id, name: 'QA privacy member', handle: id, avatar: '' })));
  await db.insert(memberFollowsTable).values({ followerId: owner, followedId: friend });
  const privateId = `qa-private-${run}`, friendsId = `qa-friends-${run}`, publicId = `qa-public-${run}`;
  ids.push(privateId, friendsId, publicId);
  await saveEntry(owner, look(privateId, 'private'));
  await saveEntry(owner, look(friendsId, 'friends'));
  await saveEntry(owner, look(publicId, 'public'));
  assert((await listEntries(owner)).some(entry => entry.id === privateId));
  await assert.rejects(getEntry(privateId, stranger), { status: 404 });
  await assert.rejects(getEntry(friendsId, friend), { status: 404 }, 'One-way follows are not friends');
  assert.equal((await getEntry(publicId)).id, publicId);
  await db.insert(memberFollowsTable).values({ followerId: friend, followedId: owner });
  assert.equal((await getEntry(friendsId, friend)).id, friendsId);
  await assert.rejects(getEntry(friendsId), { status: 404 });
  await db.insert(memberBlocksTable).values({ blockerId: friend, blockedId: owner });
  await assert.rejects(getEntry(publicId, friend), { status: 404 });
  await assert.rejects(getEntry(friendsId, friend), { status: 404 });
  await db.delete(memberBlocksTable).where(eq(memberBlocksTable.blockerId, friend));
});

test('visibility updates revoke direct entry and media access without overwriting stale edits', async () => {
  const id = `qa-media-${run}`, uploadId = randomUUID(), path = `/objects/uploads/${uploadId}`;
  ids.push(id); uploadIds.push(uploadId);
  await db.insert(entryUploadsTable).values({ id: uploadId, ownerId: owner, objectPath: path, contentType: 'video/mp4', name: 'QA tutorial.mp4', size: 100, state: 'complete' });
  const saved = await saveEntry(owner, look(id, 'public', { tutorialPath: path }));
  assert(await canReadEntryMedia(path));
  assert(await canReadEntryMedia(path, stranger));
  await assert.rejects(saveEntry(stranger, { ...look(id, 'public'), version: saved.version }), { status: 403 });
  const privateEntry = await saveEntry(owner, { ...look(id, 'private', { tutorialPath: path }), version: saved.version });
  assert.equal(privateEntry.version, 2);
  assert.equal(await canReadEntryMedia(path), false);
  assert.equal(await canReadEntryMedia(path, stranger), false);
  assert.equal(await canReadEntryMedia(path, owner), true);
  await assert.rejects(saveEntry(owner, { ...look(id, 'public'), version: saved.version }), { status: 409 });
  await assert.rejects(deleteEntry(id, stranger), { status: 403 });
  await deleteEntry(id, owner);
  assert.equal(await canReadEntryMedia(path, friend), false);
});

test('private board pins do not leak their text or media from a public board', async () => {
  const id = `qa-board-${run}`, uploadId = randomUUID(), path = `/objects/uploads/${uploadId}`;
  ids.push(id); uploadIds.push(uploadId);
  await db.insert(entryUploadsTable).values({ id: uploadId, ownerId: owner, objectPath: path, contentType: 'image/png', name: 'QA image.png', size: 50, state: 'complete' });
  await saveEntry(owner, { id, kind: 'board', visibility: 'public', content: {
    title: 'QA board', desc: '', cover: '/img/m-berry.jpg', tags: [],
    pins: [{ id: 'private-pin', kind: 'image', img: path, caption: 'secret', visibility: 'private' }],
  } });
  assert.deepEqual((await getEntry(id)).content.pins, []);
  assert.equal(((await getEntry(id, owner)).content.pins as unknown[]).length, 1);
  assert.equal(await canReadEntryMedia(path), false);
});

test('client ownership fields, unverified media and inline file bytes are rejected', async () => {
  const id = `qa-invalid-${run}`;
  assert.equal(SaveEntryBody.strict().safeParse({ ...look(id, 'private'), ownerId: stranger }).success, false);
  await assert.rejects(saveEntry(owner, look(id, 'private', { img: 'data:image/png;base64,AA==' })), { status: 400 });
  await assert.rejects(saveEntry(owner, look(id, 'private', { tutorialPath: '/objects/uploads/not-owned' })), { status: 400 });
  await assert.rejects(saveEntry(owner, look(id, 'private', { tutorialPath: 'https://example.com/private-video.mp4' })), { status: 400 });
});

test('review visibility applies to listings and direct reports, and new reviews default private', async () => {
  const input = { productId: 'rare-soft-pinch', rating: 4, tags: [], text: 'QA privacy review' };
  const privateReview = await saveMemberReview({ id: owner, name: 'QA owner', avatar: '' }, input);
  assert.equal(privateReview.visibility, 'private');
  assert(!(await listMemberReviews()).some(review => review.id === privateReview.id));
  await assert.rejects(reportMemberReview(privateReview.id, stranger), { status: 404 });
  await saveMemberReview({ id: owner, name: 'QA owner', avatar: '' }, { ...input, visibility: 'friends' });
  assert((await listMemberReviews(friend)).some(review => review.id === privateReview.id));
  assert(!(await listMemberReviews(stranger)).some(review => review.id === privateReview.id));
  await saveMemberReview({ id: owner, name: 'QA owner', avatar: '' }, { ...input, visibility: 'public' });
  assert((await listMemberReviews()).some(review => review.id === privateReview.id));
});
