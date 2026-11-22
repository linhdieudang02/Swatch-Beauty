import { useEffect, useState, type CSSProperties, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { Link, useLocation } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bookmark, Star, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { type Pin, type Product, type ShelfStatus, type User, type Board } from '@/lib/data';
import { useStore } from '@/lib/store';
import { LinkPinPreview } from './link-pin-preview';
import { localizeNode, useLanguage } from '@/lib/i18n';

export function Img({ src, alt, className, ratio }: { src: string; alt: string; className?: string; ratio?: number }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={cn('relative overflow-hidden bg-cream', !loaded && 'shimmer', className)} style={ratio ? { aspectRatio: `1 / ${ratio}` } : undefined}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        className={cn('absolute inset-0 h-full w-full object-cover transition-opacity duration-500', loaded ? 'opacity-100' : 'opacity-0')}
      />
    </div>
  );
}

export function Avatar({ user, size = 36, ring }: { user: Pick<User, 'avatar' | 'name'>; size?: number; ring?: boolean }) {
  return (
    <span className={cn('relative inline-block shrink-0 overflow-hidden rounded-full bg-blush', ring && 'ring-2 ring-ivory ring-offset-1 ring-offset-rose/40')} style={{ width: size, height: size }}>
      {user.avatar ? <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" /> : (
        <span className="flex h-full w-full items-center justify-center serif text-espresso">{user.name[0]}</span>
      )}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  const { language } = useLanguage();
  return <div className={cn('eyebrow text-cocoa', className)}>{localizeNode(children, language)}</div>;
}

export function SectionHead({ kicker, title, action, className }: { kicker?: string; title: ReactNode; action?: ReactNode; className?: string }) {
  const { language } = useLanguage();
  return (
    <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2', className)}>
      <div className="min-w-0">
        {kicker && <Eyebrow className="mb-1.5">{localizeNode(kicker, language)}</Eyebrow>}
        <h2 className="text-[26px] leading-[1.05] font-normal">{localizeNode(title, language)}</h2>
      </div>
      {action}
    </div>
  );
}

export function Stars({ value, size = 12, className }: { value: number; size?: number; className?: string }) {
  const { t } = useLanguage();
  return (
    <span className={cn('inline-flex items-center gap-[1px]', className)} aria-label={`${value} ${t('stars')}`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star className="absolute inset-0 text-espresso/20" style={{ width: size, height: size }} strokeWidth={1.5} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="fill-rosedeep text-rosedeep" style={{ width: size, height: size }} strokeWidth={1.5} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t } = useLanguage();
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  return (
    <div className="flex items-center gap-1" onMouseLeave={() => setHover(null)} data-testid="input-stars">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, shown - i));
        return (
          <motion.div key={i} className="relative h-11 w-11" animate={value >= i + 0.5 ? { scale: [1, 1.22, 1] } : { scale: 1 }} transition={{ duration: 0.32, delay: i * 0.03 }}>
            <Star className="absolute inset-0 h-11 w-11 text-espresso/15" strokeWidth={1.2} />
            <div className="absolute inset-0 overflow-hidden transition-[width] duration-150" style={{ width: `${fill * 100}%` }}>
              <Star className="h-11 w-11 fill-rose text-rosedeep" strokeWidth={1.2} />
            </div>
            <button aria-label={`${i + 0.5} ${t('stars')}`} data-testid={`button-star-${i + 0.5}`} className="absolute inset-y-0 left-0 w-1/2" onMouseEnter={() => setHover(i + 0.5)} onClick={() => onChange(i + 0.5)} />
            <button aria-label={`${i + 1} ${t('stars')}`} data-testid={`button-star-${i + 1}`} className="absolute inset-y-0 right-0 w-1/2" onMouseEnter={() => setHover(i + 1)} onClick={() => onChange(i + 1)} />
          </motion.div>
        );
      })}
    </div>
  );
}

export function Chip({ active, children, onClick, className, testId }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string; testId?: string }) {
  const { language } = useLanguage();
  return (
    <button
      onClick={onClick}
      data-testid={testId}
      className={cn(
        'shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-all duration-200 active:scale-95',
        active ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/15 bg-transparent text-espresso hover:border-espresso/40',
        className,
      )}
    >
      {localizeNode(children, language)}
    </button>
  );
}

export function Tag({ children, tone = 'blush' }: { children: ReactNode; tone?: 'blush' | 'butter' | 'sage' | 'ivory' }) {
  const { language } = useLanguage();
  const t = { blush: 'bg-blush text-espresso', butter: 'bg-butter text-espresso', sage: 'bg-sage/35 text-espresso', ivory: 'bg-ivory/80 text-espresso border border-espresso/10' }[tone];
  return <span className={cn('inline-flex items-center rounded-[4px] px-2 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.12em]', t)}>{localizeNode(children, language)}</span>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'rose' | 'ghost' | 'line'; size?: 'sm' | 'md' | 'lg' };
