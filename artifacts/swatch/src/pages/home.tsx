import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { motion } from 'framer-motion';
import { Search, ArrowUpRight, Sparkles, ThumbsUp } from 'lucide-react';
import { ME_ID, PRODUCTS, TRENDS, type Activity } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Avatar, BoardCover, Chip, Empty, Eyebrow, HeartSave, Img, SectionHead, Stars, Tag, timeAgo, useUI } from '@/components/kit';
import { DomainToggle, catsFor, inDomain, type DomainFilter } from '@/components/beauty';
import { Wordmark } from '@/components/shell';
import { useUser } from '@/lib/auth-client';
import { cn } from '@/lib/utils';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomePage() {
  const { isSignedIn } = useUser();
  const { me, following, activity, userMap, productMap, products, stats, looks, boards } = useStore();
  const [cat, setCat] = useState<string>('All');
  const [dom, setDom] = useState<DomainFilter>('all');
  const pickDom = (d: DomainFilter) => { setDom(d); setCat('All'); };
  const okP = (pid?: string) => { if (!pid) return dom === 'all' && cat === 'All'; const p = productMap[pid]; return !!p && inDomain(p, dom) && (cat === 'All' || p.category === cat); };

  const feed = useMemo(() => activity
    .filter((a) => following.includes(a.userId))
    .filter((a) => (a.productId ? okP(a.productId) : dom === 'all' && cat === 'All'))
    .sort((a, b) => b.createdAt - a.createdAt),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [activity, following, cat, dom, productMap]);

  const obsessed = useMemo(() => products
    .filter((p) => inDomain(p, dom) && (cat === 'All' || p.category === cat))
    .map((p) => {
      const lovers = following.filter((u) => { const s = userMap[u]?.shelf[p.id]; return s === 'holygrail' || s === 'owned'; });
      const st = stats(p.id);
      return { p, lovers, avg: st.avg, rated: st.count > 0 };
    })
    .filter((x) => x.lovers.length > 0)
    .sort((a, b) => b.lovers.length - a.lovers.length || b.avg - a.avg)
    .slice(0, 8), [cat, dom, following, userMap, stats, products]);

  const circle = useMemo(() => {
    const ls = looks.filter((l) => following.includes(l.ownerId)).map((l) => ({ kind: 'look' as const, t: l.createdAt, l }));
    const bs = boards.filter((b) => following.includes(b.ownerId)).map((b) => ({ kind: 'board' as const, t: b.createdAt, b }));
    return [...ls, ...bs].sort((a, b) => b.t - a.t).slice(0, 8);
  }, [looks, boards, following]);

  return (
    <div>
      <header className="sticky top-0 z-30 bg-ivory/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-5 pt-4 md:pt-7">
          {isSignedIn ? <Link href="/profile" data-testid="link-home-avatar"><Avatar user={me} size={34} /></Link> : <Link href="/sign-up" className="text-xs font-semibold text-rosedeep">Join Swatch</Link>}
          <Wordmark className="hidden" />
          <Link href="/discover" data-testid="link-home-search" aria-label="Search Discover" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-espresso/5"><Search className="h-5 w-5" strokeWidth={1.6} /></Link>
        </div>
        <div className="px-5 pt-4"><DomainToggle value={dom} onChange={pickDom} testPrefix="home" /></div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 pb-3 pt-3">
          {['All', ...catsFor(dom)].map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(c)} testId={`chip-home-${c}`}>{c}</Chip>)}
        </div>
      </header>

      <section className="px-5 pb-6 pt-3">
        <Eyebrow>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Eyebrow>
        <h1 className="mt-2 text-[34px] font-light leading-[0.98] min-[380px]:text-[40px] md:text-[56px]">
          {isSignedIn ? <>{greeting()}, <em className="text-rosedeep">{me.name.split(' ')[0]}</em>.</> : <>Find your next <em className="text-rosedeep">favorite.</em></>}
        </h1>
        <p className="mt-2 max-w-[420px] text-[14px] text-cocoa">{isSignedIn ? `Your circle swatched ${feed.length} new things. From blush and barrier creams to wash-day favorites and fragrance, see what landed on their shelves.` : 'Discover makeup, skincare, haircare, and fragrance, explore sample beauty shelves, and join to start your own diary.'}</p>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] md:gap-8 md:px-5">
        <div className="min-w-0">
          <section className="px-5 md:px-0">
            <SectionHead kicker="Friends' recent activity" title="On the vanity this week" />
            {feed.length === 0 ? (
              <Empty title="Quiet in here." line="Follow a few people in Discover and their swatches will land here." action={<Link href="/discover" className="text-[13px] font-semibold underline underline-offset-4">Find your people</Link>} />
            ) : (
              <div className="flex flex-col gap-4">
                {feed.slice(0, 3).map((a, i) => <ActivityCard key={a.id} a={a} i={i} />)}
              </div>
            )}
          </section>

          <section className="mt-10 lg:hidden"><Obsessed items={obsessed} /></section>

          {feed.length > 3 && (
            <section className="mt-6 flex flex-col gap-4 px-5 md:px-0">
              {feed.slice(3, 10).map((a, i) => <ActivityCard key={a.id} a={a} i={i + 3} />)}
            </section>
          )}

          <section className="mt-12 px-5 md:px-0">
            <SectionHead kicker="From your circle" title="Boards and looks, fresh" />
            {circle.length === 0 ? <Empty title="Nothing new from your circle." line="Follow someone with taste you trust." /> : (
              <div className="masonry columns-2 lg:columns-3">
                {circle.map((c, i) => c.kind === 'look' ? (
                  <Link key={c.l.id} href={`/look/${c.l.id}`} data-testid={`card-circle-look-${c.l.id}`} className="group block">
                    <div className="relative overflow-hidden rounded-[16px]">
                      <Img src={c.l.img} alt={c.l.title} ratio={i % 3 === 0 ? 1.45 : 1.2} className="transition-transform duration-700 group-hover:scale-[1.03]" />
                      <div className="absolute left-2 top-2"><Tag tone="ivory">Look</Tag></div>
                    </div>
                    <div className="mt-2 flex items-center gap-2"><Avatar user={userMap[c.l.ownerId]} size={20} /><span className="serif text-[15px] leading-tight">{c.l.title}</span></div>
                  </Link>
                ) : (
                  <Link key={c.b.id} href={`/board/${c.b.id}`} data-testid={`card-circle-board-${c.b.id}`} className="block rounded-[16px] bg-blush/50 p-2">
                    <BoardCover board={c.b} />
                    <div className="px-1 pb-1 pt-2">
                      <Eyebrow className="text-[9px]">Board &middot; @{userMap[c.b.ownerId]?.handle}</Eyebrow>
                      <div className="serif text-[16px] leading-tight">{c.b.title}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="mt-12 px-5 md:px-0">
            <SectionHead kicker="Trending in beauty" title="What everyone is wearing, and wearing under it" />
            <div className="grid grid-cols-2 gap-3">
              {TRENDS.map((t, i) => (
                <Link key={t.name} href={`/discover?q=${encodeURIComponent(t.q)}`} data-testid={`link-trend-${i}`} className="group relative overflow-hidden rounded-[18px]" style={{ gridRow: i === 0 ? 'span 2' : undefined }}>
                  <Img src={t.img} alt={t.name} className={i === 0 ? 'h-full min-h-[300px]' : 'aspect-[4/3]'} />
                  <div className="absolute inset-0 bg-gradient-to-t from-espresso/70 via-transparent to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3.5 text-ivory">
                    <div className="eyebrow text-butter">No. {i + 1} &middot; {t.delta}</div>
                    <div className="serif text-[22px] leading-tight">{t.name}</div>
                  </div>
                  <ArrowUpRight className="absolute right-3 top-3 h-4 w-4 text-ivory opacity-0 transition group-hover:opacity-100" />
                </Link>
              ))}
            </div>
            <div className="mt-6 rounded-[20px] bg-butter p-5">
              <Eyebrow>Most-rated this week</Eyebrow>
              <ol className="mt-3 flex flex-col divide-y divide-espresso/10">
                {[...products].filter((p) => inDomain(p, dom) && stats(p.id).count > 0).sort((a, b) => stats(b.id).count - stats(a.id).count).slice(0, 5).map((p, i) => (
                  <li key={p.id}>
                    <Link href={`/product/${p.id}`} data-testid={`link-trending-product-${p.id}`} className="flex items-center gap-3 py-2.5">
                      <span className="serif w-6 text-[24px] italic text-rosedeep">{i + 1}</span>
                      <Img src={p.img} alt={p.name} className="h-11 w-11 shrink-0 rounded-[10px]" />
                      <span className="min-w-0 flex-1"><Eyebrow className="text-[9px]">{p.brand}</Eyebrow><span className="block truncate text-[14px]">{p.name}</span></span>
                      <span className="text-[12px] font-semibold">{stats(p.id).avg.toFixed(1)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>

        <aside className="hidden min-w-0 lg:block">
          <div className="sticky top-6"><Obsessed items={obsessed} vertical /></div>
        </aside>
      </div>
    </div>
  );
}

function Obsessed({ items, vertical }: { items: { p: (typeof PRODUCTS)[number]; lovers: string[]; avg: number; rated: boolean }[]; vertical?: boolean }) {
  const { userMap } = useStore();
  return (
    <div>
      <SectionHead className="px-5 md:px-0" kicker="Currently obsessed" title={<>Your circle <em>can't stop</em></>} />
      <div className={vertical ? 'flex flex-col gap-3' : 'no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-2'}>
        {items.length === 0 && <p className="px-5 text-[13px] text-cocoa md:px-0">Nobody in your circle has shelved one of these yet.</p>}
        {items.map(({ p, lovers, avg, rated }, i) => (
          <motion.div key={p.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className={vertical ? '' : 'w-[168px] shrink-0 snap-start'}>
            <Link href={`/product/${p.id}`} data-testid={`card-obsessed-${p.id}`} className={vertical ? 'flex items-center gap-3 rounded-[16px] bg-card p-2 paper' : 'block rounded-[18px] bg-card p-2 paper'}>
              <div className="relative">
                <Img src={p.img} alt={p.name} ratio={vertical ? 1 : 1.15} className={vertical ? 'h-20 w-20 rounded-[12px]' : 'rounded-[12px]'} />
                {!vertical && <HeartSave productId={p.id} className="absolute right-1.5 top-1.5" />}
              </div>
              <div className={vertical ? 'min-w-0 flex-1' : 'px-1 pb-1 pt-2'}>
                <Eyebrow className="text-[9px]">{p.brand}</Eyebrow>
                <div className="line-clamp-1 text-[13.5px]">{p.name}</div>
                <div className="mt-1 flex items-center gap-1 text-[11.5px]">{rated ? <><Stars value={avg} size={10} /> <b>{avg.toFixed(1)}</b></> : <span className="italic text-cocoa">Not rated yet</span>}</div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="flex -space-x-1.5">{lovers.slice(0, 3).map((u) => <Avatar key={u} user={userMap[u]} size={18} ring />)}</span>
                  <span className="text-[11px] text-cocoa">{lovers.length} friend{lovers.length > 1 ? 's' : ''} love it</span>
                </div>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ActivityCard({ a, i }: { a: Activity; i: number }) {
  const { userMap, productMap, boards, looks, reviews, helpfulReviewIds, actions } = useStore();
  const ui = useUI();
  const u = userMap[a.userId];
  if (!u) return null;
  const p = a.productId ? productMap[a.productId] : undefined;
  const head = (verb: string, obj?: string) => (
    <div className="flex items-center gap-2.5">
      <Link href={`/u/${u.id}`} data-testid={`link-activity-user-${a.id}`}><Avatar user={u} size={32} /></Link>
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
        <Link href={`/u/${u.id}`} className="font-semibold">{u.name.split(' ')[0]}</Link> <span className="text-cocoa">{verb}</span> {obj && <span className="font-medium">{obj}</span>}
      </div>
      <span className="text-[11px] text-cocoa">{timeAgo(a.createdAt)}</span>
    </div>
  );
  const anim = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.45, delay: (i % 3) * 0.05 } };

  if (a.kind === 'rated' && p) {
    const review = reviews.find((r) => r.userId === a.userId && r.productId === p.id);
    const markedHelpful = !!review && helpfulReviewIds.includes(review.id);
    return (
      <motion.article {...anim} className="rounded-[20px] bg-card p-4 paper" data-testid={`card-activity-${a.id}`}>
        {head('rated', '')}
        <Link href={`/product/${p.id}`} className="mt-3 flex gap-4">
          <Img src={p.img} alt={p.name} className="h-[118px] w-[96px] shrink-0 rounded-[12px]" />
          <div className="min-w-0 py-1">
            <Eyebrow>{p.brand}</Eyebrow>
            <div className="serif text-[19px] leading-tight">{p.name}</div>
            <Stars value={a.rating ?? 0} size={14} className="mt-2" />
            {a.text && <p className="serif mt-2 line-clamp-3 text-[14.5px] italic leading-snug text-espresso/85">"{a.text}"</p>}
          </div>
        </Link>
        <div className="mt-3 flex items-center justify-between border-t border-espresso/8 pt-3">
          <span className="text-[10.5px] uppercase tracking-[0.14em] text-cocoa/80">Sample review</span>
          <div className="flex items-center gap-3">
            {review && review.userId !== ME_ID && (
              <button
                type="button"
                onClick={() => actions.toggleReviewHelpful(review.id)}
                aria-pressed={markedHelpful}
                aria-label={markedHelpful ? 'Remove helpful mark from review' : 'Mark review as helpful'}
                className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[12px] font-semibold transition active:scale-95', markedHelpful ? 'text-rosedeep' : 'text-cocoa hover:text-espresso')}
                data-testid={`button-home-helpful-review-${review.id}`}
              >
                <ThumbsUp className={cn('h-3.5 w-3.5', markedHelpful && 'fill-current')} />
                {markedHelpful ? 'Helpful' : 'Helpful?'}
              </button>
            )}
            <button onClick={() => ui.open({ t: 'rate', pid: p.id })} className="text-[12.5px] font-semibold text-rosedeep" data-testid={`button-activity-rate-${a.id}`}>Rate it too</button>
          </div>
        </div>
      </motion.article>
    );
  }
  if (a.kind === 'board') {
    const b = boards.find((x) => x.id === a.boardId);
    if (!b) return null;
    return (
      <motion.article {...anim} className="rounded-[20px] bg-blush/55 p-4" data-testid={`card-activity-${a.id}`}>
        {head('created a new board', '')}
        <Link href={`/board/${b.id}`} className="mt-3 block">
          <BoardCover board={b} />
          <div className="mt-3 flex items-end justify-between">
            <div><div className="serif text-[24px] leading-none">{b.title}</div><div className="mt-1 text-[12.5px] text-cocoa">{b.desc}</div></div>
            <Eyebrow>{b.pins.length} pins</Eyebrow>
          </div>
        </Link>
      </motion.article>
    );
  }
  if (a.kind === 'look') {
    const l = looks.find((x) => x.id === a.lookId);
    if (!l) return null;
    return (
      <motion.article {...anim} data-testid={`card-activity-${a.id}`}>
        <div className="px-1">{head('posted a look', '')}</div>
        <Link href={`/look/${l.id}`} className="group relative mt-3 block overflow-hidden rounded-[22px]">
          <Img src={l.img} alt={l.title} ratio={1.1} className="transition-transform duration-700 group-hover:scale-[1.03]" />
          <div className="absolute inset-0 bg-gradient-to-t from-espresso/75 via-espresso/0 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
            <div className="eyebrow text-butter">{l.occasion} &middot; {l.productIds.length} products</div>
            <div className="serif mt-1 text-[30px] leading-[1.02]">{l.title}</div>
          </div>
        </Link>
      </motion.article>
    );
  }
  if (p) {
    const verb = a.kind === 'wishlist' ? 'added to her wishlist' : a.kind === 'holygrail' ? 'crowned a holy grail' : 'added to her shelf';
    return (
      <motion.article {...anim} className="flex items-center gap-3 rounded-[18px] border border-espresso/8 p-3" data-testid={`card-activity-${a.id}`}>
        <Link href={`/product/${p.id}`} className="relative"><Img src={p.img} alt={p.name} className="h-16 w-16 rounded-[12px]" />
          {a.kind === 'holygrail' && <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-butter"><Sparkles className="h-3 w-3" /></span>}
        </Link>
        <div className="min-w-0 flex-1 text-[13px] leading-snug">
          <Link href={`/u/${u.id}`} className="font-semibold">{u.name.split(' ')[0]}</Link> <span className="text-cocoa">{verb}</span>
          <Link href={`/product/${p.id}`} className="serif mt-0.5 block truncate text-[16px]">{p.brand} {p.name}</Link>
          <span className="text-[11px] text-cocoa">{timeAgo(a.createdAt)}</span>
        </div>
        <HeartSave productId={p.id} />
      </motion.article>
    );
  }
  return null;
}
