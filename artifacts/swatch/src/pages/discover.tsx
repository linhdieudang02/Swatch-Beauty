import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { Link2, Search, SlidersHorizontal, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AESTHETICS, FINISHES, ME_ID, getProductDomain, type Product, type User } from '@/lib/data';
import { useStore } from '@/lib/store';
import { profileTraitTags } from '@/lib/profile-traits';
import { formatProductPrice } from '@/lib/product-import';
import { recommendPeople, recommendProducts, type ProductRecommendation } from '@/lib/recommendations';
import { listedSkinTypes, listedHairTypes, listedConcerns, listedNotes } from '@/lib/listing-tags';
import { DomainToggle, catsFor, inDomain, type DomainFilter } from '@/components/beauty';
import { Localized, useLanguage } from '@/lib/i18n';
import { Avatar, BackBar, BoardCard, Btn, Chip, Empty, Eyebrow, Img, Masonry, ProductCard, SectionHead, Sheet, Tag, compact, useUI } from '@/components/kit';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { listMembers, useGetMemberSocial } from '@workspace/api-client-react';
import { DirectoryMemberCard } from '@/components/directory-member-card';
import { flattenMemberDirectoryPages, isInvalidMemberDirectoryCursorError, memberDirectoryParams } from '@/lib/member-directory';

const TABS = ['For You', 'Products', 'Looks', 'Community boards', 'People'] as const;
type Tab = (typeof TABS)[number];
const uniq = (xs: string[]) => Array.from(new Set(xs)).sort();
const PRICES = [{ l: 'Under $20', min: 0, max: 20 }, { l: '$20 to $40', min: 20, max: 40 }, { l: '$40 to $70', min: 40, max: 70 }, { l: '$70+', min: 70, max: 9999 }];

interface Filters { cats: string[]; brands: string[]; price: number | null; minRating: number; finishes: string[]; aesthetics: string[]; skinTypes: string[]; hairTypes: string[]; concerns: string[]; retailers: string[]; notes: string[]; families: string[] }
const EMPTY: Filters = { cats: [], brands: [], price: null, minRating: 0, finishes: [], aesthetics: [], skinTypes: [], hairTypes: [], concerns: [], retailers: [], notes: [], families: [] };
type ListKey = 'cats' | 'brands' | 'finishes' | 'aesthetics' | 'skinTypes' | 'hairTypes' | 'concerns' | 'retailers' | 'notes' | 'families';

