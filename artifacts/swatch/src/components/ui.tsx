import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { useUser } from '@clerk/react';
import { AnimatePresence, motion } from 'framer-motion';
import { Archive, ArrowDown, ArrowUp, Check, FolderHeart, Heart, ImagePlus, Link2, LayoutGrid, Palette, Search, Sparkles, Star, StickyNote, Trash2, Upload, Wand2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { REACTIONS, ME_ID, type Pin, type ShelfStatus, type Visibility } from '@/lib/data';
import { PrivacySelector, SaveError } from './privacy';
import { DEFAULT_VISIBILITY, entryErrorMessage } from '@/lib/entries';
import { useStore } from '@/lib/store';
import { DomainToggle, SKIN_REACTIONS, HAIR_REACTIONS, FRAGRANCE_REACTIONS, inDomain, isSkincare, isHaircare, isFragrance, type DomainFilter } from './beauty';
import { Btn, Chip, Eyebrow, Img, Sheet, StarInput, Stars, STATUS_LABEL, fileToDataUrl } from './kit';
import { ProductImportForm } from '@/pages/product-add';
import { PinLinkImporter } from './pin-link-importer';
import { publicPinUrl } from '@/lib/pin-links';
import { useLanguage } from '@/lib/i18n';

type SheetState =
  | { t: 'create' }
  | { t: 'rate'; pid: string }
  | { t: 'shelf'; pid: string }
  | { t: 'pick'; then: 'rate' | 'shelf' }
  | { t: 'saveToBoard'; pin: Omit<Pin, 'id'> }
  | { t: 'addPin'; boardId?: string; toProfile?: boolean; startWithLink?: boolean }
  | { t: 'topShelf' }
  | null;

interface Toast { id: number; title: string; sub?: string }

interface Toast { id: number; title: string; sub?: string }

interface Toast { id: number; title: string; sub?: string }

interface Toast { id: number; title: string; sub?: string }

interface UI {
  open: (s: SheetState) => void;
  close: () => void;
  toast: (title: string, sub?: string) => void;
}
const Ctx = createContext<UI | null>(null);
export const useUI = () => useContext(Ctx)!;

export function UIProvider({ children }: { children: ReactNode }) {
  const { isSignedIn } = useUser();
  const { t } = useLanguage();
  const [, navigate] = useLocation();
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ui = useMemo<UI>(() => ({
    open: (s) => {
      if (s && !isSignedIn) { navigate('/sign-in'); return; }
      setSheet(s);
    },
    close: () => setSheet(null),
    toast: (title, sub) => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t.slice(-1), { id, title, sub }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
    },
  }), [isSignedIn, navigate]);

  return (
    <Ctx.Provider value={ui}>
      {children}
      <CreateSheet open={sheet?.t === 'create'} />
      <PickSheet state={sheet?.t === 'pick' ? sheet : null} />
      <RateSheet pid={sheet?.t === 'rate' ? sheet.pid : null} />
      <ShelfSheet pid={sheet?.t === 'shelf' ? sheet.pid : null} />
      <SaveToBoardSheet pin={sheet?.t === 'saveToBoard' ? sheet.pin : null} />
      <AddPinSheet state={sheet?.t === 'addPin' ? sheet : null} />
      <TopShelfSheet open={sheet?.t === 'topShelf'} />
      <div className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[80] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div key={toast.id} initial={{ y: -30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="pointer-events-auto flex max-w-full items-center gap-3 rounded-full bg-espresso py-2.5 pl-2.5 pr-5 text-ivory shadow-lg" data-testid="status-toast">
              <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.08, type: 'spring', stiffness: 500, damping: 15 }} className="flex h-7 w-7 items-center justify-center rounded-full bg-rose">
                <Check className="h-4 w-4" strokeWidth={2.4} />
              </motion.span>
              <div className="min-w-0 break-anywhere leading-tight">
                <div className="text-[13.5px] font-semibold">{t(toast.title)}</div>
                {toast.sub && <div className="serif text-[12.5px] italic text-ivory/70">{t(toast.sub)}</div>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

function CreateSheet({ open }: { open: boolean }) {
  const ui = useUI();
  const [, nav] = useLocation();
  const items = [
    { icon: Star, label: 'Rate a product', line: 'Stars, a shade or a skin note, a hot take', go: () => ui.open({ t: 'pick', then: 'rate' }), tone: 'bg-blush' },
    { icon: Link2, label: 'Add product by link', line: 'Paste a retailer link, review, then save', go: () => { ui.close(); nav('/products/add'); }, tone: 'bg-sage/45' },
    { icon: Archive, label: 'Add to my shelf', line: 'Owned, wishlist, holy grail, empties', go: () => ui.open({ t: 'pick', then: 'shelf' }), tone: 'bg-butter' },
    { icon: LayoutGrid, label: 'Create a moodboard', line: 'A blank canvas for your beauty era', go: () => { ui.close(); nav('/boards/new'); }, tone: 'bg-sage/45' },
    { icon: ImagePlus, label: 'Add an inspiration pin', line: 'A photo, a product, a note', go: () => ui.open({ t: 'addPin' }), tone: 'bg-cream' },
    { icon: Wand2, label: 'Create a look', line: 'Makeup, skin prep, hair, and what made it', go: () => { ui.close(); nav('/looks/new'); }, tone: 'bg-blush' },
  ];
  return (
    <Sheet open={open} onClose={ui.close} kicker="New entry" title="What are we adding?">
      <div className="mt-2 flex flex-col gap-2">
        {items.map((it, i) => (
          <motion.button key={it.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04 }}
            onClick={it.go} data-testid={`button-create-${i}`} className="flex items-center gap-4 rounded-[18px] p-3 text-left transition hover:bg-espresso/[0.03] active:scale-[0.98]">
            <span className={cn('flex h-12 w-12 items-center justify-center rounded-[14px]', it.tone)}><it.icon className="h-5 w-5" strokeWidth={1.5} /></span>
            <span>
              <span className="serif block text-[18px] leading-tight">{it.label}</span>
              <span className="text-[12.5px] text-cocoa">{it.line}</span>
            </span>
          </motion.button>
        ))}
      </div>
    </Sheet>
  );
}

function ProductPicker({ onPick, selected }: { onPick: (id: string) => void; selected?: string[] }) {
  const { products, catalogError, catalogLoading, refreshCatalog } = useStore();
  const { t } = useLanguage();
  const [q, setQ] = useState('');
  const [dom, setDom] = useState<DomainFilter>('all');
  const [importing, setImporting] = useState(false);
  const list = products.filter((p) => inDomain(p, dom) && `${p.brand} ${p.name} ${p.type} ${p.category}`.toLowerCase().includes(q.toLowerCase()));
  if (importing) return <ProductImportForm initialUrl={q.startsWith('https://') ? q : ''} onCancel={() => setImporting(false)} onComplete={p => { setImporting(false); onPick(p.id); }} />;
  return (
    <div>
      <div className="sticky top-0 z-10 bg-ivory pb-3">
        <div className="flex items-center gap-2 rounded-full border border-espresso/15 bg-card px-4">
          <Search className="h-4 w-4 text-cocoa" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search makeup, skincare, haircare, fragrance…')} className="h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-cocoa/70" data-testid="input-pick-search" />
        </div>
        <DomainToggle value={dom} onChange={setDom} className="mt-2" testPrefix="pick" />
        <button onClick={() => setImporting(true)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-espresso/20 bg-card p-3 text-sm font-semibold" data-testid="button-picker-add-link"><Link2 className="h-4 w-4" />Can’t find it? Add by link</button>
        {catalogLoading && <p className="mt-2 text-xs text-cocoa" role="status">Loading community products…</p>}
        {catalogError && <p className="mt-2 text-xs text-cocoa" role="status">Community products could not load. <button onClick={() => void refreshCatalog()} className="underline">Retry</button>. New imports will still require a duplicate check.</p>}
      </div>
      <div className="flex flex-col">
        {list.map((p) => {
          const on = selected?.includes(p.id);
          return (
            <button key={p.id} onClick={() => onPick(p.id)} data-testid={`button-pick-${p.id}`} className={cn('flex items-center gap-3 rounded-[12px] p-2 text-left transition hover:bg-espresso/[0.03]', on && 'bg-blush/60')}>
              <Img src={p.img} alt={p.name} className="h-12 w-12 shrink-0 rounded-[10px]" />
              <span className="min-w-0 flex-1">
                <Eyebrow className="text-[9px]">{p.brand}</Eyebrow>
                <span className="block truncate text-[14px]">{p.name}</span>
              </span>
              {on && <Check className="h-4 w-4 text-rosedeep" />}
            </button>
          );
        })}
        {list.length === 0 && <p className="py-8 text-center text-[13px] text-cocoa">Nothing matches that. Try a brand name.</p>}
      </div>
    </div>
  );
}

function PickSheet({ state }: { state: { then: 'rate' | 'shelf' } | null }) {
  const ui = useUI();
  return (
    <Sheet open={!!state} onClose={ui.close} kicker={state?.then === 'rate' ? 'Rate' : 'Shelf'} title={state?.then === 'rate' ? 'Which one are we judging?' : 'What are we shelving?'}>
      {state && <ProductPicker onPick={(id) => ui.open({ t: state.then, pid: id })} />}
    </Sheet>
  );
}

const WORDS: Record<number, string> = { 0.5: 'Into the bin', 1: 'Regret', 1.5: 'Not for me', 2: 'Meh', 2.5: 'Fine, I guess', 3: 'Solid', 3.5: 'Pretty good', 4: 'Really like it', 4.5: 'Obsessed', 5: 'Holy grail territory' };

function RateSheet({ pid }: { pid: string | null }) {
  const ui = useUI();
  const { t } = useLanguage();
  const { productMap, myReview, actions } = useStore();
  const p = pid ? productMap[pid] : null;
  const [rating, setRating] = useState(0);
  const [shade, setShade] = useState<string | undefined>();
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [visibility, setVisibility] = useState<Visibility>(DEFAULT_VISIBILITY);
  const initFor = useRef<string | null>(null);
  useEffect(() => {
    if (!pid) { initFor.current = null; return; }
    if (initFor.current === pid) return;
    initFor.current = pid;
    const r = myReview(pid);
    setRating(r?.rating ?? 0); setShade(r?.shade); setTags(r?.tags ?? []); setText(r?.text ?? ''); setSaved(false); setVisibility(r ? r.visibility ?? 'public' : DEFAULT_VISIBILITY);
  }, [pid, myReview]);
  if (!p) return <Sheet open={false} onClose={ui.close}>{null}</Sheet>;
  const editing = !!myReview(p.id);
  const skin = isSkincare(p);
  const hair = isHaircare(p);
  const fragrance = isFragrance(p);
  const reactions = fragrance ? FRAGRANCE_REACTIONS : hair ? HAIR_REACTIONS : skin ? SKIN_REACTIONS : REACTIONS;
  const save = async () => {
    if (saving) return;
    setSaving(true); setError('');
    try {
      await actions.rate(p.id, { rating, shade, tags, text: text.trim(), visibility });
      setSaved(true);
      setTimeout(() => { ui.close(); ui.toast(editing ? 'Review updated' : 'Rated and shelved', `${rating} stars for ${p.name}`); }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your review. Try again.');
    } finally { setSaving(false); }
  };
  return (
    <Sheet open onClose={ui.close}>
      <div className="flex items-center gap-3 pb-1 pt-3">
        <Img src={p.img} alt={p.name} className="h-14 w-14 shrink-0 rounded-[12px]" />
        <div className="min-w-0">
          <Eyebrow>{p.brand}</Eyebrow>
          <div className="serif truncate text-[19px] leading-tight">{p.name}</div>
        </div>
      </div>
      <div className="mt-5 flex flex-col items-center rounded-[22px] bg-blush/60 px-3 py-5">
        <StarInput value={rating} onChange={setRating} />
        <AnimatePresence mode="wait">
          <motion.div key={rating} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="serif mt-3 h-7 text-[20px] italic">
            {rating ? <>{rating.toFixed(1)} <span className="text-cocoa">&middot; {WORDS[rating]}</span></> : <span className="text-cocoa">Tap a star. Halves count.</span>}
          </motion.div>
        </AnimatePresence>
      </div>
      {!skin && !hair && p.shades.length > 0 && <>
      <Eyebrow className="mb-2 mt-6">Shade <span className="normal-case tracking-normal text-cocoa/70">(optional)</span></Eyebrow>
      <div className="flex flex-wrap gap-2">
        {p.shades.map((s) => (
          <button key={s.name} onClick={() => setShade(shade === s.name ? undefined : s.name)} data-testid={`button-shade-${s.name}`}
            className={cn('flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[12.5px] transition', shade === s.name ? 'border-espresso bg-card' : 'border-espresso/12')}>
            <span className="h-6 w-6 rounded-full ring-1 ring-espresso/10" style={{ background: s.hex }} />{s.name}
          </button>
        ))}
      </div>
      </>}
      <Eyebrow className="mb-2 mt-6">Quick reactions</Eyebrow>
      <div className="flex flex-wrap gap-2">
        {reactions.map((r) => (
          <Chip key={r} active={tags.includes(r)} onClick={() => setTags((t) => (t.includes(r) ? t.filter((x) => x !== r) : [...t, r]))} testId={`chip-reaction-${r}`}>{r}</Chip>
        ))}
      </div>
      <Eyebrow className="mb-2 mt-6">Spill the tea</Eyebrow>
      <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 280))} rows={3} placeholder={t(fragrance ? 'How does the scent develop? How long does it last?' : hair ? 'How did it work for your hair or scalp? Mention your hair type and routine.' : skin ? 'Two lines is plenty. How did your skin get along with it?' : 'Two lines is plenty. How does it wear?')} data-testid="input-review"
        className="w-full resize-none rounded-[16px] border border-espresso/12 bg-card p-3.5 text-[14px] outline-none focus:border-rose" />
      <div className="text-right text-[11px] text-cocoa">{text.length}/280</div>
      <Eyebrow className="mb-2 mt-4">Who can see this review</Eyebrow>
      <PrivacySelector value={visibility} onChange={setVisibility} disabled={saving} compact testId="review-privacy" />
      {error && <p role="alert" className="mt-2 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid="status-save-review-error">{error}</p>}
      <div className="mt-3 flex gap-2">
        {editing && (
          <Btn variant="line" disabled={saving} onClick={async () => {
            setSaving(true); setError('');
            try { await actions.deleteReview(p.id); ui.close(); ui.toast('Review deleted'); }
            catch (err) { setError(err instanceof Error ? err.message : 'Could not delete your review. Try again.'); }
            finally { setSaving(false); }
          }} data-testid="button-delete-review"><Trash2 className="h-4 w-4" /></Btn>
        )}
        <Btn className="flex-1 h-13 py-3.5" disabled={!rating || saved || saving} onClick={() => void save()} data-testid="button-save-rating">
          <AnimatePresence mode="wait">
            {saved ? (
              <motion.span key="s" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-2"><Check className="h-4 w-4" /> Saved</motion.span>
            ) : (
              <motion.span key="n">{saving ? 'Saving…' : editing ? 'Update review' : 'Save rating'}</motion.span>
            )}
          </AnimatePresence>
        </Btn>
      </div>
    </Sheet>
  );
}

function ShelfSheet({ pid }: { pid: string | null }) {
  const ui = useUI();
  const { productMap, me, actions, myReview } = useStore();
  const p = pid ? productMap[pid] : null;
  const curVis = p ? me.shelfVisibility?.[p.id] : undefined;
  const [vis, setVis] = useState<Visibility>(DEFAULT_VISIBILITY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setVis(curVis ?? DEFAULT_VISIBILITY); setError(''); }, [pid, curVis]);
  const apply = async (status: ShelfStatus | null, v: Visibility, done?: () => void) => {
    if (!p) return;
    setBusy(true); setError('');
    try { await actions.setShelf(p.id, status, v); done?.(); }
    catch (err) { setError(entryErrorMessage(err)); }
    finally { setBusy(false); }
  };
  if (!p) return <Sheet open={false} onClose={ui.close}>{null}</Sheet>;
  const cur = me.shelf[p.id];
  const r = myReview(p.id);
  const opts: { s: ShelfStatus; line: string; icon: typeof Heart }[] = [
    { s: 'owned', line: 'On the vanity right now', icon: Archive },
    { s: 'holygrail', line: 'Would rescue in a fire', icon: Sparkles },
    { s: 'wishlist', line: 'Pretty things you are dreaming about', icon: Heart },
    { s: 'empty', line: 'Used to the last drop', icon: Palette },
  ];
  return (
    <Sheet open onClose={ui.close} kicker={p.brand} title={p.name}>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {opts.map((o) => (
          <button key={o.s} data-testid={`button-shelf-${o.s}`}
            disabled={busy} onClick={() => void apply(o.s, vis, () => { ui.close(); ui.toast(`Moved to ${STATUS_LABEL[o.s]}`, o.line); })}
            className={cn('rounded-[16px] border p-3 text-left transition active:scale-[0.97]', cur === o.s ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/12 bg-card hover:border-espresso/30')}>
            <o.icon className="mb-3 h-5 w-5" strokeWidth={1.5} />
            <div className="serif text-[17px] leading-tight">{STATUS_LABEL[o.s]}</div>
            <div className={cn('mt-0.5 text-[11.5px]', cur === o.s ? 'text-ivory/70' : 'text-cocoa')}>{o.line}</div>
          </button>
        ))}
      </div>
      <Eyebrow className="mb-2 mt-4">Who can see this on your shelf</Eyebrow>
      <PrivacySelector value={vis} compact disabled={busy} testId="shelf-privacy" onChange={(v) => { setVis(v); if (cur) void apply(cur, v, () => ui.toast('Shelf privacy updated')); }} />
      <SaveError message={error} />
      <div className="mt-4 flex flex-col divide-y divide-espresso/8 rounded-[16px] border border-espresso/10 bg-card">
        <button className="flex items-center justify-between p-3.5 text-[14px]" onClick={() => ui.open({ t: 'rate', pid: p.id })} data-testid="button-shelf-rate">
          <span className="flex items-center gap-3"><Star className="h-4 w-4" strokeWidth={1.6} /> {r ? 'Edit my review' : 'Rate it'}</span>
          {r && <Stars value={r.rating} />}
        </button>
        <button className="flex items-center gap-3 p-3.5 text-[14px]" onClick={() => ui.open({ t: 'saveToBoard', pin: { kind: 'product', productId: p.id } })} data-testid="button-shelf-board">
          <FolderHeart className="h-4 w-4" strokeWidth={1.6} /> Add to a moodboard
        </button>
        {cur && (
          <button className="flex items-center gap-3 p-3.5 text-[14px] text-destructive" disabled={busy} onClick={() => void apply(null, vis, () => { ui.close(); ui.toast('Removed from your shelf'); })} data-testid="button-shelf-remove">
            <Trash2 className="h-4 w-4" strokeWidth={1.6} /> Remove from collection
          </button>
        )}
      </div>
    </Sheet>
  );
}

function SaveToBoardSheet({ pin }: { pin: Omit<Pin, 'id'> | null }) {
  const ui = useUI();
  const [, nav] = useLocation();
  const { boards, actions } = useStore();
  const mine = boards.filter((b) => b.ownerId === ME_ID);
  const [vis, setVis] = useState<Visibility>(DEFAULT_VISIBILITY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (pin) { setVis(DEFAULT_VISIBILITY); setError(''); } }, [pin]);
  const save = async (target: string, title: string) => {
    if (!pin || busy) return;
    setBusy(true); setError('');
    try {
      if (target === 'profile') await actions.addProfilePin(pin, vis); else await actions.addPin(target, pin, vis);
      ui.close(); ui.toast(target === 'profile' ? 'Pinned to your profile' : `Saved to ${title}`);
    } catch (err) { setError(entryErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!pin} onClose={ui.close} kicker="Save" title="Pick a board">
      <PrivacySelector value={vis} onChange={setVis} compact disabled={busy} testId="save-pin-privacy" className="mb-3" />
      <SaveError message={error} />
      <div className="mt-1 flex flex-col gap-1">
        <button disabled={busy} onClick={() => void save('profile', '')}
          className="flex items-center gap-3 rounded-[14px] p-2 text-left hover:bg-espresso/[0.03]" data-testid="button-save-profile">
          <span className="flex h-14 w-14 items-center justify-center rounded-[12px] bg-butter"><Sparkles className="h-5 w-5" strokeWidth={1.5} /></span>
          <span><span className="serif block text-[17px]">My profile moodboard</span><span className="text-[12px] text-cocoa">The scrapbook on your profile</span></span>
        </button>
        {mine.map((b) => (
          <button key={b.id} disabled={busy} onClick={() => void save(b.id, b.title)}
            className="flex items-center gap-3 rounded-[14px] p-2 text-left hover:bg-espresso/[0.03]" data-testid={`button-save-board-${b.id}`}>
            <Img src={b.cover} alt={b.title} className="h-14 w-14 shrink-0 rounded-[12px]" />
            <span><span className="serif block break-anywhere text-[17px]">{b.title}</span><span className="text-[12px] text-cocoa">{b.pins.length} pins</span></span>
          </button>
        ))}
        <Btn variant="line" className="mt-3" onClick={() => { ui.close(); nav('/boards/new'); }} data-testid="button-new-board-from-save">New board</Btn>
      </div>
    </Sheet>
  );
}

function AddPinSheet({ state }: { state: { boardId?: string; toProfile?: boolean; startWithLink?: boolean } | null }) {
  const ui = useUI();
  const { t } = useLanguage();
  const { boards, looks, actions } = useStore();
  const mine = boards.filter((b) => b.ownerId === ME_ID);
  const [kind, setKind] = useState<Pin['kind']>('image');
  const [target, setTarget] = useState<string>('profile');
  const [imgData, setImg] = useState<string | undefined>();
  const [productId, setProductId] = useState<string | undefined>();
  const [lookId, setLookId] = useState<string | undefined>();
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [link, setLink] = useState('');
  const [linkPin, setLinkPin] = useState<Omit<Pin, 'id'> | null>(null);
  const [tone, setTone] = useState<Pin['tone']>('blush');
  const [vis, setVis] = useState<Visibility>(DEFAULT_VISIBILITY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const key = state ? `${state.boardId ?? ''}${state.toProfile ? 'p' : ''}${state.startWithLink ? 'l' : ''}` : null;
  useEffect(() => {
    if (key === null) return;
    setKind(state?.startWithLink ? 'link' : 'image'); setLinkPin(null); setImg(undefined); setProductId(undefined); setLookId(undefined); setText(''); setCaption(''); setLink(''); setTone('blush'); setError('');
    const tb = mine.find((b) => b.id === (state?.boardId ?? ''));
    setVis(tb?.visibility ?? DEFAULT_VISIBILITY);
    setTarget(state?.boardId ?? (state?.toProfile ? 'profile' : mine[0]?.id ?? 'profile'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const safeLink = link.trim() ? publicPinUrl(link) : undefined;
  const invalidLink = kind !== 'link' && !!link.trim() && !safeLink;
  const valid = !invalidLink && (kind === 'link' ? !!linkPin : kind === 'image' ? !!imgData : kind === 'product' ? !!productId : kind === 'look' ? !!lookId : text.trim().length > 0);
  const submit = async () => {
    if (!valid || busy) return;
    const pin: Omit<Pin, 'id'> = kind === 'link' && linkPin ? { ...linkPin, caption: caption.trim() || undefined } : { kind, caption: caption.trim() || undefined, link: safeLink };
    if (kind === 'image') { pin.img = imgData; pin.tall = 1.25; }
    if (kind === 'product') pin.productId = productId;
    if (kind === 'look') pin.lookId = lookId;
    if (kind === 'note') { pin.text = text.trim(); pin.tone = tone; }
    setBusy(true); setError('');
    try {
      if (target === 'profile') await actions.addProfilePin(pin, vis);
      else await actions.addPin(target, pin, vis);
    } catch (err) { setError(entryErrorMessage(err, 'Could not save this pin. Your draft is still here.')); setBusy(false); return; }
    setBusy(false);
    ui.close();
    ui.toast('Pinned', target === 'profile' ? 'Added to your profile moodboard' : `Added to ${mine.find((b) => b.id === target)?.title}`);
  };
  const kinds: { k: Pin['kind']; label: string; icon: typeof Upload }[] = [
    { k: 'link', label: 'Link', icon: Link2 },
    { k: 'image', label: 'Upload', icon: Upload }, { k: 'product', label: 'Product', icon: Archive }, { k: 'note', label: 'Note', icon: StickyNote }, { k: 'look', label: 'Look', icon: Wand2 },
  ];
  return (
    <Sheet open={!!state} onClose={ui.close} kicker="Inspiration" title="Add a pin">
      <div className="mt-1 grid grid-cols-5 gap-1 sm:gap-1.5">
        {kinds.map((k) => (
          <button key={k.k} onClick={() => setKind(k.k)} data-testid={`button-pinkind-${k.k}`}
            className={cn('flex flex-col items-center gap-1.5 rounded-[14px] border py-3 text-[12px] font-semibold transition', kind === k.k ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/12 bg-card')}>
            <k.icon className="h-4 w-4" strokeWidth={1.6} />{k.label}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {state && <div className={kind === 'link' ? '' : 'hidden'}><PinLinkImporter key={key} onChange={setLinkPin} /></div>}
        {kind === 'image' && (
          <div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="input-pin-file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImg(await fileToDataUrl(f)); }} />
            <button onClick={() => fileRef.current?.click()} data-testid="button-upload-pin" className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[18px] border border-dashed border-espresso/25 bg-blush/40">
              {imgData ? <img src={imgData} alt="Upload preview" className="absolute inset-0 h-full w-full object-cover" /> : (
                <span className="flex flex-col items-center gap-2 text-cocoa"><ImagePlus className="h-6 w-6" strokeWidth={1.4} /><span className="serif text-[16px] italic">Choose a photo from your camera roll</span></span>
              )}
            </button>
          </div>
        )}
        {kind === 'product' && <div className="max-h-[60vh] overflow-y-auto"><ProductPicker onPick={setProductId} selected={productId ? [productId] : []} /></div>}
        {kind === 'look' && (
          <div className="grid max-h-[300px] grid-cols-3 gap-2 overflow-y-auto">
            {looks.map((l) => (
              <button key={l.id} onClick={() => setLookId(l.id)} data-testid={`button-picklook-${l.id}`} className={cn('relative overflow-hidden rounded-[12px] ring-offset-2 ring-offset-ivory transition', lookId === l.id && 'ring-2 ring-espresso')}>
                <Img src={l.img} alt={l.title} ratio={1.3} />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-espresso/70 p-1.5 text-left text-[11px] text-ivory">{l.title}</span>
              </button>
            ))}
          </div>
        )}
        {kind === 'note' && (
          <div>
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 120))} rows={3} placeholder={t('a little line for the board')} data-testid="input-pin-note"
              className="serif w-full resize-none rounded-[16px] border border-espresso/12 bg-card p-3.5 text-[18px] italic outline-none focus:border-rose" />
            <div className="mt-2 flex gap-2">
              {(['blush', 'butter', 'sage', 'ivory', 'espresso'] as const).map((t) => (
                <button key={t} onClick={() => setTone(t)} data-testid={`button-tone-${t}`} aria-label={t}
                  className={cn('h-8 w-8 rounded-full ring-1 ring-espresso/10 ring-offset-2 ring-offset-ivory', tone === t && 'ring-2 ring-espresso', { blush: 'bg-blush', butter: 'bg-butter', sage: 'bg-sage', ivory: 'bg-cream', espresso: 'bg-espresso' }[t])} />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="mt-4 grid gap-2">
        <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t('Caption (optional)')} data-testid="input-pin-caption" className="h-11 rounded-full border border-espresso/12 bg-card px-4 text-[14px] outline-none focus:border-rose" />
        {kind !== 'link' && <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t('Source link (optional)')} type="url" aria-label={t('Source link (optional)')} data-testid="input-pin-link" className="h-11 rounded-full border border-espresso/12 bg-card px-4 text-[14px] outline-none focus:border-rose" />}
        {invalidLink && <p role="alert" className="text-xs text-destructive">Use a public HTTPS source link, or clear the field.</p>}
      </div>
      <Eyebrow className="mb-2 mt-5">Pin to</Eyebrow>
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
        <Chip active={target === 'profile'} onClick={() => setTarget('profile')} testId="chip-target-profile">Profile moodboard</Chip>
        {mine.map((b) => <Chip key={b.id} active={target === b.id} onClick={() => setTarget(b.id)} testId={`chip-target-${b.id}`}>{b.title}</Chip>)}
      </div>
      <Eyebrow className="mb-2 mt-5">Who can see this pin</Eyebrow>
      <PrivacySelector value={vis} onChange={setVis} compact disabled={busy} testId="add-pin-privacy" />
      <SaveError message={error} onRetry={() => void submit()} />
      <Btn className="mt-5 w-full" disabled={!valid || busy} onClick={() => void submit()} data-testid="button-submit-pin">{busy ? 'Saving…' : 'Pin it'}</Btn>
    </Sheet>
  );
}

function TopShelfSheet({ open }: { open: boolean }) {
  const ui = useUI();
  const { me, actions, productMap, products } = useStore();
  const [sel, setSel] = useState<string[]>(me.topShelf);
  const [importing, setImporting] = useState(false);
  useEffect(() => { if (open) setImporting(false); }, [open]);
  useEffect(() => { if (open) setSel(me.topShelf); }, [open, me.topShelf]);
  const owned = Object.entries(me.shelf).filter(([, s]) => s !== 'wishlist').map(([id]) => id);
  // Keep saved IDs intact while shared metadata loads; only hide unresolved
  // choices from the picker, never delete them from the person's collection.
  const pool = [...owned.filter(id => !!productMap[id]), ...products.map((p) => p.id).filter((id) => !owned.includes(id))];
  const move = (i: number, d: number) => setSel((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });
  return (
    <Sheet open={open} onClose={ui.close} kicker="My Top Shelf" title="Your five, in order">
      {importing ? <ProductImportForm onCancel={() => setImporting(false)} onComplete={p => { setSel(ids => ids.includes(p.id) || ids.length >= 5 ? ids : [...ids, p.id]); setImporting(false); }} /> : <>
      <div className="mt-2 flex flex-col gap-1.5">
        {sel.map((id, i) => {
          const p = productMap[id];
          return (
            <motion.div layout key={id} className="grid grid-cols-[24px_44px_minmax(0,1fr)] items-center gap-2 rounded-[14px] bg-card p-2 paper sm:flex sm:gap-3">
              <span className="serif w-6 text-center text-[22px] italic text-rosedeep">{i + 1}</span>
              <Img src={p?.img ?? '/img/product-placeholder.svg'} alt={p?.name ?? 'Saved product'} className="h-11 w-11 shrink-0 rounded-[10px]" />
              <span className="min-w-0 flex-1"><Eyebrow className="text-[9px]">{p?.brand ?? 'Saved product'}</Eyebrow><span className="block truncate text-[13.5px]">{p?.name ?? 'Product details not loaded yet'}</span></span>
              <div className="col-start-3 flex justify-end gap-1 sm:contents">
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-20 md:h-7 md:w-7" data-testid={`button-top-up-${id}`}><ArrowUp className="h-4 w-4" /></button>
                <button onClick={() => move(i, 1)} disabled={i === sel.length - 1} aria-label="Move down" className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-20 md:h-7 md:w-7" data-testid={`button-top-down-${id}`}><ArrowDown className="h-4 w-4" /></button>
                <button onClick={() => setSel((s) => s.filter((x) => x !== id))} aria-label="Remove" className="flex h-11 w-11 shrink-0 items-center justify-center text-cocoa md:h-7 md:w-7" data-testid={`button-top-remove-${id}`}><Trash2 className="h-4 w-4" /></button>
              </div>
            </motion.div>
          );
        })}
        {sel.length < 5 && <div className="rounded-[14px] border border-dashed border-espresso/20 p-3 text-center text-[13px] text-cocoa">{5 - sel.length} spot{5 - sel.length > 1 ? 's' : ''} open. Pick from below.</div>}
      </div>
      <Eyebrow className="mb-2 mt-5">Your collection first</Eyebrow>
      <button disabled={sel.length >= 5} onClick={() => setImporting(true)} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-espresso/20 p-3 text-sm font-semibold disabled:opacity-40" data-testid="button-topshelf-add-link"><Link2 className="h-4 w-4" />Add a product by link</button>
      <div className="grid grid-cols-4 gap-2">
        {pool.filter((id) => !sel.includes(id)).map((id) => {
          const p = productMap[id];
          return (
            <button key={id} disabled={sel.length >= 5} onClick={() => setSel((s) => [...s, id])} data-testid={`button-top-add-${id}`} className="text-left disabled:opacity-40">
              <Img src={p.img} alt={p.name} ratio={1} className="rounded-[10px]" />
              <span className="mt-1 block truncate text-[10.5px] text-cocoa">{p.name}</span>
            </button>
          );
        })}
      </div>
      <Btn className="sticky bottom-0 mt-5 w-full" onClick={() => { actions.setTopShelf(sel); ui.close(); ui.toast('Top Shelf saved'); }} data-testid="button-save-topshelf">Save my Top Shelf</Btn>
      </>}
    </Sheet>
  );
}
