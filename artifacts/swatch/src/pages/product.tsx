import { ProductListingDetails } from '@/components/product-listing-details';
import { useEffect, useState } from 'react';
import { ReportProduct } from '@/components/report-product';
import { ReportReviewButton } from '@/components/report-review';
import { PurchaseLinks } from '@/components/purchase-links';
import { Link, useParams } from 'wouter';
import { motion } from 'framer-motion';
import { Archive, ArrowUpRight, Bookmark, Share2, Star, ThumbsUp } from 'lucide-react';
import { isSkincare, isHaircare, isFragrance } from '@/components/beauty';
import { cn } from '@/lib/utils';
import { ME_ID, type Review } from '@/lib/data';
import { useStore } from '@/lib/store';
import { formatProductPrice } from '@/lib/product-import';
import { Avatar, BackBar, BoardCover, Chip, Empty, Eyebrow, HeartSave, IconBtn, Img, SectionHead, Stars, STATUS_LABEL, Tag, timeAgo, useUI } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const { t, language } = useLanguage();
  const { productMap, catalogLoading, catalogError, refreshCatalog, overridesError, refreshOverrides, isSharedProduct, stats, rank, me, following, users, boards, userMap, actions, myReview } = useStore();
  const ui = useUI();
  const [sort, setSort] = useState<'newest' | 'highest'>('newest');
  const p = productMap[id];
  useEffect(() => { document.title = p ? `${p.name} · ${p.brand} · Swatch` : `${t('Product')} · Swatch`; }, [p?.name, p?.brand, language, t]);
  if (!p) return <Localized><div><BackBar /><Empty
    title={catalogLoading ? 'Loading product…' : catalogError ? 'Could not load this product.' : 'This product wandered off.'}
    line={catalogLoading ? 'Checking the shared catalog.' : catalogError ? 'The community catalog is temporarily unavailable. Try again without changing your collection.' : 'This product is not in the catalog.'}
    action={catalogError ? <button onClick={() => void refreshCatalog()} className="text-sm font-semibold underline underline-offset-4">Retry</button> : undefined}
  /></div></Localized>;
  const st = stats(p.id);
  const rk = rank(p.id);
  const status = me.shelf[p.id];
  const mine = myReview(p.id);
  const friends = st.reviews.filter((r) => following.includes(r.userId));
  const community = st.reviews.filter((r) => r.userId !== ME_ID && !following.includes(r.userId)).sort((a, b) => (sort === 'newest' ? b.createdAt - a.createdAt : b.rating - a.rating));
  const shelves = users.filter((u) => u.id !== ME_ID && u.shelf[p.id] && u.shelf[p.id] !== 'wishlist');
  const inBoards = boards.filter((b) => b.pins.some((x) => x.productId === p.id));
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: st.reviews.filter((r) => Math.ceil(r.rating) === n).length }));
  const maxD = Math.max(1, ...dist.map((d) => d.c));
  const skin = isSkincare(p);
  const hair = isHaircare(p);
  const fragrance = isFragrance(p);
  const rated = st.count > 0;
  const sk = p.skincare;
  const care = hair ? p.haircare : sk;
  const careTypes = hair ? p.haircare?.hairTypes : sk?.skinTypes;
  const retailers = p.retailers ?? [];

  return (
    <Localized>
    <div>
      <div className="md:grid md:grid-cols-2 md:gap-10 md:px-5 md:pt-6">
        <div className="relative md:sticky md:top-6 md:self-start">
          <div className="absolute inset-x-0 top-0 z-10 md:hidden"><BackBar transparent right={<IconBtn className="bg-ivory/80 backdrop-blur" onClick={() => { navigator.clipboard?.writeText(window.location.href); ui.toast('Link copied'); }} data-testid="button-share"><Share2 className="h-4 w-4" /></IconBtn>} /></div>
          <motion.div initial={{ scale: 1.04, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6 }}>
            <Img src={p.img} alt={p.name} ratio={1.08} className="md:rounded-[24px]" />
          </motion.div>
          <HeartSave productId={p.id} className="absolute bottom-4 right-4 h-10 w-10" />
        </div>

        <div className="px-5 pt-6 md:px-0 md:pt-2">
          <div className="hidden md:block"><BackBar transparent /></div>
          <div className="flex flex-wrap items-center gap-2"><Tag>{p.category}</Tag><Tag tone="butter">{p.type}</Tag>{hair ? <Tag tone="sage">Haircare</Tag> : skin ? <Tag tone="sage">Skincare</Tag> : fragrance ? <Tag tone="sage">Fragrance</Tag> : p.finish !== 'unspecified' && <Tag tone="sage">{p.finish}</Tag>}{p.sourceUrl && <Tag tone="butter">Imported product</Tag>}</div>
          {overridesError && <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-[12px] bg-butter/70 px-3 py-2 text-[12px]" data-testid="status-overrides-error"><span>Latest product corrections could not load. Details may be outdated.</span><button onClick={() => void refreshOverrides()} className="shrink-0 font-semibold underline underline-offset-4" data-testid="button-retry-overrides">Retry</button></div>}
          <Eyebrow className="mt-4">{p.brand}</Eyebrow>
          <h1 className="mt-1 break-anywhere text-[28px] font-normal leading-[1.04] min-[380px]:text-[34px] md:text-[44px]">{p.name}</h1>
          <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3">
            {rated ? (
              <div>
                <div className="serif text-[44px] font-light leading-none min-[380px]:text-[52px]" data-testid="text-avg-rating">{st.avg.toFixed(1)}</div>
                <Stars value={st.avg} size={14} className="mt-1" />
              </div>
            ) : (
              <div className="serif text-[30px] font-light italic leading-none text-cocoa" data-testid="text-not-rated">Not rated yet</div>
            )}
            <div className="pb-1 text-[12.5px] leading-relaxed text-cocoa">
              {rated ? <>{st.count.toLocaleString()} rating{st.count === 1 ? '' : 's'}<br />
              {rk.pos <= 3 ? <span className="font-semibold text-rosedeep">No. {rk.pos} in {p.category}</span> : <>Ranked {rk.pos} of {rk.of} in {p.category}</>}
              <br /></> : <>No Swatch ratings yet<br /></>}
              {formatProductPrice(p)}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-[1.3fr_1fr_1fr] gap-1.5 min-[380px]:gap-2">
            <button onClick={() => ui.open({ t: 'rate', pid: p.id })} data-testid="button-rate" className="flex h-14 items-center justify-center gap-2 rounded-[16px] bg-espresso text-[15px] font-semibold text-ivory transition active:scale-95">
              <Star className={cn('h-4 w-4', mine && 'fill-rose text-rose')} /> {mine ? `${mine.rating.toFixed(1)} Edit` : 'Rate'}
            </button>
            <button onClick={() => ui.open({ t: 'shelf', pid: p.id })} data-testid="button-add-shelf" className={cn('flex h-14 flex-col items-center justify-center rounded-[16px] border text-[12px] font-semibold transition active:scale-95', status && status !== 'wishlist' ? 'border-rose bg-blush' : 'border-espresso/15')}>
              <Archive className="mb-0.5 h-4 w-4" strokeWidth={1.6} />{status && status !== 'wishlist' ? STATUS_LABEL[status] : 'Add to Shelf'}
            </button>
            <button onClick={() => { const fail = (e: unknown) => ui.toast('Could not update wishlist', e instanceof Error ? e.message : undefined); if (status === 'wishlist') { actions.setShelf(p.id, null).then(() => ui.toast('Removed from wishlist'), fail); } else { actions.setShelf(p.id, 'wishlist').then(() => ui.toast('Saved to wishlist', 'Only you can see it until you change its privacy'), fail); } }}
              data-testid="button-wishlist" className={cn('flex h-14 flex-col items-center justify-center rounded-[16px] border text-[12px] font-semibold transition active:scale-95', status === 'wishlist' ? 'border-rose bg-blush' : 'border-espresso/15')}>
              <motion.span key={String(status === 'wishlist')} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}>
                <Bookmark className={cn('mb-0.5 h-4 w-4', status === 'wishlist' && 'fill-rosedeep text-rosedeep')} strokeWidth={1.6} />
              </motion.span>
              {status === 'wishlist' ? 'Wishlisted' : 'Wishlist'}
            </button>
          </div>

          {retailers.length > 0 && <div className="mt-3">
            <a href={retailers[0].url} target="_blank" rel="noopener noreferrer" data-testid="link-buy-product"
              className="flex min-h-12 items-center justify-center gap-2 rounded-[16px] border border-espresso/15 bg-sage/35 px-4 py-3 text-center text-[14px] font-semibold transition hover:border-espresso/40 active:scale-[0.99]">
              {retailers[0].kind === 'search' ? 'Find on' : 'Buy at'} {retailers[0].name}<ArrowUpRight className="h-4 w-4 shrink-0" />
            </a>
            <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-cocoa">
              {retailers[0].kind === 'search' ? 'Retailer search · exact product availability is unconfirmed' : 'Opens retailer · check current price, shade, and shipping'}
              {retailers[0].regionNote && <span className="block">{retailers[0].regionNote}</span>}
            </p>
          </div>}

          <section className="mt-8">
            <Eyebrow className="mb-2">Overview</Eyebrow>
            <p className="serif text-[18px] leading-snug">{p.desc || 'No description provided yet. Visit the retailer for more product details.'}</p>
            {p.sourceUrl && <p className="mt-2 text-[11px] leading-relaxed text-cocoa">Imported or manually entered product details. Personal shelves stay in this browser; member reviews are shared across devices. Confirm the current retailer listing before buying.</p>}
            {p.fragranceNotes?.length && !p.listingDetails?.fragranceNotes?.length ? <div className="mt-4" data-testid="section-fragrance-notes">
              <Eyebrow className="mb-2">Fragrance notes</Eyebrow>
              <div className="flex flex-wrap gap-1">{p.fragranceNotes.map((note) => <Tag key={note} tone="blush">{note}</Tag>)}</div>
              <p className="mt-2 text-[11px] leading-relaxed text-cocoa">Notes are transcribed from product details and may vary by version or reformulation.</p>
            </div> : null}
            <ProductListingDetails product={p} />
            {(skin || hair) && care && (
              <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-espresso/10 bg-espresso/10" data-testid={hair ? 'section-haircare-details' : 'section-skincare-details'}>
                {[['Texture', care.texture], ['Size', care.size]].filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="col-span-2 bg-card p-3.5 sm:col-span-1"><Eyebrow className="text-[9px]">{k}</Eyebrow><div className="serif mt-1 text-[16px] leading-tight">{v}</div></div>
                ))}
                {[[hair ? 'Hair types' : 'Skin types', careTypes ?? []], [hair ? 'Hair concerns' : 'Concerns it targets', care.concerns], ['Key ingredients', care.keyIngredients]].filter(([, v]) => (v as string[]).length).map(([k, v]) => (
                  <div key={k as string} className="col-span-2 bg-card p-3.5">
                    <Eyebrow className="mb-2 text-[9px]">{k as string}</Eyebrow>
                    <div className="flex flex-wrap gap-1">{(v as string[]).map((x) => <Tag key={x} tone={k === 'Key ingredients' ? 'butter' : k === 'Skin types' ? 'blush' : 'sage'}>{x}</Tag>)}</div>
                  </div>
                ))}
              </div>
            )}
            {skin && <p className="mt-2 text-[11px] leading-relaxed text-cocoa">Details come from brand and retailer listings. They describe what a product is made for, not a promised result. Patch test, and ask a dermatologist about persistent skin conditions.</p>}
            {hair && <p className="mt-2 text-[11px] leading-relaxed text-cocoa">Hair types and concerns come from retailer descriptions, not guaranteed results. Follow the product directions and check ingredients for sensitivities.</p>}
            {!skin && !hair && p.shades.length > 0 && <>
            <Eyebrow className="mb-2 mt-5">{p.shades.length} shades</Eyebrow>
            <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0">
              {p.shades.map((s) => (
                <div key={s.name} className="flex shrink-0 flex-col items-center gap-1.5">
                  <span className="h-12 w-12 rounded-full ring-1 ring-espresso/10" style={{ background: `radial-gradient(circle at 35% 30%, #ffffff55, transparent 45%), ${s.hex}` }} />
                  <span className="text-[11px] text-cocoa">{s.name}</span>
                </div>
              ))}
            </div>
            </>}
            {retailers.length > 0 && (
              <div className="mt-6" data-testid="section-shop-at">
                <Eyebrow className="mb-2">Shop at</Eyebrow>
                <div className="flex flex-col gap-2">
                  {retailers.map((r) => (
                    <a key={r.name} href={r.url} target="_blank" rel="noopener noreferrer" data-testid={`link-retailer-${r.name.replace(/\s+/g, '-').toLowerCase()}`}
                      className="group flex min-h-14 items-center gap-3 rounded-[16px] border border-espresso/12 bg-card p-3.5 transition hover:border-espresso/40 active:scale-[0.99]">
                      <span className="min-w-0 flex-1">
                        <span className="serif block break-anywhere text-[17px] leading-tight">{r.kind === 'search' ? 'Search' : 'Buy at'} {r.name}</span>
                        <span className="mt-0.5 block break-anywhere text-[11.5px] text-cocoa">{r.priceLabel} &middot; {p.sourceUrl ? 'saved' : 'checked'} {r.checkedAt}{r.regionNote ? ` \u00b7 ${r.regionNote}` : ''}</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </a>
                  ))}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-cocoa">Purchase links open external retailer or brand sites. Catalog prices are reference values or dated snapshots, not live offers. Prices, formulas, shades, stock, and shipping may differ by retailer and region. Confirm the exact item before buying. Swatch does not sell products or earn from these links. Retailer reviews are not counted as Swatch ratings.</p>
              </div>
            )}
            <PurchaseLinks key={p.id} productId={p.id} sharedProduct={isSharedProduct(p.id)} existingRetailers={retailers} />
            {rated ? <div className="mt-5 flex flex-col gap-1.5 rounded-[16px] bg-cream p-4">
              {dist.map((d) => (
                <div key={d.n} className="flex items-center gap-3 text-[12px]">
                  <span className="w-3">{d.n}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-espresso/8"><motion.div initial={{ width: 0 }} animate={{ width: `${(d.c / maxD) * 100}%` }} transition={{ duration: 0.7 }} className="h-full rounded-full bg-rose" /></div>
                  <span className="w-4 text-right text-cocoa">{d.c}</span>
                </div>
              ))}
              <div className="mt-1 text-[11px] text-cocoa">Distribution of Swatch member reviews</div>
            </div> : (
              <button onClick={() => ui.open({ t: 'rate', pid: p.id })} className="mt-5 w-full rounded-[16px] bg-cream p-4 text-left" data-testid="button-rate-first">
                <span className="serif block text-[17px] italic">Nobody on Swatch has rated this yet.</span>
                <span className="text-[12px] text-cocoa">Your rating would be the first. Tap to start.</span>
              </button>
            )}
          </section>

          {mine && (
            <section className="mt-8">
              <Eyebrow className="mb-2">Your review</Eyebrow>
              <ReviewCard r={mine} mine onEdit={() => ui.open({ t: 'rate', pid: p.id })} />
            </section>
          )}

          <section className="mt-10">
            <SectionHead kicker="Friends' reviews" title="What your circle thinks" />
            {friends.length ? <div className="flex flex-col gap-3">{friends.map((r) => <ReviewCard key={r.id} r={r} />)}</div> : (
              <div className="rounded-[18px] bg-blush/50 p-5 text-center"><p className="serif text-[17px] italic">None of your friends have rated this yet.</p></div>
            )}
          </section>

          <section className="mt-10">
            <SectionHead kicker="Community reviews" title="Everyone else" action={
              <div className="flex gap-1"><Chip active={sort === 'newest'} onClick={() => setSort('newest')} testId="chip-sort-newest">Newest</Chip><Chip active={sort === 'highest'} onClick={() => setSort('highest')} testId="chip-sort-highest">Highest</Chip></div>
            } />
            {community.length ? <div className="flex flex-col gap-3">{community.map((r) => <ReviewCard key={r.id} r={r} />)}</div> : (
              <Empty title={hair ? 'Be the first to share how it worked for your hair.' : skin ? 'Be the first to say how your skin took it.' : 'Be the first to spill the tea on this product.'} action={<button onClick={() => ui.open({ t: 'rate', pid: p.id })} className="text-[13px] font-semibold underline underline-offset-4" data-testid="button-first-review">Write a review</button>} img={p.img} />
            )}
          </section>

          <section className="mt-10">
            <SectionHead kicker="On their shelves" title={`${shelves.length} vanities`} />
            {shelves.length ? (
              <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0">
                {shelves.map((u) => (
                  <Link key={u.id} href={`/u/${u.id}`} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5 text-center" data-testid={`link-shelf-user-${u.id}`}>
                    <Avatar user={u} size={60} />
                    <span className="w-full truncate text-[11.5px]">{u.name.split(' ')[0]}</span>
                    {u.shelf[p.id] === 'holygrail' && <span className="eyebrow text-[8.5px] text-rosedeep">Holy grail</span>}
                  </Link>
                ))}
              </div>
            ) : <p className="text-[13px] text-cocoa">Nobody has shelved this yet.</p>}
          </section>

          <section className="mt-10">
            <SectionHead kicker="Featured in boards" title="Where it shows up" />
            {inBoards.length ? (
              <div className="grid grid-cols-2 gap-3">
                {inBoards.map((b) => (
                  <Link key={b.id} href={`/board/${b.id}`} data-testid={`link-product-board-${b.id}`}>
                    <BoardCover board={b} />
                    <div className="serif mt-1.5 text-[15px]">{b.title}</div>
                    <div className="text-[11.5px] text-cocoa">@{userMap[b.ownerId]?.handle}</div>
                  </Link>
                ))}
              </div>
            ) : (
              <button onClick={() => ui.open({ t: 'saveToBoard', pin: { kind: 'product', productId: p.id } })} className="w-full rounded-[18px] border border-dashed border-espresso/20 p-5 text-center" data-testid="button-pin-product">
                <span className="serif text-[17px] italic">Not on any boards yet. Pin it first.</span>
              </button>
            )}
          </section>
          <div className="mb-6">{isSharedProduct(p.id) && <ReportProduct key={p.id} productId={p.id} />}</div>
        </div>
      </div>
    </div>
    </Localized>
  );
}

