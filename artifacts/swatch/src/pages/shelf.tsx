import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutGrid, Link2, List } from 'lucide-react';
import { cn } from '@/lib/utils';
import { img, type ShelfStatus, type User } from '@/lib/data';
import { useStore } from '@/lib/store';
import { DomainToggle, inDomain, type DomainFilter } from '@/components/beauty';
import { BackBar, Btn, Chip, Empty, Eyebrow, Img, Stars, STATUS_LABEL, useUI } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

const FILTERS: { k: 'all' | ShelfStatus | 'rated'; label: string; empty: string }[] = [
  { k: 'all', label: 'All Products', empty: 'Your vanity is waiting. Add your first favorite.' },
  { k: 'owned', label: 'Owned', empty: 'Nothing on the vanity yet.' },
  { k: 'rated', label: 'Rated', empty: 'No rated products yet.' },
  { k: 'wishlist', label: 'Wishlist', empty: 'Pretty things you are dreaming about. Bookmark one to start.' },
  { k: 'holygrail', label: 'Holy Grails', empty: 'No holy grails yet. The right one will find you.' },
  { k: 'empty', label: 'Empties', empty: 'No empties. Finish a lipstick, sunscreen, or shampoo and log it here.' },
];

export function ShelfView({ user, editable }: { user: User; editable?: boolean }) {
  const { reviews, stats, productMap } = useStore();
  const ui = useUI();
  const { t } = useLanguage();
  const [f, setF] = useState<(typeof FILTERS)[number]['k']>('all');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [dom, setDom] = useState<DomainFilter>('all');
  const entries = Object.entries(user.shelf);
  const ratedReviews = reviews.filter((r) => r.userId === user.id && r.moderationStatus !== 'hidden');
  const entriesForFilter: [string, ShelfStatus | 'rated'][] = f === 'rated'
    ? [
      ...entries.filter(([id]) => ratedReviews.some((review) => review.productId === id)),
      ...ratedReviews.filter((review) => !user.shelf[review.productId]).map((review): [string, 'rated'] => [review.productId, 'rated']),
    ]
    : entries;
  const items = entriesForFilter
    .map(([id, s]) => ({ p: productMap[id], s, r: ratedReviews.find((r) => r.productId === id) }))
    .filter((x) => x.p && inDomain(x.p, dom))
    .filter(({ s, r }) => f === 'all' || (f === 'rated' ? !!r : s === f || (f === 'owned' && s === 'holygrail')));
  const summary = [
    { l: 'Owned', v: entries.filter(([, s]) => s === 'owned' || s === 'holygrail').length, filter: 'owned' as const },
    { l: 'Rated', v: ratedReviews.length, filter: 'rated' as const },
    { l: 'Holy grails', v: entries.filter(([, s]) => s === 'holygrail').length, filter: 'holygrail' as const },
    { l: 'Wishlist', v: entries.filter(([, s]) => s === 'wishlist').length, filter: 'wishlist' as const },
  ];
  const open = (id: string) => ui.open({ t: 'shelf', pid: id });
  const fe = FILTERS.find((x) => x.k === f)!;
  const shelfLabel = (status: ShelfStatus | 'rated') => status === 'rated' ? 'Rated' : STATUS_LABEL[status];

  return (
    <Localized>
    <div>
      <div className="grid grid-cols-2 overflow-hidden rounded-[18px] border border-current/10 min-[380px]:grid-cols-4">
        {summary.map((s, i) => (
          <button
            key={s.l}
            type="button"
            onClick={() => setF(s.filter)}
            aria-pressed={f === s.filter}
            aria-label={t(`Show ${s.l.toLocaleLowerCase()} products`)}
            className={cn('border-current/10 px-2 py-3 text-center transition hover:bg-espresso/[0.04] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-rose', i % 2 === 1 && 'border-l', i >= 2 && 'border-t min-[380px]:border-t-0', i === 2 && 'min-[380px]:border-l')}
            data-testid={`button-summary-${s.l.toLocaleLowerCase().replaceAll(' ', '-')}`}
          >
            <span className="serif block text-[22px] leading-none min-[380px]:text-[26px]" data-testid={`text-summary-${s.l}`}>{s.v}</span>
            <span className="eyebrow mt-1 block break-words text-[8.5px] !tracking-[0.1em] opacity-70 min-[380px]:!tracking-[0.18em]">{s.l}</span>
          </button>
        ))}
      </div>
      <DomainToggle value={dom} onChange={setDom} className="mt-4" testPrefix="shelf" />
      <div className="mt-3 flex items-center gap-2">
        <div className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {FILTERS.map((x) => <Chip key={x.k} active={f === x.k} onClick={() => setF(x.k)} testId={`chip-shelf-${x.k}`}>{x.label}</Chip>)}
        </div>
        <div className="flex shrink-0 rounded-full border border-current/15 p-0.5">
          <button onClick={() => setView('grid')} className={cn('flex h-9 w-9 items-center justify-center rounded-full', view === 'grid' && 'bg-espresso text-ivory')} data-testid="button-view-grid" aria-label={t('Grid view')}><LayoutGrid className="h-3.5 w-3.5" /></button>
          <button onClick={() => setView('list')} className={cn('flex h-9 w-9 items-center justify-center rounded-full', view === 'list' && 'bg-espresso text-ivory')} data-testid="button-view-list" aria-label={t('List view')}><List className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      {f === 'wishlist' && items.length > 0 && <p className="serif mt-4 text-[17px] italic opacity-80">Pretty things you are dreaming about.</p>}

      <AnimatePresence mode="wait">
        <motion.div key={`${f}-${view}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="mt-4">
          {items.length === 0 ? (
            <Empty title={fe.empty} img={img('m-vanity')} action={editable ? <Btn size="sm" onClick={() => ui.open({ t: 'pick', then: 'shelf' })} data-testid="button-shelf-add-first">Add a product</Btn> : undefined} />
          ) : view === 'grid' ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
              {items.map(({ p, s, r }, i) => {
                const body = (
                  <>
                    <div className="relative overflow-hidden rounded-[14px] bg-card">
                      <Img src={p.img} alt={p.name} ratio={1.15} className={cn(s === 'empty' && 'opacity-60 grayscale-[40%]')} />
                      <span className={cn('absolute left-2 top-2 rounded-[4px] px-1.5 py-[2px] text-[9.5px] font-bold uppercase tracking-[0.12em]', s === 'holygrail' ? 'bg-butter text-espresso' : s === 'wishlist' ? 'bg-blush text-espresso' : s === 'empty' ? 'bg-espresso text-ivory' : 'bg-ivory/90 text-espresso')}>{shelfLabel(s)}</span>
                    </div>
                    <div className="mt-2 text-left">
                      <div className="eyebrow text-[9px] opacity-70">{p.brand}</div>
                      <div className="line-clamp-1 text-[13.5px]">{p.name}</div>
                      <div className="mt-1 flex items-center gap-1 text-[11px]">{r ? <><Stars value={r.rating} size={10} /> <span className="opacity-70">yours</span></> : <span className="opacity-60">{stats(p.id).count > 0 ? <>Not rated by {editable ? 'you' : 'them'} &middot; {stats(p.id).avg.toFixed(1)} avg</> : 'Not rated yet'}</span>}</div>
                    </div>
                  </>
                );
                return (
                  <motion.div key={p.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 12) * 0.025 }}>
                    {editable ? <button className="block w-full" onClick={() => open(p.id)} data-testid={`card-shelf-${p.id}`}>{body}</button> : <Link href={`/product/${p.id}`} className="block" data-testid={`card-shelf-${p.id}`}>{body}</Link>}
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-current/10 rounded-[18px] border border-current/10">
              {items.map(({ p, s, r }) => {
                const body = (
                  <>
                    <Img src={p.img} alt={p.name} className="h-12 w-12 shrink-0 rounded-[10px]" />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="eyebrow block text-[9px] opacity-70">{p.brand} &middot; {p.type}</span>
                      <span className="block truncate text-[14px]">{p.name}</span>
                    </span>
                    {r && <span className="serif text-[15px]">{r.rating.toFixed(1)}</span>}
                    <span className="w-[74px] text-right text-[10.5px] font-semibold uppercase tracking-[0.1em] opacity-70">{shelfLabel(s)}</span>
                  </>
                );
                return editable
                  ? <button key={p.id} onClick={() => open(p.id)} className="flex items-center gap-3 p-2.5" data-testid={`row-shelf-${p.id}`}>{body}</button>
                  : <Link key={p.id} href={`/product/${p.id}`} className="flex items-center gap-3 p-2.5" data-testid={`row-shelf-${p.id}`}>{body}</Link>;
              })}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
    </Localized>
  );
}

export default function ShelfPage() {
  const { me } = useStore();
  const ui = useUI();
  const [, nav] = useLocation();
  return (
    <Localized>
    <div>
      <div className="md:hidden"><BackBar title="" right={<Btn size="sm" variant="line" onClick={() => ui.open({ t: 'pick', then: 'shelf' })} data-testid="button-shelf-add">Add</Btn>} /></div>
      <div className="px-5 pt-2 md:pt-8">
        <Eyebrow>Personal collection</Eyebrow>
        <h1 className="mb-1 mt-1 text-[34px] font-light leading-none min-[380px]:text-[40px] md:text-[52px]">My Beauty <em>Shelf</em></h1>
        <p className="serif mb-3 text-[16px] italic text-cocoa">Tap anything to rate, move, pin, or retire it.</p>
        <button onClick={() => nav('/products/add')} data-testid="button-shelf-add-link" className="mb-5 flex w-full items-center gap-3 rounded-[16px] border border-dashed border-espresso/20 p-3 text-left transition hover:bg-espresso/[0.03] active:scale-[0.99]">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-sage/45"><Link2 className="h-4 w-4" strokeWidth={1.6} /></span>
          <span><span className="serif block text-[16px] leading-tight">Add product by link</span><span className="text-[12px] text-cocoa">Not in Swatch yet? Paste where you bought it.</span></span>
        </button>
        <ShelfView user={me} editable />
      </div>
    </div>
    </Localized>
  );
}
