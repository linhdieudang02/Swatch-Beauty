import { useCallback, useRef } from 'react';
import { useCompleteEntryUpload, useRequestEntryUpload, type EntryUploadInputContentType, type MemberEntry } from '@workspace/api-client-react';
import { ME_ID, type Board, type Look, type Pin, type ShelfStatus, type Visibility } from './data';

export const DEFAULT_VISIBILITY: Visibility = 'private';
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Protected serving URL for an uploaded object path (always starts with /objects/). */
export const mediaUrl = (objectPath: string) => `/api/storage${objectPath}`;

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const vis = (v: unknown): Visibility | undefined => (v === 'public' || v === 'friends' || v === 'private' ? v : undefined);
const SHELF: ShelfStatus[] = ['owned', 'wishlist', 'holygrail', 'empty'];

/** Entry ids are global and owner-locked on the server, so shelf ids are namespaced per member. */
export const shelfEntryId = (memberId: string, productId: string) => `shelf-${memberId}-${productId}`.slice(0, 200);

export function toPin(raw: unknown, id: string): Pin {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = (['image', 'product', 'note', 'look', 'link'] as const).find((k) => k === c.kind) ?? 'note';
  const pin: Pin = { id, kind };
  for (const k of ['title', 'description', 'siteName', 'img', 'productId', 'lookId', 'text', 'caption', 'link'] as const) {
    if (typeof c[k] === 'string') pin[k] = c[k] as string;
  }
  if (typeof c.tone === 'string') pin.tone = c.tone as Pin['tone'];
  if (typeof c.tall === 'number') pin.tall = c.tall;
  const v = vis(c.visibility);
  if (v) pin.visibility = v;
  return pin;
}

export function entryToLook(e: MemberEntry, ownerId: string): Look {
  const c = e.content;
  return {
    id: e.id, ownerId, title: str(c.title, 'Untitled look'), img: str(c.img), desc: str(c.desc), occasion: str(c.occasion, 'Everyday'),
    tags: strs(c.tags), productIds: strs(c.productIds), createdAt: Date.parse(e.createdAt) || Date.now(),
    tutorialPath: typeof c.tutorialPath === 'string' && c.tutorialPath.startsWith('/objects/') ? c.tutorialPath : undefined,
    visibility: e.visibility, serverVersion: e.version,
  };
}

export function entryToBoard(e: MemberEntry, ownerId: string): Board {
  const c = e.content;
  const pins = Array.isArray(c.pins) ? c.pins.map((p, i) => toPin(p, str((p as { id?: unknown })?.id, `${e.id}-p${i}`))) : [];
  return {
    id: e.id, ownerId, title: str(c.title, 'Untitled board'), desc: str(c.desc), cover: str(c.cover), tags: strs(c.tags), pins,
    createdAt: Date.parse(e.createdAt) || Date.now(), visibility: e.visibility, serverVersion: e.version,
  };
}

export function entryToPin(e: MemberEntry): Pin {
  return { ...toPin(e.content, e.id), visibility: e.visibility, serverVersion: e.version };
}

export function entryToShelf(e: MemberEntry): { productId: string; status: ShelfStatus } | null {
  const productId = str(e.content.productId);
  const status = SHELF.find((s) => s === e.content.status);
  return productId && status ? { productId, status } : null;
}

export const lookContent = (l: Pick<Look, 'title' | 'img' | 'desc' | 'occasion' | 'tags' | 'productIds' | 'tutorialPath'>) => ({
  title: l.title, img: l.img, desc: l.desc, occasion: l.occasion, tags: l.tags, productIds: l.productIds,
  ...(l.tutorialPath ? { tutorialPath: l.tutorialPath } : {}),
});

export function pinContent(p: Pin | Omit<Pin, 'id'>, keepId = false): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || k === 'serverVersion' || (k === 'id' && !keepId)) continue;
    out[k] = v;
  }
  return out;
}

export const boardContent = (b: Pick<Board, 'title' | 'desc' | 'cover' | 'tags' | 'pins'>) => ({
  title: b.title, desc: b.desc, cover: b.cover, tags: b.tags, pins: b.pins.map((p) => pinContent(p, true)),
});

export const mapOwner = (ownerId: string, authId?: string) => (authId && ownerId === authId ? ME_ID : ownerId);

export function entryErrorMessage(err: unknown, fallback = 'Could not save. Your draft is still here, try again.'): string {
  const status = (err as { status?: number })?.status;
  if (status === 409) return 'This entry changed in another tab or device. We refreshed it; review and save again.';
  if (status === 401) return 'Your session expired. Sign in again, then retry. Your draft is kept.';
  if (status === 403) return 'You do not have permission to change this entry.';
  if (status === 404) return 'This entry no longer exists or is not shared with you.';
  if (status === 413) return 'That file is too large.';
  if (status && status >= 500) return 'Swatch could not reach the server. Your draft is kept, try again shortly.';
  return err instanceof Error && err.message ? err.message : fallback;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',');
  const type = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

function putWithProgress(url: string, blob: Blob, contentType: string, onProgress?: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable && onProgress) onProgress(Math.round((ev.loaded / ev.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}). Try again.`)));
    xhr.onerror = () => reject(new Error('Upload interrupted. Check your connection and try again.'));
    xhr.send(blob);
  });
}


export function validateUpload(type: string, size: number): string | null {
  if ((VIDEO_TYPES as readonly string[]).includes(type)) return size > MAX_VIDEO_BYTES ? 'Videos can be up to 100 MB.' : null;
  if ((IMAGE_TYPES as readonly string[]).includes(type)) return size > MAX_IMAGE_BYTES ? 'Images can be up to 10 MB.' : null;
  return 'Use an MP4, WebM, or MOV video, or a JPEG, PNG, or WebP image.';
}

export function useEntryUploader() {
  // Keep upload ownership scoped to this mounted account, not a global cache.
  const imageCache = useRef(new Map<string, string>());
  const request = useRequestEntryUpload();
  const complete = useCompleteEntryUpload();
  const reqRef = useRef(request.mutateAsync); reqRef.current = request.mutateAsync;
  const doneRef = useRef(complete.mutateAsync); doneRef.current = complete.mutateAsync;

  /** Request -> PUT directly to storage -> complete. Returns the object path (private until linked). */
  const upload = useCallback(async (blob: Blob, name: string, onProgress?: (pct: number) => void): Promise<string> => {
    const contentType = blob.type;
    const invalid = validateUpload(contentType, blob.size);
    if (invalid) throw new Error(invalid);
    const ticket = await reqRef.current({ data: { name: name.slice(0, 200) || 'upload', size: blob.size, contentType: contentType as EntryUploadInputContentType } });
    await putWithProgress(ticket.uploadURL, blob, contentType, onProgress);
    const done = await doneRef.current({ id: ticket.id });
    onProgress?.(100);
    return done.objectPath ?? ticket.objectPath;
  }, []);

  /** Pass non-data URLs through; upload data URLs and return their protected serving URL. */
  const persistImage = useCallback(async (src: string | undefined): Promise<string | undefined> => {
    if (!src || !src.startsWith('data:')) return src;
    const cached = imageCache.current.get(src);
    if (cached) return cached;
    const blob = dataUrlToBlob(src);
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const url = mediaUrl(await upload(blob, `image.${ext}`));
    imageCache.current.set(src, url);
    return url;
  }, [upload]);

  return { upload, persistImage };
}
