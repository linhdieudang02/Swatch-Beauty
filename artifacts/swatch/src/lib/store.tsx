import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ME_ID, PRODUCTS, SEED_ACTIVITY, SEED_BOARDS, SEED_LOOKS, SEED_REVIEWS, SEED_USERS,
  type Activity, type Board, type Look, type Pin, type Product, type Review, type ShelfStatus, type User,
} from './data';
import { SKINCARE_DEMO_ACTIVITY, SKINCARE_DEMO_BOARDS, SKINCARE_DEMO_REVIEWS, SKINCARE_DEMO_SHELVES } from './skincare-demo';

interface State {
  skincareDemoAdded?: boolean;
  users: User[];
  following: string[];
  reviews: Review[];
  boards: Board[];
  looks: Look[];
  activity: Activity[];
  savedLooks: string[];
}

const KEY = 'swatch:v1';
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
  boards: SEED_BOARDS,
  looks: SEED_LOOKS,
  activity: SEED_ACTIVITY,
  savedLooks: [],
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as State;
      return includeSkincareDemo({ ...seed(), ...saved, skincareDemoAdded: saved.skincareDemoAdded ?? false });
    }
  } catch {
    /* ignore */
  }
  return seed();
}

export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 9)}`;

export type RatingInput = { rating: number; shade?: string; tags: string[]; text: string };

function useStoreValue() {
  const [s, setS] = useState<State>(load);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ }
  }, [s]);

  const me = s.users.find((u) => u.id === ME_ID)!;
  const userMap = useMemo(() => Object.fromEntries(s.users.map((u) => [u.id, u])), [s.users]);
  const productMap = useMemo(() => Object.fromEntries(PRODUCTS.map((p) => [p.id, p])) as Record<string, Product>, []);

  const log = (a: Omit<Activity, 'id' | 'createdAt' | 'userId'>): Activity => ({ ...a, id: uid('a'), userId: ME_ID, createdAt: Date.now() });

  const patchMe = useCallback((fn: (u: User) => User) => {
    setS((st) => ({ ...st, users: st.users.map((u) => (u.id === ME_ID ? fn(u) : u)) }));
  }, []);

  const stats = useCallback((pid: string) => {
    const p = productMap[pid];
    const rs = s.reviews.filter((r) => r.productId === pid);
    const sum = rs.reduce((a, r) => a + r.rating, 0);
    const count = p.baseCount + rs.length;
    const avg = count ? (p.baseRating * p.baseCount + sum) / count : 0;
    return { avg: Math.round(avg * 10) / 10, count, reviews: rs };
  }, [s.reviews, productMap]);

  const rank = useCallback((pid: string) => {
    const p = productMap[pid];
    const peers = PRODUCTS.filter((x) => x.category === p.category).map((x) => ({ id: x.id, avg: stats(x.id).avg })).sort((a, b) => b.avg - a.avg);
    return { pos: peers.findIndex((x) => x.id === pid) + 1, of: peers.length };
  }, [productMap, stats]);

  const actions = {
    rate(pid: string, input: RatingInput) {
      setS((st) => {
        const existing = st.reviews.find((r) => r.userId === ME_ID && r.productId === pid);
        const reviews = existing
          ? st.reviews.map((r) => (r === existing ? { ...r, ...input, createdAt: Date.now() } : r))
          : [{ id: uid('r'), userId: ME_ID, productId: pid, createdAt: Date.now(), ...input }, ...st.reviews];
        const users = st.users.map((u) => {
          if (u.id !== ME_ID) return u;
          const cur = u.shelf[pid];
          let next: ShelfStatus = cur && cur !== 'wishlist' ? cur : 'owned';
          if (input.tags.includes('Holy Grail')) next = 'holygrail';
          return { ...u, shelf: { ...u.shelf, [pid]: next } };
        });
        return { ...st, reviews, users, activity: [log({ kind: 'rated', productId: pid, rating: input.rating, text: input.text }), ...st.activity] };
      });
    },
    deleteReview(pid: string) {
      setS((st) => ({ ...st, reviews: st.reviews.filter((r) => !(r.userId === ME_ID && r.productId === pid)) }));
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
    toggleFollow(id: string) {
      setS((st) => {
        const on = st.following.includes(id);
        return {
          ...st,
          following: on ? st.following.filter((x) => x !== id) : [...st.following, id],
          users: st.users.map((u) => (u.id === id ? { ...u, followers: u.followers + (on ? -1 : 1) } : u)),
        };
      });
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
    reset() { localStorage.removeItem(KEY); setS(seed()); },
  };

  return { ...s, me, userMap, productMap, stats, rank, actions, myReview: (pid: string) => s.reviews.find((r) => r.userId === ME_ID && r.productId === pid) };
}

type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const v = useStoreValue();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx)!;
