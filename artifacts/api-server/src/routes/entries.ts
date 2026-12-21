import { Router, type IRouter, type RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { and, eq, gte, sql } from 'drizzle-orm';
import { db, entryUploadsTable as uploads } from '@workspace/db';
import {
  ListEntriesResponse, GetEntryParams, GetEntryResponse, SaveEntryBody, SaveEntryResponse,
  DeleteEntryParams, RequestEntryUploadBody, RequestEntryUploadResponse,
  CompleteEntryUploadParams, CompleteEntryUploadResponse,
} from '@workspace/api-zod';
import { getAuth } from '../middlewares/clerk-auth';
import { canReadEntryMedia, deleteEntry, EntryError, getEntry, listEntries, saveEntry } from '../lib/entries';
import { ObjectNotFoundError, ObjectStorageService } from '../lib/objectStorage';

const router: IRouter = Router();
const storage = new ObjectStorageService();
const run = (handler: RequestHandler): RequestHandler => async (req, res, next) => {
  try { await handler(req, res, next); }
  catch (error) {
    if (error instanceof EntryError) {
      if (error.status === 429) res.setHeader('Retry-After', '3600');
      res.status(error.status).json({ error: error.message }); return;
    }
    if (error instanceof ObjectNotFoundError) { res.status(404).json({ error: 'File not found.' }); return; }
    req.log.error({ err: error }, 'Entry or upload service failed');
    res.status(503).json({ error: 'Your change could not be confirmed. Please retry.' });
  }
};
router.use(['/entries', '/entry-uploads', '/storage/objects'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});
router.get('/entries', run(async (req, res): Promise<void> => {
  res.json(ListEntriesResponse.parse(await listEntries(getAuth(req).userId ?? undefined)));
}));
router.get('/entries/:id', run(async (req, res): Promise<void> => {
  const params = GetEntryParams.parse(req.params);
  res.json(GetEntryResponse.parse(await getEntry(params.id, getAuth(req).userId ?? undefined)));
}));
router.post('/entries', run(async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to save an entry.' }); return; }
  const body = SaveEntryBody.strict().safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: 'Choose an entry type, privacy and valid content.' }); return; }
  res.json(SaveEntryResponse.parse(await saveEntry(ownerId, body.data)));
}));
router.delete('/entries/:id', run(async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to delete an entry.' }); return; }
  const params = DeleteEntryParams.parse(req.params);
  await deleteEntry(params.id, ownerId);
  res.status(204).end();
}));
router.post('/entry-uploads', run(async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to upload a file.' }); return; }
  const parsed = RequestEntryUploadBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Choose an MP4, WebM or MOV video under 100 MB, or a JPEG, PNG or WebP image under 10 MB.' }); return; }
  const input = parsed.data;
  if (input.contentType.startsWith('image/') && input.size > 10 * 1024 * 1024) throw new EntryError(400, 'Images must be under 10 MB.');
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(uploads).where(and(eq(uploads.ownerId, ownerId), gte(uploads.createdAt, since)));
  if (count >= 30) throw new EntryError(429, 'Too many uploads. Please try again later.');
  const uploadURL = await storage.getObjectEntityUploadURL();
  const objectPath = storage.normalizeObjectEntityPath(uploadURL);
  const id = randomUUID();
  await db.insert(uploads).values({ id, ownerId, objectPath, ...input });
  res.json(RequestEntryUploadResponse.parse({ id, uploadURL, objectPath }));
}));
router.post('/entry-uploads/:id/complete', run(async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to finish the upload.' }); return; }
  const { id } = CompleteEntryUploadParams.parse(req.params);
  const [upload] = await db.select().from(uploads).where(and(eq(uploads.id, id), eq(uploads.ownerId, ownerId)));
  if (!upload) throw new EntryError(404, 'Upload not found.');
  let file;
  try { file = await storage.getObjectEntityFile(upload.objectPath); }
  catch (error) { if (error instanceof ObjectNotFoundError) throw new EntryError(400, 'The file has not finished uploading.'); throw error; }
  const [metadata] = await file.getMetadata();
  if (Number(metadata.size) !== upload.size || metadata.contentType !== upload.contentType)
    throw new EntryError(400, 'Uploaded file metadata did not match. Please upload again.');
  const chunks: Buffer[] = [];
  for await (const chunk of file.createReadStream({ start: 0, end: 31 })) chunks.push(Buffer.from(chunk));
  const head = Buffer.concat(chunks);
  const valid = upload.contentType === 'image/jpeg' ? head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    : upload.contentType === 'image/png' ? head.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : upload.contentType === 'image/webp' ? head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP'
    : upload.contentType === 'video/webm' ? head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
    : ['ftyp', 'moov', 'mdat', 'wide'].includes(head.toString('ascii', 4, 8));
  if (!valid) throw new EntryError(400, 'The file contents do not match the selected file type.');
  await db.update(uploads).set({ state: 'complete' }).where(and(eq(uploads.id, id), eq(uploads.ownerId, ownerId)));
  res.json(CompleteEntryUploadResponse.parse({ objectPath: upload.objectPath }));
}));
router.get('/storage/objects/*path', run(async (req, res): Promise<void> => {
  const raw = req.params.path;
  const objectPath = `/objects/${Array.isArray(raw) ? raw.join('/') : raw}`;
  if (!/^\/objects\/uploads\/[a-zA-Z0-9-]+$/.test(objectPath) || !await canReadEntryMedia(objectPath, getAuth(req).userId ?? undefined))
    throw new EntryError(404, 'File not found.');
  const [upload] = await db.select().from(uploads).where(eq(uploads.objectPath, objectPath));
  const file = await storage.getObjectEntityFile(objectPath);
  const [metadata] = await file.getMetadata();
  const size = Number(metadata.size);
  if (!upload || size !== upload.size || metadata.contentType !== upload.contentType) throw new EntryError(404, 'File not found.');
  res.setHeader('Content-Type', upload.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  let start = 0, end = size - 1;
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (!match || (!match[1] && !match[2])) { res.status(416).setHeader('Content-Range', `bytes */${size}`); res.end(); return; }
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start >= size || start > end) { res.status(416).setHeader('Content-Range', `bytes */${size}`); res.end(); return; }
    res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  res.setHeader('Content-Length', end - start + 1);
  const stream = file.createReadStream({ start, end });
  stream.on('error', error => { req.log.error({ err: error }, 'Entry media stream failed'); res.destroy(); });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}));
router.get('/storage/public-objects/*path', run(async (req, res): Promise<void> => {
  const raw = req.params.path;
  const path = Array.isArray(raw) ? raw.join('/') : raw;
  if (!path || path.split('/').includes('..')) throw new EntryError(404, 'File not found.');
  const file = await storage.searchPublicObject(path);
  if (!file) throw new EntryError(404, 'File not found.');
  const response = await storage.downloadObject(file);
  response.headers.forEach((value, key) => res.setHeader(key, value));
  if (response.body) Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res);
  else res.end();
}));

export default router;
