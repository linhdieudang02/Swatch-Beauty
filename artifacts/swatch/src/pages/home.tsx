import { useMemo } from 'react';
import { Link } from 'wouter';
import { motion } from 'framer-motion';
import { Search, Sparkles, ThumbsUp } from 'lucide-react';
import { ME_ID, type Activity } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Avatar, BoardCover, Empty, Eyebrow, HeartSave, Img, SectionHead, Stars, Tag, timeAgo, useUI } from '@/components/kit';
import { useUser } from '@clerk/react';
import { cn } from '@/lib/utils';
import { ReportReviewButton } from '@/components/report-review';
import { Localized, useLanguage } from '@/lib/i18n';

function greeting(t: (text: string) => string) {
  const h = new Date().getHours();
  return h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
}

export default function HomePage() {
  const { isSignedIn } = useUser();
  const { me, following, activity, userMap, productMap, looks, boards } = useStore();
  const { t } = useLanguage();

  const feed = useMemo(() => activity
    .filter((a) => following.includes(a.userId))
    .sort((a, b) => b.createdAt - a.createdAt),
  [activity, following]);

  const circle = useMemo(() => {
    const ls = looks.filter((l) => following.includes(l.ownerId)).map((l) => ({ kind: 'look' as const, t: l.createdAt, l }));
    const bs = boards.filter((b) => following.includes(b.ownerId)).map((b) => ({ kind: 'board' as const, t: b.createdAt, b }));
    return [...ls, ...bs].sort((a, b) => b.t - a.t).slice(0, 8);
  }, [looks, boards, following]);

  return (
    <Localized>
    <div>
      <header className="sticky top-0 z-30 bg-ivory/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-5 pt-4 md:pt-7">
          {isSignedIn ? <Link href="/profile" data-testid="link-home-avatar"><Avatar user={me} size={34} /></Link> : <Link href="/sign-up" className="text-xs font-semibold text-rosedeep">{t('Join Swatch')}</Link>}
          <Link href="/discover" data-testid="link-home-search" aria-label={t('Explore Swatch')} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-espresso/5"><Search className="h-5 w-5" strokeWidth={1.6} /></Link>
        </div>
      </header>

      <section className="px-5 pb-6 pt-3">
        <Eyebrow>{t(isSignedIn ? 'Your beauty community' : 'A community for beauty lovers')}</Eyebrow>
        <h1 className="mt-2 text-[34px] font-light leading-[0.98] min-[380px]:text-[40px] md:text-[56px]">
          {isSignedIn ? <>{greeting(t)}, <em className="text-rosedeep">{me.name.split(' ')[0]}</em>.</> : <>{t('Find your')} <em className="text-rosedeep">{t('people.')}</em></>}
        </h1>
        <p className="mt-2 max-w-[520px] text-[14px] text-cocoa">{isSignedIn ? t('Your circle shared {count} new moments. Catch up on their looks, boards, reviews, and recent favorites.').replace('{count}', String(feed.length)) : t('Follow beauty lovers whose taste you trust. Share your looks, boards, and honest notes with a community that gets it.')}</p>
      </section>

      <div className="mx-auto max-w-[1040px] px-5">
        <section>
          <SectionHead kicker="People you follow" title="Happening in your circle" />
          {feed.length === 0 ? (
            <Empty title="Your feed is ready for people." line="Follow beauty lovers to see their looks, boards, reviews, and swatches here." action={<Link href="/discover" className="text-[13px] font-semibold underline underline-offset-4">{t('Find your people')}</Link>} />
          ) : (
            <div className="flex flex-col gap-4">
              {feed.slice(0, 3).map((a, i) => <ActivityCard key={a.id} a={a} i={i} />)}
            </div>
          )}
        </section>

        {feed.length > 3 && (
          <section className="mt-6 flex flex-col gap-4">
            {feed.slice(3, 10).map((a, i) => <ActivityCard key={a.id} a={a} i={i + 3} />)}
          </section>
        )}

        <section className="mt-12 pb-10">
          <SectionHead kicker="Community boards & looks" title="Ideas from your circle" action={<Link href="/discover" className="text-[12.5px] font-semibold underline underline-offset-4">{t('Meet more people')}</Link>} />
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
      </div>
    </div>
    </Localized>
  );
}

function ActivityCard({ a, i }: { a: Activity; i: number }) {
  const { userMap, productMap, boards, looks, reviews, helpfulReviewIds, actions } = useStore();
  const ui = useUI();
  const { t } = useLanguage();
  const u = userMap[a.userId];
  if (!u) return null;
  const p = a.productId ? productMap[a.productId] : undefined;
  const head = (verb: string, obj?: string) => (
    <div className="flex items-center gap-2.5">
      <Link href={`/u/${u.id}`} data-testid={`link-activity-user-${a.id}`}><Avatar user={u} size={32} /></Link>
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
         <Link href={`/u/${u.id}`} className="font-semibold">{u.name.split(' ')[0]}</Link> <span className="text-cocoa">{t(verb)}</span> {obj && <span className="font-medium">{obj}</span>}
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
          <span className="text-[10.5px] uppercase tracking-[0.14em] text-cocoa/80">{t(review?.sample ? 'Sample review' : review?.authorId ? 'Member review' : 'Review')}</span>
          <div className="flex items-center gap-3">
            {review && review.userId !== ME_ID && (
              <button
                type="button"
                onClick={() => actions.toggleReviewHelpful(review.id)}
                aria-pressed={markedHelpful}
                aria-label={t(markedHelpful ? 'Remove helpful mark from review' : 'Mark review as helpful')}
                className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[12px] font-semibold transition active:scale-95', markedHelpful ? 'text-rosedeep' : 'text-cocoa hover:text-espresso')}
                data-testid={`button-home-helpful-review-${review.id}`}
              >
                <ThumbsUp className={cn('h-3.5 w-3.5', markedHelpful && 'fill-current')} />
                {t(markedHelpful ? 'Helpful' : 'Helpful?')}
              </button>
            )}
            <button onClick={() => ui.open({ t: 'rate', pid: p.id })} className="text-[12.5px] font-semibold text-rosedeep" data-testid={`button-activity-rate-${a.id}`}>{t('Rate it too')}</button>
          </div>
        </div>
        {review && !review.sample && review.authorId && review.userId !== ME_ID && (
          <ReportReviewButton review={{ id: review.id, authorId: review.authorId }} className="mt-3" />
        )}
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
            <Eyebrow>{b.pins.length} {t('pins')}</Eyebrow>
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
            <div className="eyebrow text-butter">{l.occasion} &middot; {l.productIds.length} {t('products')}</div>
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