export function ReviewCard({ r, mine, onEdit, showProduct }: { r: Review; mine?: boolean; onEdit?: () => void; showProduct?: boolean }) {
  const { userMap, productMap, helpfulReviewIds, actions } = useStore();
  const { t } = useLanguage();
  const u = userMap[r.userId];
  const p = productMap[r.productId];
  const markedHelpful = helpfulReviewIds.includes(r.id);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className={cn('rounded-[18px] p-4', mine ? 'bg-butter/70' : 'bg-card paper')} data-testid={`card-review-${r.id}`}>
      {showProduct && p && (
        <Link href={`/product/${p.id}`} className="mb-3 flex items-center gap-3 border-b border-espresso/8 pb-3">
          <Img src={p.img} alt={p.name} className="h-12 w-12 shrink-0 rounded-[10px]" />
          <span className="min-w-0 flex-1"><Eyebrow className="text-[9px]">{p.brand}</Eyebrow><span className="serif block truncate text-[16px]">{p.name}</span></span>
        </Link>
      )}
      <div className="flex items-center gap-2.5">
        {u && <Link href={u.id === ME_ID ? '/profile' : `/u/${u.id}`}><Avatar user={u} size={30} /></Link>}
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold">{mine ? t('You') : u?.name}</div>
          <div className="flex items-center gap-2"><Stars value={r.rating} size={11} /><span className="text-[11px] text-cocoa">{timeAgo(r.createdAt)}{r.shade && ` \u00b7 ${r.shade}`}</span></div>
        </div>
        {mine && onEdit && <button onClick={onEdit} className="text-[12px] font-semibold underline underline-offset-4" data-testid="button-edit-review">{t('Edit')}</button>}
      </div>
      {r.text && <p className="mt-2.5 text-[14px] leading-relaxed">{r.text}</p>}
      {r.tags.length > 0 && <div className="mt-2.5 flex flex-wrap gap-1">{r.tags.map((t) => <Tag key={t} tone={t === 'Holy Grail' ? 'butter' : t === 'Overrated' || t === 'Patchy' ? 'sage' : 'blush'}>{t}</Tag>)}</div>}
      {mine && r.moderationStatus === 'hidden' && (
        <p className="mt-3 rounded-[12px] bg-blush/75 px-3 py-2.5 text-[12px] leading-relaxed text-rosedeep" role="status" data-testid={`status-review-hidden-${r.id}`}>
           {t('Hidden from the community while it is under review. Only you and authorized moderators can see this review.')}
        </p>
      )}
       {r.sample && <div className="mt-2.5 text-[10px] uppercase tracking-[0.14em] text-cocoa/70">{t('Sample review · fictional')}</div>}
      {!mine && !r.sample && r.authorId && <ReportReviewButton review={{ id: r.id, authorId: r.authorId }} className="mt-3" />}
      {r.userId !== ME_ID && !mine && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => actions.toggleReviewHelpful(r.id)}
            aria-pressed={markedHelpful}
            aria-label={t(markedHelpful ? 'Remove helpful mark from review' : 'Mark review as helpful')}
            className={cn(
              'inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition active:scale-95',
              markedHelpful ? 'bg-blush text-rosedeep' : 'text-cocoa hover:bg-cream hover:text-espresso',
            )}
            data-testid={`button-helpful-review-${r.id}`}
          >
            <ThumbsUp className={cn('h-3.5 w-3.5', markedHelpful && 'fill-current')} />
            {t(markedHelpful ? 'Marked helpful' : 'Helpful?')}
          </button>
        </div>
      )}
    </motion.div>
  );
}