export function PersonCard({ u, matchReason }: { u: User; matchReason?: string }) {
  const { following, actions, boards, remoteMemberIds } = useStore();
  const social = useGetMemberSocial(u.id, { query: { enabled: remoteMemberIds.has(u.id), staleTime: 15_000, refetchOnWindowFocus: true } });
  const { t } = useLanguage();
  const on = social.data?.isFollowing ?? following.includes(u.id);
  const ui = useUI();
  const toggle = async () => {
    try { await actions.toggleFollow(u.id, on); }
    catch { ui.toast('Could not update follow', 'Please retry in a moment'); }
  };
  const b = boards.find((x) => x.id === u.featuredBoard) ?? boards.find((x) => x.ownerId === u.id);
  const imgs = b ? [b.cover, ...u.banner].slice(0, 3) : u.banner.slice(0, 3);
  return (
    <div className="overflow-hidden rounded-[20px] paper" style={{ background: u.theme.bg, color: u.theme.ink }} data-testid={`card-person-${u.id}`}>
      <Link href={`/u/${u.id}`} className="block">
        <div className="grid h-[104px] grid-cols-3 gap-[2px]">{imgs.map((im, i) => <Img key={i} src={im} alt="" className="h-full" />)}</div>
        <div className="-mt-7 px-4">
          <span className="inline-block rounded-full p-[3px]" style={{ background: u.theme.bg }}><Avatar user={u} size={52} /></span>
          <div className="serif text-[19px] leading-tight">{u.name}</div>
          <div className="text-[12px] opacity-70">@{social.data?.profile.handle ?? u.handle} &middot; {compact(social.data?.followers.length ?? 0)} {t('followers')}</div>
          <div className="mt-2 flex flex-wrap gap-1">{profileTraitTags(u.beautyTraits).filter(({ key }) => u.beautyTraits?.[key]).map(({ key, text }) => <span key={key} className="rounded-[4px] px-1.5 py-[2px] text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ background: u.theme.soft }}>{text}</span>)}</div>
        </div>
      </Link>
      <div className="p-4 pt-3">
        {matchReason && <p className="mb-3 text-[11px] font-semibold" data-testid={`text-profile-match-${u.id}`}>{t('Profile match')} · {matchReason}</p>}
        {u.id !== ME_ID && (
          <button onClick={() => void toggle()} data-testid={`button-follow-${u.id}`}
            className="h-9 w-full rounded-full text-[13px] font-semibold transition active:scale-95"
            style={on ? { border: `1px solid ${u.theme.ink}33`, color: u.theme.ink } : { background: u.theme.ink, color: u.theme.bg }}>
            {t(on ? 'Following' : 'Follow')}
          </button>
        )}
      </div>
    </div>
  );
}

export default function DiscoverPage() {
  const { users, looks, boards, stats, products: catalog, me, authMemberId, following, memberSocialLoading, actions } = useStore();
  const { t } = useLanguage();
  const ui = useUI();
  const BRANDS = uniq(catalog.map(p => p.brand).filter(Boolean));
  const SKIN_TYPES = uniq(catalog.flatMap(listedSkinTypes));
  const HAIR_TYPES = uniq(catalog.flatMap(listedHairTypes));
  const RETAILERS = uniq(catalog.flatMap(p => (p.retailers ?? []).map(r => r.name)));
  const initialQ = new URLSearchParams(window.location.search).get('q') ?? '';
  const [q, setQ] = useState(initialQ);
  const [tab, setTab] = useState<Tab>(initialQ ? 'Products' : 'For You');
  const [f, setF] = useState<Filters>(EMPTY);
  const [showF, setShowF] = useState(false);
  const [pendingDirectoryFollows, setPendingDirectoryFollows] = useState<Set<string>>(() => new Set());
  const [dom, setDom] = useState<DomainFilter>('all');
  const directorySearch = q.trim();
  const directoryQueryKey = ['member-directory', authMemberId, directorySearch] as const;
  const queryClient = useQueryClient();
  const directory = useInfiniteQuery({
    queryKey: directoryQueryKey,
    queryFn: ({ pageParam }) => listMembers(memberDirectoryParams(directorySearch, pageParam)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: !!authMemberId && tab === 'People',
    staleTime: 15_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
  const directoryMembers = flattenMemberDirectoryPages(directory.data?.pages);
  const invalidDirectoryCursor = isInvalidMemberDirectoryCursorError(directory.error);
  const restartDirectory = () => {
    void queryClient.resetQueries({ queryKey: directoryQueryKey, exact: true });
  };
  const toggleDirectoryFollow = async (memberId: string, isFollowing: boolean) => {
    setPendingDirectoryFollows((current) => new Set(current).add(memberId));
    try {
      await actions.toggleFollow(memberId, isFollowing);
      await queryClient.invalidateQueries({ queryKey: ['member-directory', authMemberId] });
    } catch {
      ui.toast('Could not update follow', 'Please retry in a moment');
    } finally {
      setPendingDirectoryFollows((current) => {
        const next = new Set(current);
        next.delete(memberId);
        return next;
      });
    }
  };
  const NOTES = uniq(catalog.filter(p => inDomain(p, dom)).flatMap(listedNotes));
  const FAMILIES = uniq(catalog.filter(p => inDomain(p, dom)).flatMap(p => p.listingDetails?.fragranceFamily ?? []));
  const CONCERNS = uniq(catalog.filter(p => inDomain(p, dom)).flatMap(listedConcerns));
  const [, nav] = useLocation();
  const pickDom = (d: DomainFilter) => { setDom(d); setF((x) => ({ ...x, cats: x.cats.filter((c) => catsFor(d).includes(c)), finishes: d === 'all' || d === 'makeup' ? x.finishes : [], aesthetics: d === 'all' || d === 'makeup' ? x.aesthetics : [], skinTypes: d === 'all' || d === 'skincare' || d === 'makeup' ? x.skinTypes : [], hairTypes: d === 'all' || d === 'haircare' ? x.hairTypes : [], concerns: [], notes: d === 'all' || d === 'fragrance' ? x.notes : [], families: d === 'all' || d === 'fragrance' ? x.families : [] })); };
  const activeCount = f.cats.length + f.brands.length + (f.price !== null ? 1 : 0) + (f.minRating ? 1 : 0) + f.finishes.length + f.aesthetics.length + f.skinTypes.length + f.hairTypes.length + f.concerns.length + f.retailers.length + f.notes.length + f.families.length;

  const ql = q.trim().toLowerCase();
  const products = useMemo(() => catalog.filter((p) => {
    if (!inDomain(p, dom)) return false;
    const sk = p.skincare;
    const hair = p.haircare;
    const listingMatch = Object.values(p.listingDetails ?? {}).flat().join(' ').toLowerCase().includes(ql);
    if (ql && !listingMatch && !`${p.brand} ${p.name} ${p.type} ${p.category} ${getProductDomain(p)} ${p.fragranceNotes?.join(' ') ?? ''} ${getProductDomain(p) === 'makeup' ? p.finish : ''} ${p.aesthetics.join(' ')} ${sk ? [...sk.skinTypes, ...sk.concerns, ...sk.keyIngredients, sk.texture].join(' ') : ''} ${hair ? [...hair.hairTypes, ...hair.concerns, ...hair.keyIngredients, hair.texture].join(' ') : ''}`.toLowerCase().includes(ql)) return false;
    if (f.cats.length && !f.cats.includes(p.category)) return false;
    if (f.brands.length && !f.brands.includes(p.brand)) return false;
    if (f.price !== null) { const r = PRICES[f.price]; if (p.priceKnown === false || (p.currency && p.currency !== 'USD') || p.price < r.min || p.price >= r.max) return false; }
    if (f.minRating && stats(p.id).avg < f.minRating) return false;
    if (f.finishes.length && (getProductDomain(p) !== 'makeup' || !f.finishes.includes(p.finish))) return false;
    if (f.aesthetics.length && !p.aesthetics.some((a) => f.aesthetics.includes(a))) return false;
    if (f.skinTypes.length && !listedSkinTypes(p).some((x) => x === 'All skin types' || f.skinTypes.includes(x))) return false;
    if (f.hairTypes.length && !listedHairTypes(p).some(x => x === 'All hair types' || f.hairTypes.includes(x))) return false;
    if (f.concerns.length && !listedConcerns(p).some((x) => f.concerns.includes(x))) return false;
    if (f.notes.length && !listedNotes(p).some(x => f.notes.includes(x))) return false;
    if (f.families.length && !(p.listingDetails?.fragranceFamily ?? []).some(x => f.families.includes(x))) return false;
    if (f.retailers.length && !(p.retailers ?? []).some((r) => f.retailers.includes(r.name))) return false;
    return true;
  }), [ql, f, stats, dom, catalog]);
  const productRecommendations = useMemo(() => recommendProducts(products, me.beautyTraits), [products, me.beautyTraits]);
  const people = users.filter((u) => u.id !== ME_ID && (!ql || `${u.name} ${u.handle} ${u.tags.join(' ')} ${u.vibe} ${Object.values(u.beautyTraits ?? {}).join(' ')}`.toLowerCase().includes(ql)));
  const peopleRecommendations = useMemo(() => recommendPeople(people, me.beautyTraits), [people, me.beautyTraits]);
  const lks = looks.filter((l) => !ql || `${l.title} ${l.desc} ${l.tags.join(' ')} ${l.occasion}`.toLowerCase().includes(ql));
  const bds = boards.filter((b) => b.ownerId !== me.id && (!ql || `${b.title} ${b.desc} ${b.tags.join(' ')}`.toLowerCase().includes(ql)));
  const aes = AESTHETICS.filter((a) => !ql || a.name.toLowerCase().includes(ql));

  const toggle = (k: ListKey, v: string) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  return (
    <Localized>
    <div>
      <div className="sticky top-0 z-30 bg-ivory/92 px-5 pb-3 pt-4 backdrop-blur-md md:pt-7">
        <h1 className="mb-3 text-[34px] font-light leading-none md:text-[44px]">{t('Discover')}</h1>
        <div className="flex gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-espresso/12 bg-card px-4 focus-within:border-rose">
            <Search className="h-4 w-4 shrink-0 text-cocoa" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(tab === 'People' ? 'Search members by name or handle…' : 'Search makeup, skincare, haircare, fragrance…')} className="h-12 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-cocoa/70" data-testid="input-search" />
            {q && <button onClick={() => setQ('')} data-testid="button-clear-search"><X className="h-4 w-4 text-cocoa" /></button>}
          </div>
          <button onClick={() => setShowF(true)} data-testid="button-filters" aria-label={t('Filter products')} className={cn('relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition', activeCount ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/12 bg-card')}>
            <SlidersHorizontal className="h-4 w-4" />
            {activeCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose text-[10px] font-bold">{activeCount}</span>}
          </button>
        </div>
        {tab === 'Products' && <DomainToggle value={dom} onChange={pickDom} className="mt-3" testPrefix="discover" />}
        <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
          {TABS.map((t) => <Chip key={t} active={tab === t} onClick={() => setTab(t)} testId={`chip-tab-${t}`}>{t}</Chip>)}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.22 }} className="px-5 pt-3">
          {tab === 'For You' && (
            <div className="flex flex-col gap-12">
              {aes.length > 0 && (
                <section>
                  <SectionHead kicker="Discover by aesthetic" title="Pick an era" />
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {aes.map((a, i) => (
                      <Link key={a.slug} href={`/aesthetic/${a.slug}`} data-testid={`card-aesthetic-${a.slug}`} className={cn('group relative overflow-hidden rounded-[18px]', i % 3 === 0 ? 'aspect-[3/4]' : 'aspect-[4/4.4]')}>
                        <Img src={a.img} alt={a.name} className="absolute inset-0 transition-transform duration-700 group-hover:scale-105" />
                        <div className="absolute inset-0 bg-gradient-to-t from-espresso/70 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 p-3 text-ivory">
                          <div className="serif text-[22px] italic leading-none">{a.name}</div>
                          <div className="mt-1 line-clamp-2 text-[11.5px] text-ivory/80">{a.line}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
              <section>
                <SectionHead kicker="Profile-aware picks" title="Picked for your taste" action={<button onClick={() => setTab('Products')} className="text-[12.5px] font-semibold underline underline-offset-4" data-testid="button-see-products">{t('See all')}</button>} />
                <p className="mb-3 text-[11px] leading-relaxed text-cocoa">{t('Skin and hair matches use the listed product details; fragrance matches use listed notes. Body type only helps find people with similar profiles, not products. Suggestions are not safety or fit advice, and missing details never hide products.')}</p>
                <RecommendedProducts items={productRecommendations.slice(0, 8)} />
              </section>
              <section>
                <SectionHead kicker="Discover people" title="Vanities worth a look" />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{peopleRecommendations.map(({ user, reasons }) => <PersonCard key={user.id} u={user} matchReason={reasons.join(' · ') || undefined} />)}</div>
              </section>
            </div>
          )}
          {tab === 'Products' && (
            <>
              {activeCount > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {[...f.cats, ...f.brands, ...f.finishes, ...f.aesthetics, ...f.skinTypes, ...f.hairTypes, ...f.concerns, ...f.retailers, ...f.notes, ...f.families].map((x) => <Tag key={x}>{x}</Tag>)}
                  {f.price !== null && <Tag tone="butter">{PRICES[f.price].l}</Tag>}
                  {f.minRating > 0 && <Tag tone="sage">{f.minRating}+ stars</Tag>}
                  <button onClick={() => setF(EMPTY)} className="min-h-9 px-1 text-[12px] font-semibold underline underline-offset-4" data-testid="button-clear-filters">Clear</button>
                </div>
              )}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><Eyebrow>{products.length} {t('products')}</Eyebrow><button onClick={() => nav('/products/add')} data-testid="button-discover-add-link" className="inline-flex min-h-10 items-center gap-1.5 text-[12.5px] font-semibold underline underline-offset-4"><Link2 className="h-3.5 w-3.5" />{t('Add product by link')}</button></div>
              {products.length ? <ProductGrid list={productRecommendations.map(({ product }) => product)} /> : <Empty title="No swatches match." line="Loosen a filter, switch beauty categories, or try a brand you love." action={<div className="flex gap-2"><Btn variant="line" size="sm" onClick={() => { setF(EMPTY); setQ(''); }}>Reset</Btn><Btn size="sm" onClick={() => nav('/products/add')} data-testid="button-empty-add-link">Add by link</Btn></div>} />}
            </>
          )}
          {tab === 'Looks' && (lks.length ? (
            <Masonry>
              {lks.map((l, i) => (
                <Link key={l.id} href={`/look/${l.id}`} data-testid={`card-look-${l.id}`} className="group block">
                  <Img src={l.img} alt={l.title} ratio={[1.4, 1.15, 1.3][i % 3]} className="rounded-[16px]" />
                  <div className="serif mt-2 text-[16px] leading-tight">{l.title}</div>
                  <Eyebrow className="mt-0.5 text-[9px]">{l.occasion} &middot; {l.productIds.length} products</Eyebrow>
                </Link>
              ))}
            </Masonry>
          ) : <Empty title="No looks found." />)}
          {tab === 'Community boards' && (
            <section>
              <SectionHead kicker="From the community" title="Boards worth saving" />
              {bds.length ? <div className="grid grid-cols-2 gap-x-3 gap-y-6 lg:grid-cols-3">{bds.map((b) => <BoardCard key={b.id} board={b} />)}</div> : <Empty title="No community boards match." />}
            </section>
          )}
          {tab === 'People' && (
            <section>
              <SectionHead kicker="Member directory" title="Find your people" />
              {!authMemberId ? (
                <Empty title="Sign in to discover members." line="Member profiles are available to signed-in members." action={<Link href="/sign-in" className="font-semibold underline underline-offset-4" data-testid="link-sign-in-directory">Sign in</Link>} />
              ) : directory.isPending ? (
                <p className="py-8 text-center text-[13px] text-cocoa" data-testid="status-member-directory-loading">Loading member profiles…</p>
              ) : directory.isError && !directory.data ? (
                <Empty
                  title="Could not load member profiles."
                  line={invalidDirectoryCursor ? 'This page is no longer available. Restart the directory to continue; your search will be kept.' : 'The directory is temporarily unavailable.'}
                  action={<button onClick={invalidDirectoryCursor ? restartDirectory : () => void directory.refetch()} className="font-semibold underline underline-offset-4" data-testid={invalidDirectoryCursor ? 'button-restart-member-directory' : 'button-retry-member-directory'}>{invalidDirectoryCursor ? 'Restart directory' : 'Retry'}</button>}
                />
              ) : directoryMembers.length || directory.hasNextPage ? (
                <>
                  <p className="mb-3 text-[12px] text-cocoa" data-testid="text-member-directory-count">Showing {directoryMembers.length} members</p>
                  {directoryMembers.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{directoryMembers.map((member) => {
                    const isFollowing = following.includes(member.id);
                    return (
                      <DirectoryMemberCard
                        key={member.id}
                        member={member}
                        isFollowing={isFollowing}
                        isPending={pendingDirectoryFollows.has(member.id)}
                        isLoadingFollowState={memberSocialLoading}
                        onToggleFollow={() => void toggleDirectoryFollow(member.id, isFollowing)}
                      />
                    );
                  })}</div>}
                  {directory.hasNextPage && <div className="mt-5 text-center">
                    <button onClick={() => void directory.fetchNextPage()} disabled={directory.isFetchingNextPage} className="min-h-10 rounded-full border border-espresso/15 bg-card px-5 text-[13px] font-semibold disabled:opacity-60" data-testid="button-load-more-members">
                      {directory.isFetchingNextPage ? 'Loading members…' : 'Load more members'}
                    </button>
                  </div>}
                  {directory.isError && <p className="mt-3 text-center text-[12px] text-cocoa" data-testid="status-member-directory-more-error">
                    {invalidDirectoryCursor
                      ? <>This list can’t continue from its previous page. <button onClick={restartDirectory} className="font-semibold underline underline-offset-4" data-testid="button-restart-member-directory">Restart from the first page</button>; your search will be kept.</>
                      : <>Could not load more members. <button onClick={() => void directory.fetchNextPage()} className="font-semibold underline underline-offset-4">Retry</button></>}
                  </p>}
                </>
              ) : <Empty title={ql ? 'No members match your search.' : 'No members found yet.'} line="Try another name or handle." />}
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      <Sheet open={showF} onClose={() => setShowF(false)} kicker="Refine" title="Filters">
        <div className="mt-2"><DomainToggle value={dom} onChange={pickDom} testPrefix="filters" /></div>
        <FGroup title={dom === 'haircare' ? 'Haircare type' : dom === 'skincare' ? 'Skincare type' : dom === 'makeup' ? 'Makeup category' : 'Category'}>{catsFor(dom).map((c) => <Chip key={c} active={f.cats.includes(c)} onClick={() => toggle('cats', c)} testId={`chip-f-cat-${c}`}>{c}</Chip>)}</FGroup>
        {(dom === 'all' || dom === 'makeup') && <FGroup title="Makeup finish">{FINISHES.map((c) => <Chip key={c} active={f.finishes.includes(c)} onClick={() => toggle('finishes', c)} className="capitalize" testId={`chip-f-finish-${c}`}>{c}</Chip>)}</FGroup>}
        {(dom === 'all' || dom === 'skincare' || dom === 'makeup') && SKIN_TYPES.length > 0 && <FGroup title="Skin type">{SKIN_TYPES.map((c) => <Chip key={c} active={f.skinTypes.includes(c)} onClick={() => toggle('skinTypes', c)} testId={`chip-f-skintype-${c}`}>{c}</Chip>)}</FGroup>}
        {(dom === 'all' || dom === 'haircare') && HAIR_TYPES.length > 0 && <FGroup title="Hair type">{HAIR_TYPES.map((c) => <Chip key={c} active={f.hairTypes.includes(c)} onClick={() => toggle('hairTypes', c)} testId={`chip-f-hairtype-${c}`}>{c}</Chip>)}</FGroup>}
        {(dom === 'all' || dom === 'fragrance') && FAMILIES.length > 0 && <FGroup title="Fragrance family">{FAMILIES.map(c => <Chip key={c} active={f.families.includes(c)} onClick={() => toggle('families', c)} testId={`chip-f-family-${c}`}>{c}</Chip>)}</FGroup>}
        {(dom === 'all' || dom === 'fragrance') && NOTES.length > 0 && <FGroup title="Fragrance notes">{NOTES.map(c => <Chip key={c} active={f.notes.includes(c)} onClick={() => toggle('notes', c)} testId={`chip-f-note-${c}`}>{c}</Chip>)}</FGroup>}
        {CONCERNS.length > 0 && <FGroup title={dom === 'haircare' ? 'Hair concern' : dom === 'skincare' ? 'Skin concern' : 'Product concern'}>{CONCERNS.map((c) => <Chip key={c} active={f.concerns.includes(c)} onClick={() => toggle('concerns', c)} testId={`chip-f-concern-${c}`}>{c}</Chip>)}</FGroup>}
        {RETAILERS.length > 0 && <FGroup title="Sold at">{RETAILERS.map((c) => <Chip key={c} active={f.retailers.includes(c)} onClick={() => toggle('retailers', c)} testId={`chip-f-retailer-${c}`}>{c}</Chip>)}</FGroup>}
        <FGroup title="Price">{PRICES.map((p, i) => <Chip key={p.l} active={f.price === i} onClick={() => setF((x) => ({ ...x, price: x.price === i ? null : i }))} testId={`chip-f-price-${i}`}>{p.l}</Chip>)}</FGroup>
         <FGroup title="Rating">{[0, 4, 4.3, 4.5].map((r) => <Chip key={r} active={f.minRating === r} onClick={() => setF((x) => ({ ...x, minRating: r }))} testId={`chip-f-rating-${r}`}>{r ? `${r}+ ${t('stars')}` : t('Any')}</Chip>)}</FGroup>
        {(dom === 'all' || dom === 'makeup') && <FGroup title="Makeup aesthetic">{AESTHETICS.map((a) => <Chip key={a.slug} active={f.aesthetics.includes(a.name)} onClick={() => toggle('aesthetics', a.name)} testId={`chip-f-aes-${a.slug}`}>{a.name}</Chip>)}</FGroup>}
        <FGroup title="Brand">{BRANDS.map((b) => <Chip key={b} active={f.brands.includes(b)} onClick={() => toggle('brands', b)} testId={`chip-f-brand-${b}`}>{b}</Chip>)}</FGroup>
        <div className="sticky bottom-0 mt-4 flex gap-2 bg-ivory pt-2">
          <Btn variant="line" onClick={() => setF(EMPTY)} data-testid="button-reset-filters">Reset</Btn>
           <Btn className="flex-1" onClick={() => { setShowF(false); setTab('Products'); }} data-testid="button-apply-filters">{t('Show')} {products.length} {t('products')}</Btn>
        </div>
      </Sheet>
    </div>
    </Localized>
  );
}

function FGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-4">
      <Eyebrow className="mb-2">{title}</Eyebrow>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function ProductGrid({ list }: { list: Product[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {list.map((p, i) => (
        <motion.div key={p.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }}>
          <ProductCard p={p} note={<span className="ml-auto">{formatProductPrice(p)}</span>} />
        </motion.div>
      ))}
    </div>
  );
}

function RecommendedProducts({ items }: { items: ProductRecommendation[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {items.map(({ product, reasons }) => (
        <div key={product.id} data-testid={`card-recommendation-${product.id}`}>
          <ProductCard p={product} note={<span className="ml-auto">{formatProductPrice(product)}</span>} />
          {reasons.length > 0 && <p className="mt-1 text-[10.5px] leading-snug text-rosedeep">{reasons.join(' · ')}</p>}
        </div>
      ))}
    </div>
  );
}

export function AestheticPage() {
  const { slug } = useParams<{ slug: string }>();
  const { users, boards, looks, products } = useStore();
  const a = AESTHETICS.find((x) => x.slug === slug);
  if (!a) return <Localized><div><BackBar /><Empty title="That aesthetic does not exist yet." /></div></Localized>;
  const prods = products.filter((p) => p.aesthetics.includes(a.name));
  const bds = boards.filter((b) => b.tags.includes(a.name));
  const lks = looks.filter((l) => l.tags.includes(a.name));
  const ppl = users.filter((u) => u.id !== ME_ID && (u.tags.includes(a.name) || u.vibe === a.name));
  return (
    <Localized>
    <div>
      <div className="relative h-[52vh] min-h-[340px] overflow-hidden md:rounded-b-[28px]">
        <Img src={a.img} alt={a.name} className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-t from-espresso/80 via-espresso/10 to-espresso/20" />
        <div className="absolute inset-x-0 top-0"><BackBar transparent /></div>
        <div className="absolute inset-x-0 bottom-0 p-6 text-ivory">
          <div className="eyebrow text-butter">Aesthetic &middot; {prods.length} products</div>
          <h1 className="mt-2 break-anywhere text-[42px] font-light italic leading-[0.92] min-[380px]:text-[56px]">{a.name}</h1>
          <p className="serif mt-3 max-w-[380px] text-[17px] text-ivory/85">{a.line}</p>
        </div>
      </div>
      <div className="flex flex-col gap-12 px-5 pt-8">
        <section><SectionHead kicker="The essentials" title="Products" /><ProductGrid list={prods} /></section>
        {lks.length > 0 && (
          <section>
            <SectionHead kicker="Looks" title={`${a.name}, worn`} />
            <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5">
              {lks.map((l) => (
                <Link key={l.id} href={`/look/${l.id}`} className="w-[200px] shrink-0" data-testid={`card-aes-look-${l.id}`}>
                  <Img src={l.img} alt={l.title} ratio={1.3} className="rounded-[16px]" />
                  <div className="serif mt-2 text-[16px]">{l.title}</div>
                </Link>
              ))}
            </div>
          </section>
        )}
        {bds.length > 0 && <section><SectionHead kicker="Moodboards" title="Boards in this mood" /><div className="grid grid-cols-2 gap-x-3 gap-y-6 lg:grid-cols-3">{bds.map((b) => <BoardCard key={b.id} board={b} />)}</div></section>}
        {ppl.length > 0 && <section><SectionHead kicker="People" title="Who does it best" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ppl.map((u) => <PersonCard key={u.id} u={u} />)}</div></section>}
      </div>
    </div>
    </Localized>
  );
}