export function Btn({ variant = 'solid', size = 'md', className, children, ...rest }: BtnProps) {
  const { language } = useLanguage();
  const v = {
    solid: 'bg-espresso text-ivory hover:bg-espresso/90',
    rose: 'bg-rose text-ivory hover:bg-rosedeep',
    ghost: 'bg-transparent text-espresso hover:bg-espresso/5',
    line: 'border border-espresso/20 text-espresso hover:border-espresso/50 bg-transparent',
  }[variant];
  const s = { sm: 'h-8 px-3 text-[12.5px]', md: 'h-11 px-5 text-[14px]', lg: 'h-13 px-6 text-[15px] py-3.5' }[size];
  return <button {...rest} className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none md:min-h-0', v, s, className)}>{localizeNode(children, language)}</button>;
}

export function IconBtn({ children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={cn('inline-flex h-10 min-h-11 w-10 min-w-11 items-center justify-center rounded-full text-espresso transition hover:bg-espresso/5 active:scale-90 md:min-h-0 md:min-w-0', className)}>
      {children}
    </button>
  );
}

export function BackBar({ title, right, transparent }: { title?: string; right?: ReactNode; transparent?: boolean }) {
  const [, nav] = useLocation();
  const { t } = useLanguage();
  return (
    <div className={cn('sticky top-0 z-30 flex h-14 items-center justify-between px-2', transparent ? 'bg-transparent' : 'bg-ivory/85 backdrop-blur-md border-b border-espresso/5')}>
      <IconBtn data-testid="button-back" onClick={() => (window.history.length > 1 ? window.history.back() : nav('/'))} className={transparent ? 'bg-ivory/80 backdrop-blur' : ''}>
        <ArrowLeft className="h-5 w-5" strokeWidth={1.6} />
      </IconBtn>
      {title && <div className="serif truncate text-[17px]">{t(title)}</div>}
      <div className="flex min-w-10 items-center justify-end gap-1">{right}</div>
    </div>
  );
}

