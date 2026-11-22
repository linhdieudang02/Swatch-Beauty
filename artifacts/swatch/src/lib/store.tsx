import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  img, ME_ID, PRODUCTS, SEED_ACTIVITY, SEED_BOARDS, SEED_LOOKS, SEED_REVIEWS, SEED_USERS,
  type Activity, type Board, type Look, type Pin, type Product, type Review, type ShelfStatus, type User,
} from './data';
import { SKINCARE_DEMO_ACTIVITY, SKINCARE_DEMO_BOARDS, SKINCARE_DEMO_REVIEWS, SKINCARE_DEMO_SHELVES } from './skincare-demo';
import { useUser } from '@clerk/react';
import { useLocation } from 'wouter';
import type { Dispatch, SetStateAction } from 'react';
import { type NewProductInput } from './product-import';
import { getGetMemberSocialQueryKey, getListProductCatalogQueryKey, getListReviewsQueryKey, useBlockMember, useDeleteMyReview, useFollowMember, useGetMemberSocial, useImportMyReviews, useListReviews, useListProductCatalog, useListProductListingDetails, useListProductMetadataOverrides, useRegisterCatalogProduct, useRemoveMemberFollower, useSaveReview, useUnblockMember, useUnfollowMember, type CatalogProduct, type MemberReview } from '@workspace/api-client-react';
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
}

const KEY = 'swatch:v1';
const bundledReviewIds = new Set([...SEED_REVIEWS, ...SKINCARE_DEMO_REVIEWS].map(review => review.id));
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

