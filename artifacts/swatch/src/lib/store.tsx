import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  img, ME_ID, PRODUCTS, SEED_ACTIVITY, SEED_BOARDS, SEED_LOOKS, SEED_REVIEWS, SEED_USERS,
  type Activity, type Board, type Look, type Pin, type Product, type Review, type ShelfStatus, type User, type Visibility,
} from './data';
import { SKINCARE_DEMO_ACTIVITY, SKINCARE_DEMO_BOARDS, SKINCARE_DEMO_REVIEWS, SKINCARE_DEMO_SHELVES } from './skincare-demo';
import { useUser } from '@clerk/react';
import { useLocation } from 'wouter';
import type { Dispatch, SetStateAction } from 'react';
import { type NewProductInput } from './product-import';
import { getGetMemberSocialQueryKey, getListProductCatalogQueryKey, getListReviewsQueryKey, useBlockMember, useDeleteMyReview, useFollowMember, useGetMemberSocial, useImportMyReviews, useListReviews, useListProductCatalog, useListProductListingDetails, useListProductMetadataOverrides, useRegisterCatalogProduct, useRemoveMemberFollower, useSaveReview, useUnblockMember, useUnfollowMember, useListEntries, getListEntriesQueryKey, getGetEntryQueryKey, useSaveEntry, useDeleteEntry, type CatalogProduct, type MemberReview, type MemberEntry, type MemberEntryInputKind } from '@workspace/api-client-react';
import { DEFAULT_VISIBILITY, boardContent, entryErrorMessage, entryToBoard, entryToLook, entryToPin, entryToShelf, lookContent, mapOwner, pinContent, shelfEntryId, useEntryUploader } from './entries';
import { useQueryClient } from '@tanstack/react-query';
import { productLinkKey } from '@workspace/product-identity';
import { refreshMemberFollowSocial } from './follow-social';

interface State {
  customProducts?: Product[];
  skincareDemoAdded?: boolean;
  users: User[];
  following: string[];
  reviews: Review[];
  helpfulReviewIds: string[];
  boards: Board[];
  looks: Look[];
  activity: Activity[];
  savedLooks: string[];
  profilePinOrder?: string[];
  migratedEntryIds?: string[];
}

const KEY = 'swatch:v1';
const bundledReviewIds = new Set([...SEED_REVIEWS, ...SKINCARE_DEMO_REVIEWS].map(review => review.id));
// Bundled demo content (including the sample "me" profile) is never published for real accounts.
const bundledEntryIds = new Set([
  ...SEED_LOOKS.map(l => l.id), ...SEED_BOARDS.map(b => b.id), ...SKINCARE_DEMO_BOARDS.map(b => b.id),
  ...SEED_USERS.flatMap(u => u.profilePins.map(p => p.id)),
]);
let entriesAccount: string | null | undefined;
function includeSkincareDemo(state: State): State {
  if (state.skincareDemoAdded) return state;
  const merge = <T extends { id: string }>(existing: T[], additions: T[]) => [
    ...additions.filter((item) => !existing.some((old) => old.id === item.id)),
    ...existing,
  ];
  return {
    ...state, skincareDemoAdded: true,
    users: state.users.map((u) => ({ ...u, shelf: { ...SKINCARE_DEMO_SHELVES[u.id], ...u.shelf } })),
    boards: merge(state.boards, SKINCARE_DEMO_BOARDS),
    reviews: merge(state.reviews, SKINCARE_DEMO_REVIEWS),
    activity: merge(state.activity, SKINCARE_DEMO_ACTIVITY),
  };
}

const seed = (): State => includeSkincareDemo({
  users: SEED_USERS,
  following: ['sophie', 'mia', 'jade'],
  reviews: SEED_REVIEWS,
  helpfulReviewIds: [],
  boards: SEED_BOARDS,
  looks: SEED_LOOKS,
  activity: SEED_ACTIVITY,
  savedLooks: [],
});

function accountSeed(identity?: { name: string; avatar: string; handle: string }): State {
  const st = seed();
  if (!identity) return st;
  return {
    ...st,
    users: st.users.map((u) => u.id !== ME_ID ? u : {
      ...u, name: identity.name, handle: identity.handle, avatar: identity.avatar,
      bio: '', vibe: '', tags: [], beautyTraits: {}, shelf: {}, topShelf: [],
      profilePins: [], featuredBoard: undefined, followers: 0,
    }),
    reviews: st.reviews.filter(r => r.userId !== ME_ID),
    boards: st.boards.filter(b => b.ownerId !== ME_ID),
    looks: st.looks.filter(l => l.ownerId !== ME_ID),
    activity: st.activity.filter(a => a.userId !== ME_ID),
  };
}

function load(key: string, identity?: { name: string; avatar: string; handle: string }): State {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const saved = JSON.parse(raw) as State;
      return includeSkincareDemo({ ...seed(), ...saved, skincareDemoAdded: saved.skincareDemoAdded ?? false });
    }
  } catch {
    /* ignore */
  }
  return accountSeed(identity);
}