export function HeartSave({ productId, className, dark }: { productId: string; className?: string; dark?: boolean }) {
  const { me, actions } = useStore();
  const { toast } = useUI();
  const { t } = useLanguage();
  const on = me.shelf[productId] === 'wishlist';
  const [burst, setBurst] = useState(0);
  return (
    <button
      data-testid={`button-wishlist-${productId}`}
      aria-label={t('Save to wishlist')}
      onClick={(e) => {
        e.preventDefault(); e.stopPropagation();
        if (on) { actions.setShelf(productId, null).then(() => toast('Removed from wishlist'), (e: unknown) => toast('Could not update wishlist', e instanceof Error ? e.message : undefined)); }
        else if (me.shelf[productId]) { toast('Already on your shelf', 'Find it under My Shelf'); }
        else { actions.setShelf(productId, 'wishlist').then(() => { setBurst((b) => b + 1); toast('Saved to wishlist', 'Only you can see it until you change its privacy'); }, (e: unknown) => toast('Could not save to wishlist', e instanceof Error ? e.message : undefined)); }
      }}
      className={cn('relative flex h-8 w-8 items-center justify-center rounded-full backdrop-blur transition active:scale-90', dark ? 'bg-espresso/40' : 'bg-ivory/85', className)}
    >
      <AnimatePresence>
        {burst > 0 && on && (
          <motion.span key={burst} initial={{ scale: 0.4, opacity: 0.8 }} animate={{ scale: 2.2, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }} className="absolute inset-0 rounded-full border-2 border-rose" />
        )}
      </AnimatePresence>
      <motion.span key={`h${on}`} initial={{ scale: on ? 0.5 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
        <Bookmark className={cn('h-4 w-4', on ? 'fill-rosedeep text-rosedeep' : dark ? 'text-ivory' : 'text-espresso')} strokeWidth={1.7} />
      </motion.span>
    </button>
  );
}

export const STATUS_LABEL: Record<ShelfStatus, string> = { owned: 'Owned', wishlist: 'Wishlist', holygrail: 'Holy Grail', empty: 'Empty' };

export function ProductCard({ p, variant = 'grid', note }: { p: Product; variant?: 'grid' | 'tall'; note?: ReactNode }) {
  const { stats } = useStore();
  const { t } = useLanguage();
  const st = stats(p.id);
  return (
    <Link href={`/product/${p.id}`} data-testid={`card-product-${p.id}`} className="group block">
      <div className="relative overflow-hidden rounded-[14px]">
        <Img src={p.img} alt={p.name} ratio={variant === 'tall' ? 1.3 : 1.12} className="transition-transform duration-700 group-hover:scale-[1.03]" />
        <HeartSave productId={p.id} className="absolute right-2 top-2" />
      </div>
      <div className="px-0.5 pt-2.5">
        <Eyebrow>{p.brand}</Eyebrow>
        <div className="mt-0.5 line-clamp-2 text-[14px] leading-snug text-espresso">{p.name}</div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-cocoa">
          {st.count > 0 ? <><Stars value={st.avg} size={11} /> <span className="font-semibold text-espresso">{st.avg.toFixed(1)}</span></> : <span className="italic" data-testid={`text-unrated-${p.id}`}>{t('Not rated yet')}</span>}
          {note}
        </div>
      </div>
    </Link>
  );
}

export function Masonry({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('masonry columns-2 sm:columns-3 lg:columns-4', className)}>{children}</div>;
}

const NOTE_TONES: Record<string, string> = {
  blush: 'bg-blush text-espresso', butter: 'bg-butter text-espresso', sage: 'bg-sage/50 text-espresso', espresso: 'bg-espresso text-ivory', ivory: 'bg-cream text-espresso',
};

export function PinCard({ pin, onOpen, overlay }: { pin: Pin; onOpen?: () => void; overlay?: ReactNode }) {
  const { productMap, looks } = useStore();
  const { t } = useLanguage();
  const inner = (() => {
    if (pin.kind === 'link') return <div><LinkPinPreview pin={pin} />{pin.caption && <p className="serif px-1 pt-2 text-[14px] italic text-cocoa">{pin.caption}</p>}</div>;
    if (pin.kind === 'note') {
      return (
        <div className={cn('flex min-h-[150px] flex-col justify-between rounded-[14px] p-4', NOTE_TONES[pin.tone ?? 'blush'])}>
          <span className="serif text-[34px] leading-none opacity-40">"</span>
          <p className="serif text-[19px] italic leading-[1.2]">{pin.text}</p>
          {pin.caption && <Eyebrow className="mt-3 !text-current opacity-60">{pin.caption}</Eyebrow>}
        </div>
      );
    }
    if (pin.kind === 'product' && pin.productId) {
      const p = productMap[pin.productId];
      if (!p) return null;
      return (
        <div className="rounded-[14px] bg-card p-2 paper">
          <Img src={p.img} alt={p.name} ratio={1.05} className="rounded-[10px]" />
          <div className="px-1 pb-1 pt-2">
            <Eyebrow className="text-[9px]">{p.brand}</Eyebrow>
            <div className="line-clamp-1 text-[13px]">{p.name}</div>
            {pin.caption && <div className="serif mt-1 text-[13px] italic text-cocoa">{pin.caption}</div>}
          </div>
        </div>
      );
    }
    if (pin.kind === 'look' && pin.lookId) {
      const l = looks.find((x) => x.id === pin.lookId);
      if (!l) return null;
      return (
        <div className="relative overflow-hidden rounded-[14px]">
          <Img src={l.img} alt={l.title} ratio={1.35} />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-espresso/75 to-transparent p-3 pt-10 text-ivory">
          <div className="eyebrow text-ivory/80">{t('Look')}</div>
            <div className="serif text-[17px] leading-tight">{l.title}</div>
          </div>
        </div>
      );
    }
    return (
      <div className="overflow-hidden rounded-[14px]">
        <Img src={pin.img ?? ''} alt={pin.caption ?? 'Pin'} ratio={pin.tall ?? 1.3} />
        {pin.caption && <div className="serif px-1 pt-2 text-[14px] italic text-cocoa">{pin.caption}</div>}
      </div>
    );
  })();
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="relative">
      <button onClick={onOpen} data-testid={`card-pin-${pin.id}`} className="block w-full text-left transition-transform duration-300 hover:-translate-y-0.5">{inner}</button>
      {overlay}
    </motion.div>
  );
}

export function BoardCover({ board, className }: { board: Board; className?: string }) {
  const { productMap, looks } = useStore();
  const imgs = [board.cover, ...board.pins.map((p) => p.img ?? (p.productId ? productMap[p.productId]?.img : p.lookId ? looks.find((l) => l.id === p.lookId)?.img : undefined))]
    .filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) === i) as string[];
  return (
    <div className={cn('grid aspect-[4/3.4] grid-cols-[1.6fr_1fr] grid-rows-2 gap-[3px] overflow-hidden rounded-[16px]', className)}>
      <Img src={imgs[0]} alt={board.title} className="row-span-2" />
      <Img src={imgs[1] ?? imgs[0]} alt="" />
      <Img src={imgs[2] ?? imgs[0]} alt="" />
    </div>
  );
}