export type RatingInput = { rating: number; shade?: string; tags: string[]; text: string };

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
      .map(({ productId, rating, shade, tags, text }) => ({ productId, rating, ...(shade ? { shade } : {}), tags, text }));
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

  const me = s.users.find((u) => u.id === ME_ID)!;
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
  })), [sharedReviews.data, user?.id]);
  const reviewList = useMemo(() => {
    const samples = s.reviews.filter((review) => review.sample);
    const remoteProducts = new Set(remoteReviews.filter((review) => review.userId === ME_ID).map((review) => review.productId));
    const localOwn = s.reviews.filter((review) => review.userId === ME_ID && !review.sample && !remoteProducts.has(review.productId));
    const byId = new Map([...samples, ...localOwn, ...remoteReviews].map(review => [review.id, review]));
    return [...byId.values()];
  }, [s.reviews, remoteReviews]);
  const userMap = useMemo(() => {
    const mapped = Object.fromEntries(s.users.map((u) => [u.id, u]));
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
    return mapped;
  }, [s.users, remoteReviews, me, memberSocial.data]);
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

  const rememberProduct = (product: Product, status: ShelfStatus | null = null) => {
    if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before adding a product.'); }
    const current = latestState.current;
    const next: State = {
      ...current,
      customProducts: PRODUCTS.some(p => p.id === product.id) ? current.customProducts : [
        ...(current.customProducts ?? []).filter(p => p.id !== product.id), product,
      ],
      users: status ? current.users.map(u => u.id === ME_ID ? { ...u, shelf: { ...u.shelf, [product.id]: status } } : u) : current.users,
    };
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { throw new Error('The product exists in the catalog, but this browser could not save your selection. Free some storage and retry.'); }
    latestState.current = next;
    setS(next);
    return product;
  };

  const actions = {
    rememberProduct,
    async addProduct(input: NewProductInput, status: ShelfStatus | null = 'wishlist', options?: { sourceUrls?: string[]; confirmDistinct?: boolean }): Promise<Product> {
      if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before adding a product.'); }
      const result = await register.mutateAsync({ data: { product: { ...input, domain: input.domain ?? 'makeup' }, ...options } });
      const product: Product | undefined = result.product ?? products.find(p => p.id === result.id);
      if (!product) throw new Error('This catalog product needs a newer app version. Refresh and try again.');
      // Cache public metadata before the caller navigates or opens a review.
      if (result.product) queryClient.setQueryData<CatalogProduct[]>(getListProductCatalogQueryKey(), old => [
        ...(old ?? []).filter(p => p.id !== result.id), result.product!,
      ]);
      const currentStatus = latestState.current.users.find(u => u.id === ME_ID)?.shelf[product.id];
      return rememberProduct(product, result.duplicate ? currentStatus ?? status : status);
    },
    async rate(pid: string, input: RatingInput) {
      if (!isSignedIn) { navigate('/sign-in'); throw new Error('Sign in before writing a review.'); }
      const saved = await saveReviewMutation.mutateAsync({ data: { productId: pid, ...input } });
      queryClient.setQueryData<MemberReview[]>(getListReviewsQueryKey(), old => [
        saved, ...(old ?? []).filter(review => !(review.authorId === user?.id && review.productId === pid)),
      ]);
      setS((st) => {
        const users = st.users.map((u) => {
          if (u.id !== ME_ID) return u;
          const cur = u.shelf[pid];
          let next: ShelfStatus = cur && cur !== 'wishlist' ? cur : 'owned';
          if (input.tags.includes('Holy Grail')) next = 'holygrail';
          return { ...u, shelf: { ...u.shelf, [pid]: next } };
        });
        return { ...st, users, activity: [log({ kind: 'rated', productId: pid, rating: input.rating, text: input.text }), ...st.activity] };
      });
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
    setShelf(pid: string, status: ShelfStatus | null) {
      setS((st) => ({
        ...st,
        users: st.users.map((u) => {
          if (u.id !== ME_ID) return u;
          const shelf = { ...u.shelf };
          if (status) shelf[pid] = status; else delete shelf[pid];
          return { ...u, shelf, topShelf: status && status !== 'wishlist' ? u.topShelf : u.topShelf.filter((x) => x !== pid) };
        }),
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
    setProfilePins(pins: Pin[]) { patchMe((u) => ({ ...u, profilePins: pins })); },
    addProfilePin(pin: Pin) { patchMe((u) => ({ ...u, profilePins: [pin, ...u.profilePins] })); },
    removeProfilePin(id: string) { patchMe((u) => ({ ...u, profilePins: u.profilePins.filter((p) => p.id !== id) })); },
    createBoard(b: Omit<Board, 'id' | 'ownerId' | 'createdAt' | 'pins'> & { pins?: Pin[] }) {
      const board: Board = { pins: [], ...b, id: uid('b'), ownerId: ME_ID, createdAt: Date.now() };
      setS((st) => ({ ...st, boards: [board, ...st.boards], activity: [log({ kind: 'board', boardId: board.id }), ...st.activity] }));
      return board;
    },
    updateBoard(id: string, patch: Partial<Board>) {
      setS((st) => ({ ...st, boards: st.boards.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
    },
    deleteBoard(id: string) {
      setS((st) => ({ ...st, boards: st.boards.filter((b) => b.id !== id) }));
      patchMe((u) => (u.featuredBoard === id ? { ...u, featuredBoard: undefined } : u));
    },
    addPin(boardId: string, pin: Omit<Pin, 'id'>) {
      setS((st) => ({ ...st, boards: st.boards.map((b) => (b.id === boardId ? { ...b, pins: [{ ...pin, id: uid('p') }, ...b.pins] } : b)) }));
    },
    removePin(boardId: string, pinId: string) {
      setS((st) => ({ ...st, boards: st.boards.map((b) => (b.id === boardId ? { ...b, pins: b.pins.filter((p) => p.id !== pinId) } : b)) }));
    },
    createLook(l: Omit<Look, 'id' | 'ownerId' | 'createdAt'>) {
      const look: Look = { ...l, id: uid('l'), ownerId: ME_ID, createdAt: Date.now() };
      setS((st) => ({ ...st, looks: [look, ...st.looks], activity: [log({ kind: 'look', lookId: look.id }), ...st.activity] }));
      return look;
    },
    deleteLook(id: string) { setS((st) => ({ ...st, looks: st.looks.filter((l) => l.id !== id) })); },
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
    ...s.users,
    ...Object.values(userMap).filter(person => person.id !== ME_ID && !s.users.some(user => user.id === person.id)),
  ];
  return {
    ...s, users: discoverUsers, following, memberSocialLoading: memberSocial.isPending, reviews: reviewList, activity, products,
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