export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 9)}`;

export type RatingInput = { rating: number; shade?: string; tags: string[]; text: string; visibility?: Visibility };

function useStoreValue() {
  const { user, isSignedIn } = useUser();
  const [, navigate] = useLocation();
  const key = user ? `${KEY}:account:${user.id}` : KEY;
  const authMemberId = user?.id;
  const identity = user ? {
    name: user.fullName || [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Beauty lover',
    avatar: user.imageUrl || '',
    handle: `beauty${user.id.slice(-8).toLowerCase()}`,
  } : undefined;
  const [s, rawSetS] = useState<State>(() => load(key, identity));
  const latestState = useRef(s);
  latestState.current = s;
  const queryClient = useQueryClient();
  // Never show entries cached for a previous account: drop them before the first listing render.
  if (entriesAccount !== (authMemberId ?? null)) {
    entriesAccount = authMemberId ?? null;
    queryClient.removeQueries({ predicate: (q) => {
      const path = String(q.queryKey[0] ?? '');
      return path.startsWith('/api/entries') || path.startsWith('/api/reviews');
    } });
  }
  const entriesQuery = useListEntries({ query: { queryKey: getListEntriesQueryKey(), staleTime: 10_000, refetchInterval: 30_000, refetchOnWindowFocus: true, refetchOnMount: 'always', retry: 1 } });
  const saveEntryMutation = useSaveEntry();
  const deleteEntryMutation = useDeleteEntry();
  const saveEntryRef = useRef(saveEntryMutation.mutateAsync); saveEntryRef.current = saveEntryMutation.mutateAsync;
  const deleteEntryRef = useRef(deleteEntryMutation.mutateAsync); deleteEntryRef.current = deleteEntryMutation.mutateAsync;
  const { persistImage } = useEntryUploader();
  const memberSocial = useGetMemberSocial(authMemberId ?? '', {
    query: { enabled: !!authMemberId, staleTime: 15_000, refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const followMember = useFollowMember();
  const unfollowMember = useUnfollowMember();
  const removeMemberFollower = useRemoveMemberFollower();
  const blockMemberMutation = useBlockMember();
  const unblockMemberMutation = useUnblockMember();
  const sharedReviews = useListReviews({ query: { staleTime: 15_000, refetchInterval: 30_000, refetchOnWindowFocus: true, retry: 1 } });
  const saveReviewMutation = useSaveReview();
  const deleteReviewMutation = useDeleteMyReview();
  const importReviewsMutation = useImportMyReviews();
  const importAttemptedFor = useRef<string | null>(null);
  const catalog = useListProductCatalog({ query: { staleTime: 30_000, refetchInterval: 60_000, refetchOnWindowFocus: true, retry: 1 } });
  const listings = useListProductListingDetails({ query: { staleTime: 30_000, refetchInterval: 60_000, refetchOnWindowFocus: true, retry: 1 } });
  const overrides = useListProductMetadataOverrides({ query: { staleTime: 30_000, refetchInterval: 60_000, refetchOnWindowFocus: true, retry: 1 } });
  const register = useRegisterCatalogProduct();
  const setS: Dispatch<SetStateAction<State>> = useCallback((value) => {
    if (!isSignedIn) { navigate('/sign-in'); return; }
    rawSetS(value);
  }, [isSignedIn, navigate]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* quota */ }
  }, [s, key]);

  const importLocalReviews = useCallback(() => {
    if (!isSignedIn || !user) return;
    const localReviews = latestState.current.reviews
      .filter((review) => review.userId === ME_ID && !review.sample && !bundledReviewIds.has(review.id))
      .map(({ productId, rating, shade, tags, text, visibility }) => ({ productId, rating, ...(shade ? { shade } : {}), tags, text, visibility: visibility ?? 'private' as const }));
    importAttemptedFor.current = user.id;
    if (!localReviews.length) return;
    importReviewsMutation.mutate({ data: { reviews: localReviews } }, {
      onSuccess: () => { void queryClient.invalidateQueries({ queryKey: getListReviewsQueryKey() }); },
    });
  }, [isSignedIn, user, importReviewsMutation, queryClient]);
  useEffect(() => {
    if (!isSignedIn || !user || importAttemptedFor.current === user.id) return;
    importLocalReviews();
  }, [isSignedIn, user, importLocalReviews]);

  // ---- Server entries (privacy is enforced server-side; we only render what the API returns) ----
  const server = useMemo(() => {
    const looks: Look[] = []; const boards: Board[] = [];
    const pins: Record<string, Pin[]> = {};
    const shelf: Record<string, Record<string, { status: ShelfStatus; visibility: Visibility; version: number }>> = {};
    const owners = new Set<string>();
    const ids = new Set<string>();
    const list = [...(entriesQuery.data ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    for (const e of list) {
      const owner = mapOwner(e.ownerId, authMemberId);
      ids.add(e.id);
      if (owner !== ME_ID) owners.add(owner);
      if (e.kind === 'look') looks.push(entryToLook(e, owner));
      else if (e.kind === 'board') boards.push(entryToBoard(e, owner));
      else if (e.kind === 'pin') (pins[owner] ??= []).push(entryToPin(e));
      else if (e.kind === 'shelf') {
        const item = entryToShelf(e);
        if (item) (shelf[owner] ??= {})[item.productId] = { status: item.status, visibility: e.visibility, version: e.version };
      }
    }
    return { looks, boards, pins, shelf, owners, ids };
  }, [entriesQuery.data, authMemberId]);
  const migrated = useMemo(() => new Set(s.migratedEntryIds ?? []), [s.migratedEntryIds]);
  const isPendingLocal = useCallback((id: string) => !!isSignedIn && !bundledEntryIds.has(id) && !migrated.has(id) && !server.ids.has(id), [isSignedIn, migrated, server.ids]);
  const localMe = s.users.find((u) => u.id === ME_ID)!;
  const me = useMemo((): User => {
    if (!isSignedIn) return localMe;
    const serverShelf = server.shelf[ME_ID] ?? {};
    const shelf: Record<string, ShelfStatus> = {};
    const shelfVisibility: Record<string, Visibility> = {};
    for (const [pid, st] of Object.entries(localMe.shelf)) {
      if (!isPendingLocal(shelfEntryId(authMemberId ?? 'local', pid))) continue;
      shelf[pid] = st; shelfVisibility[pid] = 'private';
    }
    for (const [pid, v] of Object.entries(serverShelf)) { shelf[pid] = v.status; shelfVisibility[pid] = v.visibility; }
    const localPins = localMe.profilePins.filter(p => isPendingLocal(p.id)).map(p => ({ ...p, visibility: p.visibility ?? 'private' as const }));
    const order = s.profilePinOrder ?? [];
    const pins = [...localPins, ...(server.pins[ME_ID] ?? [])];
    pins.sort((a, b) => {
      const ia = order.indexOf(a.id); const ib = order.indexOf(b.id);
      return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib);
    });
    return { ...localMe, shelf, shelfVisibility, profilePins: pins };
  }, [isSignedIn, localMe, server, isPendingLocal, s.profilePinOrder]);
  const remoteReviews = useMemo(() => (sharedReviews.data ?? []).map((review): Review => ({
    id: review.id,
    userId: review.authorId === user?.id ? ME_ID : review.authorId,
    authorId: review.authorId,
    authorName: review.authorName,
    authorAvatar: review.authorAvatar,
    productId: review.productId,
    rating: review.rating,
    shade: review.shade || undefined,
    tags: review.tags,
    text: review.text,
    createdAt: Date.parse(review.createdAt),
    moderationStatus: review.moderationStatus,
    moderationNote: review.moderationNote,
    visibility: review.visibility ?? 'public',
  })), [sharedReviews.data, user?.id]);
  const reviewList = useMemo(() => {
    const samples = s.reviews.filter((review) => review.sample);
    const remoteProducts = new Set(remoteReviews.filter((review) => review.userId === ME_ID).map((review) => review.productId));
    const localOwn = s.reviews.filter((review) => review.userId === ME_ID && !review.sample && !remoteProducts.has(review.productId));
    const byId = new Map([...samples, ...localOwn, ...remoteReviews].map(review => [review.id, review]));
    return [...byId.values()];
  }, [s.reviews, remoteReviews]);
  const userMap = useMemo(() => {
    const mapped: Record<string, User> = Object.fromEntries(s.users.map((u) => [u.id, u.id === ME_ID ? me : u]));
    for (const review of remoteReviews) {
      if (review.userId === ME_ID || mapped[review.userId]) continue;
      mapped[review.userId] = {
        ...me, id: review.userId, handle: `member${review.userId.slice(-8).toLowerCase()}`,
        name: review.authorName || 'Swatch member', avatar: review.authorAvatar || '',
        bio: '', vibe: '', tags: [], followers: 0, following: 0, topShelf: [], shelf: {},
        profilePins: [], banner: [img('m-flatlay')],
      };
    }
    const socialProfiles = [
      ...(memberSocial.data?.followers ?? []),
      ...(memberSocial.data?.following ?? []),
    ];
    for (const person of socialProfiles) {
      if (mapped[person.id]) continue;
      mapped[person.id] = {
        ...me, id: person.id, handle: person.handle, name: person.name, avatar: person.avatar,
        bio: '', vibe: '', tags: [], followers: 0, following: 0, topShelf: [], shelf: {},
        profilePins: [], banner: [img('m-flatlay')],
      };
    }
    for (const owner of server.owners) {
      if (mapped[owner]) continue;
      mapped[owner] = {
        ...me, id: owner, handle: `member${owner.slice(-8).toLowerCase()}`, name: 'Swatch member', avatar: '',
        bio: '', vibe: '', tags: [], followers: 0, following: 0, topShelf: [], shelf: {}, shelfVisibility: {},
        profilePins: [], banner: [img('m-flatlay')], featuredBoard: undefined,
      };
    }
    for (const owner of server.owners) {
      const u = mapped[owner];
      const sh = server.shelf[owner];
      const pins = server.pins[owner];
      if (!sh && !pins) continue;
      mapped[owner] = {
        ...u,
        shelf: sh ? { ...u.shelf, ...Object.fromEntries(Object.entries(sh).map(([k, v]) => [k, v.status])) } : u.shelf,
        shelfVisibility: sh ? Object.fromEntries(Object.entries(sh).map(([k, v]) => [k, v.visibility])) : u.shelfVisibility,
        profilePins: pins ? [...pins, ...u.profilePins.filter(p => !pins.some(x => x.id === p.id))] : u.profilePins,
      };
    }
    return mapped;
  }, [s.users, remoteReviews, me, memberSocial.data, server]);
  const looks = useMemo(() => {
    const local = s.looks.filter(l => l.ownerId !== ME_ID || !isSignedIn || isPendingLocal(l.id))
      .map(l => (l.ownerId === ME_ID && isSignedIn ? { ...l, visibility: l.visibility ?? 'private' as const } : l));
    const byId = new Map<string, Look>([...local, ...server.looks].map(l => [l.id, l]));
    return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  }, [s.looks, server.looks, isSignedIn, isPendingLocal]);
  const boards = useMemo(() => {
    const local = s.boards.filter(b => b.ownerId !== ME_ID || !isSignedIn || isPendingLocal(b.id))
      .map(b => (b.ownerId === ME_ID && isSignedIn ? { ...b, visibility: b.visibility ?? 'private' as const } : b));
    const byId = new Map<string, Board>([...local, ...server.boards].map(b => [b.id, b]));
    return [...byId.values()];
  }, [s.boards, server.boards, isSignedIn, isPendingLocal]);
  const latestMerged = useRef({ looks, boards, me });
  latestMerged.current = { looks, boards, me };
  const products = useMemo(() => {
    const merged = new Map([...PRODUCTS, ...(s.customProducts ?? []), ...(catalog.data ?? [])].map(p => [p.id, p as Product]));
    // Sparse public corrections apply last; shallow merge keeps all other fields intact.
    for (const o of overrides.data ?? []) {
      const base = merged.get(o.id);
      if (!base) continue;
      const patch = Object.fromEntries(Object.entries(o.metadata).filter(([, v]) => v !== undefined));
      const next = { ...base, ...patch } as Product;
      const excluded = new Set(o.excludedMatchingLinks);
      if (excluded.size) {
        const hit = (u?: string) => !!u && excluded.has(productLinkKey(u));
        if (hit(next.sourceUrl)) next.sourceUrl = '';
        if (next.retailers) next.retailers = next.retailers.filter((r) => !hit(r.url));
      }
      merged.set(o.id, next);
    }
    for (const record of listings.data ?? []) {
      const p = merged.get(record.id);
      if (!p) continue;
      merged.set(record.id, { ...p, listingRecord: record,
        listingDetails: { ...p.listingDetails, ...record.details },
        fragranceNotes: record.details.fragranceNotes?.length ? record.details.fragranceNotes : p.fragranceNotes });
    }
    return [...merged.values()];
  }, [s.customProducts, catalog.data, overrides.data, listings.data]);
  const sharedIds = useMemo(() => new Set([...PRODUCTS.map(p => p.id), ...(catalog.data ?? []).map(p => p.id)]), [catalog.data]);
  const isSharedProduct = useCallback((id: string) => sharedIds.has(id), [sharedIds]);
  const productMap = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])) as Record<string, Product>, [products]);

  const log = (a: Omit<Activity, 'id' | 'createdAt' | 'userId'>): Activity => ({ ...a, id: uid('a'), userId: ME_ID, createdAt: Date.now() });

  const patchMe = useCallback((fn: (u: User) => User) => {
    setS((st) => ({ ...st, users: st.users.map((u) => (u.id === ME_ID ? fn(u) : u)) }));
  }, [setS]);

  const stats = useCallback((pid: string) => {
    const p = productMap[pid];
    const rs = reviewList.filter((r) => r.productId === pid && r.moderationStatus !== 'hidden');
    const sum = rs.reduce((a, r) => a + r.rating, 0);
    const count = p.baseCount + rs.length;
    const avg = count ? (p.baseRating * p.baseCount + sum) / count : 0;
    return { avg: Math.round(avg * 10) / 10, count, reviews: rs };
  }, [reviewList, productMap]);

  const rank = useCallback((pid: string) => {
    const p = productMap[pid];
    const peers = products.filter((x) => x.category === p.category).map((x) => ({ id: x.id, avg: stats(x.id).avg })).sort((a, b) => b.avg - a.avg);
    return { pos: peers.findIndex((x) => x.id === pid) + 1, of: peers.length };
  }, [productMap, stats, products]);

  const serverRef = useRef(server); serverRef.current = server;
  const putEntryInCache = useCallback((e: MemberEntry) => {
    queryClient.setQueryData<MemberEntry[]>(getListEntriesQueryKey(), old => [e, ...(old ?? []).filter(x => x.id !== e.id)]);
    queryClient.setQueryData(getGetEntryQueryKey(e.id), e);
  }, [queryClient]);
  const writeEntry = async (id: string, kind: MemberEntryInputKind, visibility: Visibility, content: Record<string, unknown>, version?: number) => {
    if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in to save your entries.'); }
    // Images must be uploaded first; inline data URLs are never sent to the database.
    if (JSON.stringify(content).includes('"data:')) throw new Error('An image is still uploading. Try saving again.');
    try {
      const saved = await saveEntryRef.current({ data: { id, kind, visibility, content, ...(version ? { version } : {}) } });
      putEntryInCache(saved);
      return saved;
    } catch (err) {
      if ((err as { status?: number })?.status === 409) void queryClient.invalidateQueries({ queryKey: getListEntriesQueryKey() });
      throw new Error(entryErrorMessage(err));
    }
  };
  const removeEntry = async (id: string) => {
    if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in to change your entries.'); }
    try { await deleteEntryRef.current({ id }); }
    catch (err) { if ((err as { status?: number })?.status !== 404) throw new Error(entryErrorMessage(err, 'Could not delete. Nothing was removed, try again.')); }
    queryClient.setQueryData<MemberEntry[]>(getListEntriesQueryKey(), old => (old ?? []).filter(x => x.id !== id));
    queryClient.removeQueries({ queryKey: getGetEntryQueryKey(id) });
  };
  /** Local legacy copy is now on the server (or deleted): stop rendering it. */
  const retireLocal = (id: string, shelfPid?: string) => {
    rawSetS(st => ({
      ...st,
      migratedEntryIds: [...new Set([...(st.migratedEntryIds ?? []), id])],
      looks: st.looks.filter(l => !(l.id === id && l.ownerId === ME_ID)),
      boards: st.boards.filter(b => !(b.id === id && b.ownerId === ME_ID)),
      users: st.users.map(u => {
        if (u.id !== ME_ID) return u;
        const shelf = { ...u.shelf };
        if (shelfPid) delete shelf[shelfPid];
        return { ...u, shelf, profilePins: u.profilePins.filter(p => p.id !== id) };
      }),
    }));
  };
  const persistPins = async (pins: Pin[]) => Promise.all(pins.map(async p => (p.img?.startsWith('data:') ? { ...p, img: await persistImage(p.img) } : p)));
  const myBoard = (id: string) => {
    const b = latestMerged.current.boards.find(x => x.id === id && x.ownerId === ME_ID);
    if (!b) throw new Error('This board is not yours or has not loaded yet. Refresh and try again.');
    return b;
  };
  const myLook = (id: string) => {
    const l = latestMerged.current.looks.find(x => x.id === id && x.ownerId === ME_ID);
    if (!l) throw new Error('This look is not yours or has not loaded yet. Refresh and try again.');
    return l;
  };

  const setShelfEntry = async (pid: string, status: ShelfStatus | null, visibility?: Visibility) => {
    if (!authMemberId) { navigate('/sign-in'); throw new Error('Sign in to update your shelf.'); }
    const id = shelfEntryId(authMemberId ?? 'local', pid);
    const cur = serverRef.current.shelf[ME_ID]?.[pid];
    if (!status) {
      if (cur) await removeEntry(id);
    } else {
      await writeEntry(id, 'shelf', visibility ?? cur?.visibility ?? DEFAULT_VISIBILITY, { productId: pid, status }, cur?.version);
    }
    retireLocal(id, pid);
  };

  const rememberProduct = async (product: Product, status: ShelfStatus | null = null, visibility?: Visibility) => {
    if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before adding a product.'); }
    const current = latestState.current;
    const next: State = {
      ...current,
      customProducts: PRODUCTS.some(p => p.id === product.id) ? current.customProducts : [
        ...(current.customProducts ?? []).filter(p => p.id !== product.id), product,
      ],
    };
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { throw new Error('The product exists in the catalog, but this browser could not save your selection. Free some storage and retry.'); }
    latestState.current = next;
    setS(next);
    if (status) await setShelfEntry(product.id, status, visibility);
    return product;
  };

  // ---- One-time, idempotent migration of real local-only content to private server entries ----
  const [migrationError, setMigrationError] = useState('');
  const migratedFor = useRef<string | null>(null);
  const runMigration = useCallback(async () => {
    if (!isSignedIn || !user) return;
    migratedFor.current = user.id;
    const st = latestState.current;
    const srv = serverRef.current;
    const done = new Set(st.migratedEntryIds ?? []);
    const pending = (id: string) => !bundledEntryIds.has(id) && !done.has(id);
    const localMe0 = st.users.find(u => u.id === ME_ID);
    const finished: string[] = [];
    const finishedShelf: string[] = [];
    let failed = 0;
    const attempt = async (id: string, fn: () => Promise<unknown>, shelfPid?: string) => {
      if (srv.ids.has(id)) { finished.push(id); if (shelfPid) finishedShelf.push(shelfPid); return; }
      try { await fn(); finished.push(id); if (shelfPid) finishedShelf.push(shelfPid); } catch { failed++; }
    };
    for (const l of st.looks.filter(x => x.ownerId === ME_ID && pending(x.id))) {
      await attempt(l.id, async () => writeEntry(l.id, 'look', l.visibility ?? 'private', lookContent({ ...l, img: (await persistImage(l.img)) ?? '' })));
    }
    for (const b of st.boards.filter(x => x.ownerId === ME_ID && pending(x.id))) {
      await attempt(b.id, async () => writeEntry(b.id, 'board', b.visibility ?? 'private', boardContent({ ...b, cover: (await persistImage(b.cover)) ?? '', pins: await persistPins(b.pins) })));
    }
    for (const p of (localMe0?.profilePins ?? []).filter(x => pending(x.id))) {
      await attempt(p.id, async () => writeEntry(p.id, 'pin', p.visibility ?? 'private', pinContent({ ...p, img: await persistImage(p.img) })));
    }
    for (const [pid, status] of Object.entries(localMe0?.shelf ?? {})) {
      const id = shelfEntryId(authMemberId ?? 'local', pid);
      if (!pending(id)) continue;
      await attempt(id, () => writeEntry(id, 'shelf', 'private', { productId: pid, status }), pid);
    }
    if (finished.length) {
      rawSetS(cur => ({
        ...cur,
        migratedEntryIds: [...new Set([...(cur.migratedEntryIds ?? []), ...finished])],
        looks: cur.looks.filter(l => !(l.ownerId === ME_ID && finished.includes(l.id))),
        boards: cur.boards.filter(b => !(b.ownerId === ME_ID && finished.includes(b.id))),
        users: cur.users.map(u => u.id !== ME_ID ? u : {
          ...u,
          profilePins: u.profilePins.filter(p => !finished.includes(p.id)),
          shelf: Object.fromEntries(Object.entries(u.shelf).filter(([pid]) => !finishedShelf.includes(pid))),
        }),
      }));
    }
    setMigrationError(failed ? `${failed} saved ${failed === 1 ? 'item' : 'items'} from this browser could not sync yet. They stay private on this device until synced.` : '');
    // writeEntry/persistImage are recreated per render; the ref guard keeps this to one run per account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, user]);
  useEffect(() => {
    if (!isSignedIn || !user || !entriesQuery.isSuccess || migratedFor.current === user.id) return;
    void runMigration();
  }, [isSignedIn, user, entriesQuery.isSuccess, runMigration]);

  const updateBoard = async (id: string, patch: Partial<Board>) => {
    const b = myBoard(id);
    const next = { ...b, ...patch };
    const content = boardContent({ ...next, cover: (await persistImage(next.cover)) ?? '', pins: await persistPins(next.pins) });
    const saved = await writeEntry(id, 'board', next.visibility ?? DEFAULT_VISIBILITY, content, b.serverVersion);
    retireLocal(id);
    return entryToBoard(saved, ME_ID);
  };

  const actions = {
    rememberProduct,
    async addProduct(input: NewProductInput, status: ShelfStatus | null = 'wishlist', options?: { sourceUrls?: string[]; confirmDistinct?: boolean }, visibility?: Visibility): Promise<Product> {
      if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before adding a product.'); }
      const result = await register.mutateAsync({ data: { product: { ...input, domain: input.domain ?? 'makeup' }, ...options } });
      const product: Product | undefined = result.product ?? products.find(p => p.id === result.id);
      if (!product) throw new Error('This catalog product needs a newer app version. Refresh and try again.');
      // Cache public metadata before the caller navigates or opens a review.
      if (result.product) queryClient.setQueryData<CatalogProduct[]>(getListProductCatalogQueryKey(), old => [
        ...(old ?? []).filter(p => p.id !== result.id), result.product!,
      ]);
      const currentStatus = latestMerged.current.me.shelf[product.id];
      return rememberProduct(product, result.duplicate ? currentStatus ?? status : status, visibility);
    },
    async rate(pid: string, input: RatingInput) {
      if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before writing a review.'); }
      const saved = await saveReviewMutation.mutateAsync({ data: { productId: pid, ...input } });
      queryClient.setQueryData<MemberReview[]>(getListReviewsQueryKey(), old => [
        saved, ...(old ?? []).filter(review => !(review.authorId === user?.id && review.productId === pid)),
      ]);
      setS((st) => ({ ...st, activity: [log({ kind: 'rated', productId: pid, rating: input.rating, text: input.text }), ...st.activity] }));
      const cur = latestMerged.current.me.shelf[pid];
      let next: ShelfStatus = cur && cur !== 'wishlist' ? cur : 'owned';
      if (input.tags.includes('Holy Grail')) next = 'holygrail';
      if (next !== cur) {
        try { await setShelfEntry(pid, next, latestMerged.current.me.shelfVisibility?.[pid] ?? input.visibility); }
        catch (err) { throw new Error(`Review saved, but the shelf update failed: ${err instanceof Error ? err.message : 'try again.'}`); }
      }
    },
    async deleteReview(pid: string) {
      if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before deleting a review.'); }
      await deleteReviewMutation.mutateAsync({ productId: pid });
      queryClient.setQueryData<MemberReview[]>(getListReviewsQueryKey(), old =>
        (old ?? []).filter(review => !(review.authorId === user?.id && review.productId === pid)));
      setS((st) => ({ ...st, reviews: st.reviews.filter((r) => !(r.userId === ME_ID && r.productId === pid && !r.sample)) }));
    },
    toggleReviewHelpful(reviewId: string) {
      setS((st) => ({
        ...st,
        helpfulReviewIds: st.helpfulReviewIds.includes(reviewId)
          ? st.helpfulReviewIds.filter((id) => id !== reviewId)
          : [...st.helpfulReviewIds, reviewId],
      }));
    },
    async setShelf(pid: string, status: ShelfStatus | null, visibility?: Visibility) {
      await setShelfEntry(pid, status, visibility);
      setS((st) => ({
        ...st,
        users: st.users.map((u) => (u.id !== ME_ID || status && status !== 'wishlist' ? u : { ...u, topShelf: u.topShelf.filter((x) => x !== pid) })),
        activity: status ? [log({ kind: status === 'wishlist' ? 'wishlist' : status === 'holygrail' ? 'holygrail' : 'shelf', productId: pid }), ...st.activity] : st.activity,
      }));
    },
    async toggleFollow(id: string, currentlyFollowing?: boolean) {
      if (!isSignedIn || !authMemberId) { navigate('/sign-in'); throw new Error('Sign in before following members.'); }
      if (id === authMemberId) return;
      const on = currentlyFollowing ?? (memberSocial.data?.following ?? []).some((person) => person.id === id);
      if (on) await unfollowMember.mutateAsync({ memberId: id });
      else await followMember.mutateAsync({ memberId: id });
      await refreshMemberFollowSocial(queryClient, authMemberId, id);
    },
    async removeFollower(followerId: string) {
      if (!isSignedIn || !authMemberId) { navigate('/sign-in'); throw new Error('Sign in before removing followers.'); }
      if (followerId === authMemberId) return;
      await removeMemberFollower.mutateAsync({ memberId: authMemberId, followerId });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetMemberSocialQueryKey(authMemberId) }),
        queryClient.invalidateQueries({ queryKey: getGetMemberSocialQueryKey(followerId) }),
      ]);
    },
    async blockMember(blockedId: string) {
      if (!isSignedIn || !authMemberId) { navigate('/sign-in'); throw new Error('Sign in before blocking members.'); }
      if (blockedId === authMemberId) return;
      await blockMemberMutation.mutateAsync({ memberId: authMemberId, blockedId });
      await refreshMemberFollowSocial(queryClient, authMemberId, blockedId);
    },
    async unblockMember(blockedId: string) {
      if (!isSignedIn || !authMemberId) { navigate('/sign-in'); throw new Error('Sign in before unblocking members.'); }
      if (blockedId === authMemberId) return;
      await unblockMemberMutation.mutateAsync({ memberId: authMemberId, blockedId });
      await refreshMemberFollowSocial(queryClient, authMemberId, blockedId);
    },
    updateMe(patch: Partial<User>) { patchMe((u) => ({ ...u, ...patch })); },
    setTopShelf(ids: string[]) { patchMe((u) => ({ ...u, topShelf: ids.slice(0, 5) })); },
    setProfilePins(pins: Pin[]) { setS((st) => ({ ...st, profilePinOrder: pins.map((p) => p.id) })); },
    async addProfilePin(pin: Pin | Omit<Pin, 'id'>, visibility: Visibility = DEFAULT_VISIBILITY) {
      const id = uid('pp');
      const img = await persistImage(pin.img);
      const saved = await writeEntry(id, 'pin', visibility, pinContent({ ...pin, img, visibility }));
      setS((st) => ({ ...st, profilePinOrder: [id, ...(st.profilePinOrder ?? latestMerged.current.me.profilePins.map((p) => p.id))], activity: [log({ kind: 'pinned' }), ...st.activity] }));
      return entryToPin(saved);
    },
    async updateProfilePin(id: string, patch: Partial<Pin>) {
      const pin = latestMerged.current.me.profilePins.find((p) => p.id === id);
      if (!pin) throw new Error('This pin has not loaded yet. Refresh and try again.');
      const next = { ...pin, ...patch };
      const visibility = next.visibility ?? DEFAULT_VISIBILITY;
      await writeEntry(id, 'pin', visibility, pinContent({ ...next, img: await persistImage(next.img), visibility }), pin.serverVersion);
      retireLocal(id);
    },
    async removeProfilePin(id: string) {
      if (serverRef.current.ids.has(id)) await removeEntry(id);
      retireLocal(id);
    },
    async createBoard(b: Omit<Board, 'id' | 'ownerId' | 'createdAt' | 'pins'> & { pins?: Pin[] }) {
      const id = uid('b');
      const draft = { pins: [] as Pin[], ...b };
      const visibility = b.visibility ?? DEFAULT_VISIBILITY;
      const saved = await writeEntry(id, 'board', visibility, boardContent({ ...draft, cover: (await persistImage(draft.cover)) ?? '', pins: await persistPins(draft.pins) }));
      setS((st) => ({ ...st, activity: [log({ kind: 'board', boardId: id }), ...st.activity] }));
      return entryToBoard(saved, ME_ID);
    },
    updateBoard,
    async deleteBoard(id: string) {
      if (serverRef.current.ids.has(id)) await removeEntry(id);
      retireLocal(id);
      patchMe((u) => (u.featuredBoard === id ? { ...u, featuredBoard: undefined } : u));
    },
    async addPin(boardId: string, pin: Omit<Pin, 'id'>, visibility?: Visibility) {
      const b = myBoard(boardId);
      const next: Pin = { ...pin, id: uid('p'), visibility: visibility ?? pin.visibility ?? b.visibility ?? DEFAULT_VISIBILITY };
      await updateBoard(boardId, { pins: [next, ...b.pins] });
    },
    async updateBoardPin(boardId: string, pinId: string, patch: Partial<Pin>) {
      const b = myBoard(boardId);
      await updateBoard(boardId, { pins: b.pins.map((p) => (p.id === pinId ? { ...p, ...patch } : p)) });
    },
    async removePin(boardId: string, pinId: string) {
      const b = myBoard(boardId);
      await updateBoard(boardId, { pins: b.pins.filter((p) => p.id !== pinId) });
    },
    async createLook(l: Omit<Look, 'id' | 'ownerId' | 'createdAt'>) {
      const id = uid('l');
      const saved = await writeEntry(id, 'look', l.visibility ?? DEFAULT_VISIBILITY, lookContent({ ...l, img: (await persistImage(l.img)) ?? '' }));
      setS((st) => ({ ...st, activity: [log({ kind: 'look', lookId: id }), ...st.activity] }));
      return entryToLook(saved, ME_ID);
    },
    async updateLook(id: string, patch: Partial<Look>) {
      const l = myLook(id);
      const next = { ...l, ...patch };
      const saved = await writeEntry(id, 'look', next.visibility ?? DEFAULT_VISIBILITY, lookContent({ ...next, img: (await persistImage(next.img)) ?? '' }), l.serverVersion);
      retireLocal(id);
      return entryToLook(saved, ME_ID);
    },
    async deleteLook(id: string) {
      if (serverRef.current.ids.has(id)) await removeEntry(id);
      retireLocal(id);
    },
    toggleSaveLook(id: string) {
      setS((st) => ({ ...st, savedLooks: st.savedLooks.includes(id) ? st.savedLooks.filter((x) => x !== id) : [...st.savedLooks, id] }));
    },
    reset() {
      if (!isSignedIn) { navigate('/sign-in'); return; }
      localStorage.removeItem(key);
      const next = accountSeed(identity);
      // Account-local reviews awaiting first import remain available; synced reviews live in the server query.
      next.reviews = latestState.current.reviews.filter(review => review.userId === ME_ID && !review.sample);
      setS(next);
    },
  };
  const retryReviewImport = useCallback(() => {
    if (!isSignedIn || !user) return;
    importAttemptedFor.current = null;
    importReviewsMutation.reset();
    importLocalReviews();
  }, [isSignedIn, user, importReviewsMutation, importLocalReviews]);

  const sharedReviewActivity = remoteReviews.filter(review => review.moderationStatus !== 'hidden').map((review): Activity => ({
    id: `review-${review.id}`, userId: review.userId, kind: 'rated', productId: review.productId,
    rating: review.rating, text: review.text, createdAt: review.createdAt,
  }));
  const activity = [
    ...s.activity,
    ...sharedReviewActivity.filter(review => !s.activity.some(existing =>
      existing.kind === 'rated' && existing.userId === review.userId && existing.productId === review.productId)),
  ];
  const remoteMemberIds = new Set([
    ...s.users.map(person => person.id).filter(id => id !== ME_ID),
    ...remoteReviews.map(review => review.userId).filter(id => id !== ME_ID),
    ...(memberSocial.data?.followers ?? []).map(person => person.id),
    ...(memberSocial.data?.following ?? []).map(person => person.id),
  ]);
  const following = memberSocial.data?.following.map(person => person.id) ?? [];
  const blockedMemberIds = memberSocial.data?.blocked.map(person => person.id) ?? [];
  const discoverUsers = [
    ...s.users.map(u => (u.id === ME_ID ? me : userMap[u.id] ?? u)),
    ...Object.values(userMap).filter(person => person.id !== ME_ID && !s.users.some(user => user.id === person.id)),
  ];
  return {
    ...s, looks, boards, users: discoverUsers,
    entriesLoading: entriesQuery.isPending, entriesError: entriesQuery.isError, refreshEntries: entriesQuery.refetch,
    migrationError, retryMigration: runMigration, isLocalEntry: (id: string) =>
      bundledEntryIds.has(id) || (!!isSignedIn && (
        s.looks.some(l => l.id === id && l.ownerId === ME_ID && isPendingLocal(id))
        || s.boards.some(b => b.id === id && b.ownerId === ME_ID && isPendingLocal(id))
      )),
    fromEntry: { look: (e: MemberEntry) => entryToLook(e, mapOwner(e.ownerId, authMemberId)), board: (e: MemberEntry) => entryToBoard(e, mapOwner(e.ownerId, authMemberId)) }, following, memberSocialLoading: memberSocial.isPending, reviews: reviewList, activity, products,
    catalogError: catalog.isError, catalogLoading: catalog.isPending, refreshCatalog: catalog.refetch,
    overridesError: overrides.isError, overridesLoading: overrides.isPending, refreshOverrides: overrides.refetch,
    reviewsError: sharedReviews.isError, reviewsLoading: sharedReviews.isPending, refreshReviews: sharedReviews.refetch,
    reviewImportError: importReviewsMutation.isError, retryReviewImport,
    reviewSyncError: saveReviewMutation.isError || deleteReviewMutation.isError,
    isSharedProduct, me, userMap, productMap, stats, rank, actions, authMemberId, remoteMemberIds, blockedMemberIds,
    myReview: (pid: string) => reviewList.find((r) => r.userId === ME_ID && r.productId === pid),
  };
}

type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const v = useStoreValue();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx)!;