export function BoardCard({ board }: { board: Board }) {
  const { userMap } = useStore();
  const { t } = useLanguage();
  const owner = userMap[board.ownerId];
  return (
    <Link href={`/board/${board.id}`} data-testid={`card-board-${board.id}`} className="group block">
      <BoardCover board={board} className="transition-transform duration-500 group-hover:-translate-y-0.5" />
      <div className="mt-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="serif truncate text-[18px] leading-tight">{board.title}</div>
          <div className="mt-0.5 line-clamp-1 text-[12.5px] text-cocoa">{board.desc}</div>
        </div>
        <Eyebrow className="shrink-0 pt-1.5">{board.pins.length} {t('pins')}</Eyebrow>
      </div>
      {owner && owner.id !== 'me' && <div className="mt-1 text-[12px] text-cocoa">{t('by')} @{owner.handle}</div>}
    </Link>
  );
}

export function Empty({ title, line, action, img }: { title: string; line?: string; action?: ReactNode; img?: string }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="relative mb-5 h-28 w-24">
        <div className="absolute inset-0 rotate-[-6deg] rounded-[6px] bg-blush paper" />
        <div className="absolute inset-0 rotate-[4deg] overflow-hidden rounded-[6px] border-[5px] border-b-[18px] border-card bg-butter paper">
          {img && <img src={img} alt="" className="h-full w-full object-cover opacity-80" />}
        </div>
      </div>
      <h3 className="text-[22px] leading-tight">{t(title)}</h3>
      {line && <p className="mt-2 max-w-[260px] text-[13.5px] text-cocoa">{t(line)}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Sheet({ open, onClose, children, title, kicker }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; kicker?: string }) {
  const { t, language } = useLanguage();
  const [viewport, setViewport] = useState<{ height: number; width: number; top: number; left: number } | null>(null);
  useEffect(() => {
    const visual = window.visualViewport;
    if (!open || !visual) return;
    const sync = () => setViewport({ height: visual.height, width: visual.width, top: visual.offsetTop, left: visual.offsetLeft });
    sync();
    visual.addEventListener('resize', sync);
    visual.addEventListener('scroll', sync);
    return () => { visual.removeEventListener('resize', sync); visual.removeEventListener('scroll', sync); };
  }, [open]);
  const viewportStyle = viewport ? {
    height: viewport.height, width: viewport.width, top: viewport.top, left: viewport.left,
    right: 'auto', bottom: 'auto', '--sheet-viewport-height': `${viewport.height}px`,
  } as CSSProperties : undefined;
  return (
    <AnimatePresence>
      {open && (
        <div style={viewportStyle} className="fixed inset-0 z-[60] flex items-end justify-center md:items-center">
          <motion.div className="absolute inset-0 bg-espresso/35 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog" aria-modal="true" aria-label={title ?? kicker ?? 'Dialog'}
            className="relative flex max-h-[calc(var(--sheet-viewport-height,100dvh)_-_max(12px,env(safe-area-inset-top)))] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[26px] bg-ivory text-espresso md:max-h-[min(90dvh,calc(var(--sheet-viewport-height,100dvh)_-_24px))] md:rounded-[26px]"
            style={{ colorScheme: 'light' }}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose(); }}
          >
            <div className="flex justify-center pt-2.5"><span className="h-1 w-10 rounded-full bg-espresso/15" /></div>
            {(title || kicker) && (
              <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-2 pt-3">
                <div className="min-w-0">
                  {kicker && <Eyebrow className="mb-1">{t(kicker)}</Eyebrow>}
                  {title && <h3 className="break-anywhere text-[22px] leading-tight sm:text-[24px]">{t(title)}</h3>}
                </div>
                 <IconBtn onClick={onClose} data-testid="button-close-sheet" aria-label={t('Close')} className="-mr-2 -mt-1 h-11 w-11 shrink-0"><X className="h-5 w-5" strokeWidth={1.6} /></IconBtn>
              </div>
            )}
             {!title && !kicker && <IconBtn onClick={onClose} data-testid="button-close-sheet" aria-label={t('Close')} className="absolute right-2 top-2 z-10 h-11 w-11"><X className="h-5 w-5" strokeWidth={1.6} /></IconBtn>}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(24px+env(safe-area-inset-bottom))]" onPointerDownCapture={(e) => e.stopPropagation()}>{localizeNode(children, language)}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function timeAgo(t: number) {
  const m = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return `${Math.round(d / 7)}w`;
}

export function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`;
}

export async function fileToDataUrl(file: File, max = 900): Promise<string> {
  const url = URL.createObjectURL(file);
  const im = new Image();
  await new Promise((r, j) => { im.onload = r; im.onerror = j; im.src = url; });
  const scale = Math.min(1, max / Math.max(im.width, im.height));
  const c = document.createElement('canvas');
  c.width = Math.round(im.width * scale); c.height = Math.round(im.height * scale);
  c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL('image/jpeg', 0.82);
}

// re-export UI hook from sheets to avoid cycles at call sites
import { useUI } from './ui';
export { useUI };
