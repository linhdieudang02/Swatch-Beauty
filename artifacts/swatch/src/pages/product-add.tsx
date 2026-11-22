import { PrivacySelector } from '@/components/privacy';
import { DEFAULT_VISIBILITY } from '@/lib/entries';
import type { Visibility } from '@/lib/data';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Check, ClipboardPaste, Link2, Loader2, PencilLine, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { findCatalogMatches, usePreviewProductLink, type ProductLinkPreview, type CatalogMatch } from '@workspace/api-client-react';
import { cn } from '@/lib/utils';
import type { BeautyDomain, Category, Product, ShelfStatus } from '@/lib/data';
import { useStore } from '@/lib/store';
import { findLinkedProduct } from '@/lib/product-import';
import { possibleProductMatch } from '@workspace/product-identity';
import { catsFor } from '@/components/beauty';
import { BackBar, Btn, Chip, Eyebrow, Img, STATUS_LABEL, useUI } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

const PLACEHOLDER = `${import.meta.env.BASE_URL}img/product-placeholder.svg`;
const SOURCES = ['Amazon', 'Sephora', 'YesStyle', 'Olive Young', 'Ulta', 'Target', 'iHerb', 'Stylevana', 'Cult Beauty', 'Lookfantastic', 'Space NK'];
const STATUSES: ShelfStatus[] = ['wishlist', 'owned', 'holygrail', 'empty'];
const SKIN_TYPE_OPTIONS = ['Normal', 'Dry', 'Oily', 'Combination', 'Sensitive', 'All skin types'];
const HAIR_TYPE_OPTIONS = ['Straight', 'Wavy', 'Curly', 'Coily', 'All hair types'];

type Phase = 'idle' | 'loading' | 'error' | 'review';
interface Draft { name: string; brand: string; desc: string; img: string; price: string; currency: string; domain: BeautyDomain | ''; category: string; status: ShelfStatus; skinTypes: string[]; hairTypes: string[]; fragranceNotes: string }
const blankDraft: Draft = { name: '', brand: '', desc: '', img: '', price: '', currency: '', domain: '', category: '', status: 'wishlist', skinTypes: [], hairTypes: [], fragranceNotes: '' };

function parseFragranceNotes(value: string) {
  return [...new Set(value.split(/[,;\n]+/).map((note) => note.trim()).filter(Boolean))].slice(0, 20).map((note) => note.slice(0, 80));
}

function validUrl(v: string): URL | null {
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') ? u : null;
  } catch { return null; }
}
function extractUrl(text: string): string {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
  const m = (line ?? '').match(/https?:\/\/\S+/);
  return m ? m[0] : (line ?? '');
}
function friendlyError(e: unknown): string {
  const raw = (e as { data?: { error?: string }; message?: string })?.data?.error ?? (e as Error)?.message ?? '';
  const status = (e as { status?: number })?.status;
  if (status === 401) return 'Your session expired. Sign in again to read links.';
  if (status === 429) return 'Too many links in a row. Give it a minute, then try again.';
  if (status && status >= 500) return 'The retailer page did not answer in time. You can retry or fill in the details yourself.';
  if (/support|domain/i.test(raw)) return "We can't read that store yet. Try a link from one of the supported retailers below, or add it by hand.";
  if (/fetch|network/i.test(raw)) return 'Could not reach Swatch. Check your connection and retry.';
  return raw && raw.length < 140 ? raw : 'Something went wrong reading that link.';
}

export default function ProductAddPage() {
  return <ProductImportForm />;
}

export function ProductImportForm({ onComplete, onCancel, initialUrl = '' }: { onComplete?: (product: Product) => void; onCancel?: () => void; initialUrl?: string }) {
  const embedded = !!onComplete;
  const { t } = useLanguage();
  const { products, actions, me } = useStore();
  const ui = useUI();
  const [, nav] = useLocation();
  const preview = usePreviewProductLink();
  const [url, setUrl] = useState(initialUrl);
  const [phase, setPhase] = useState<Phase>('idle');
  const [err, setErr] = useState('');
  const [result, setResult] = useState<ProductLinkPreview | null>(null);
  const [manual, setManual] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [drag, setDrag] = useState(false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const reqId = useRef(0);
  const [sharedExact, setSharedExact] = useState<Product>();
  const [sharedCandidates, setSharedCandidates] = useState<Product[]>([]);
  const [matchError, setMatchError] = useState('');
  const [matching, setMatching] = useState(false);
  const [confirmDistinct, setConfirmDistinct] = useState(false);
  const [matchAttempt, setMatchAttempt] = useState(0);
  const matchRequest = useRef(0);

  const parsed = validUrl(url);
  const existing = sharedExact ?? (parsed ? findLinkedProduct(products, parsed.href) : undefined) ?? (result?.url ? findLinkedProduct(products, result.url) : undefined);
  const resolveMatch = (m: CatalogMatch): Product | undefined => m.product ?? products.find(p => p.id === m.id);
  const localCandidates = draft.name.trim() && draft.brand.trim()
    ? products.filter(p => p.id !== existing?.id && possibleProductMatch({ ...draft, domain: draft.domain || undefined }, p)) : [];
  const candidates = [...new Map([...sharedCandidates, ...localCandidates].filter(p => p.id !== existing?.id).map(p => [p.id, p])).values()].slice(0, 6);

  useEffect(() => {
    const request = ++matchRequest.current;
    setSharedExact(undefined); setSharedCandidates([]); setConfirmDistinct(false); setMatchError('');
    if (!validUrl(url) && (!draft.name.trim() || !draft.brand.trim())) { setMatching(false); return; }
    setMatching(true);
    const timer = setTimeout(async () => {
      try {
        const matches = await findCatalogMatches({ url: result?.url ?? (validUrl(url)?.href), name: draft.name.trim(), brand: draft.brand.trim(), domain: draft.domain || undefined });
        if (request !== matchRequest.current) return;
        setSharedExact(matches.exact ? resolveMatch(matches.exact) : undefined);
        setSharedCandidates(matches.candidates.map(resolveMatch).filter((p): p is Product => !!p));
      } catch {
        if (request === matchRequest.current) setMatchError('Could not check the shared catalog yet. Your draft is safe; we will recheck before saving.');
      } finally { if (request === matchRequest.current) setMatching(false); }
    }, 450);
    return () => { clearTimeout(timer); ++matchRequest.current; };
    // Products are resolved from the latest render when this identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, result?.url, draft.name, draft.brand, draft.domain, matchAttempt]);

  const finish = (product: Product) => {
    if (onComplete) onComplete(product);
    else nav(`/product/${product.id}`);
  };
  const [visibility, setVisibility] = useState<Visibility>(DEFAULT_VISIBILITY);
  const useExisting = async (product: Product) => {
    try {
      const saved = await actions.rememberProduct(product, embedded ? null : me.shelf[product.id] ?? draft.status, me.shelfVisibility?.[product.id] ?? visibility);
      ui.toast('Existing product selected', 'No duplicate was created');
      finish(saved);
    } catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not save the selection.'); }
  };

  const reset = (next: string) => {
    reqId.current++;
    ++matchRequest.current; setSharedExact(undefined); setSharedCandidates([]); setMatchError('');
    setUrl(next); setPhase('idle'); setErr(''); setResult(null); setManual(false); setDraft(blankDraft); setTouched(false); setSaveError('');
  };

  const fetchPreview = async (raw = url) => {
    const u = validUrl(raw);
    if (!u) { setPhase('error'); setErr('That does not look like a full web address. Paste the whole link, starting with https://'); return; }
    const id = ++reqId.current;
    setPhase('loading'); setErr(''); setResult(null); setManual(false); setDraft(blankDraft); setTouched(false);
    try {
      const r = await preview.mutateAsync({ data: { url: u.href } });
      if (id !== reqId.current) return;
      setResult(r);
      setDraft({ ...blankDraft, name: r.name ?? '', brand: r.brand ?? '', desc: r.description ?? '', img: r.image ?? '',
        price: r.price != null ? String(r.price) : '', currency: r.currency ?? '',
        skinTypes: r.listingDetails?.skinTypes ?? [], hairTypes: r.listingDetails?.hairTypes ?? [],
        fragranceNotes: r.listingDetails?.fragranceNotes?.join(', ') ?? '' });
      setPhase('review');
    } catch (e) {
      if (id !== reqId.current) return;
      setErr(friendlyError(e)); setPhase('error');
    }
  };

  const startManual = () => { reqId.current++; setResult(null); setManual(true); setDraft(blankDraft); setPhase('review'); };

  const take = (text: string) => { const v = extractUrl(text); reset(v); if (validUrl(v)) void fetchPreview(v); };
  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setDrag(false);
    const t = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (t) take(t);
  };
  const pasteClip = async () => {
    try { const t = await navigator.clipboard.readText(); if (t) take(t); } catch { ui.toast('Clipboard is locked', 'Long-press the field and paste instead'); }
  };

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const toggleProfileType = (key: 'skinTypes' | 'hairTypes', value: string, allValue: string) => setDraft((d) => {
    const current = d[key];
    if (current.includes(value)) return { ...d, [key]: current.filter((item) => item !== value) };
    return { ...d, [key]: value === allValue ? [value] : [...current.filter((item) => item !== allValue), value] };
  });
  const priceNum = draft.price.trim() === '' ? null : Number(draft.price);
  const errors = {
    name: !draft.name.trim() ? 'Give it a name' : draft.name.trim().length > 300 ? 'Use 300 characters or fewer' : '',
    domain: !draft.domain ? 'Choose a beauty category' : '',
    category: !draft.category ? 'Pick a category' : '',
    price: priceNum !== null && (!Number.isFinite(priceNum) || priceNum < 0) ? 'Use a number of zero or more' : '',
    currency: priceNum !== null && !/^[A-Za-z]{3}$/.test(draft.currency.trim()) ? 'Add a 3-letter currency, like USD' : '',
    img: draft.img.trim() && !validUrl(draft.img) ? 'Image must be a full https link' : '',
    url: url.trim() && !parsed ? 'Use a valid HTTPS purchase link' : '',
  };
  const valid = !Object.values(errors).some(Boolean);

  const save = async () => {
    if (saving) return;
    if (existing) { useExisting(existing); return; }
    setTouched(true);
    if (!valid || !draft.domain) return;
    if (candidates.length && !confirmDistinct) { setSaveError('Choose an existing product above or confirm this is a different product.'); return; }
    setSaving(true); setSaveError('');
    try {
    const today = new Date().toISOString().slice(0, 10);
    const source = result?.url ?? parsed?.href;
    const retailer = result?.retailer ?? parsed?.hostname.replace(/^www\./, '');
    const priceLabel = priceNum !== null ? `${priceNum} ${draft.currency.trim().toUpperCase()}` : 'Price not listed';
    const p = await actions.addProduct({
      name: draft.name.trim(), brand: draft.brand.trim() || 'Unknown brand',
      category: draft.category as Category, type: draft.category, domain: draft.domain,
      price: priceNum ?? 0, priceKnown: priceNum !== null,
      currency: priceNum !== null ? draft.currency.trim().toUpperCase() : undefined,
      img: draft.img.trim() || PLACEHOLDER, desc: draft.desc.trim(),
      finish: 'unspecified',
      aesthetics: [], shades: [],
      skincare: draft.domain === 'skincare' ? { skinTypes: draft.skinTypes, concerns: [], keyIngredients: [], texture: draft.category, size: '' } : undefined,
      haircare: draft.domain === 'haircare' ? { hairTypes: draft.hairTypes, concerns: [], keyIngredients: [], texture: draft.category, size: '' } : undefined,
      fragranceNotes: draft.domain === 'fragrance' ? parseFragranceNotes(draft.fragranceNotes) : undefined,
      sourceUrl: source, importedAt: today,
      retailers: source && retailer ? [{
        name: retailer, url: source, checkedAt: today, priceLabel,
        ...(retailer === 'Olive Young' || parsed?.hostname === 'global.oliveyoung.com' ? { regionNote: 'Olive Young Global does not ship to the U.S. (50 states and D.C.); check destination availability.' } : {}),
      }] : undefined,
    }, embedded ? null : draft.status, { sourceUrls: parsed ? [parsed.href] : undefined, confirmDistinct }, visibility);
    ui.toast(embedded ? 'Product selected' : 'Saved to your shelf', embedded ? 'Continue where you left off' : STATUS_LABEL[draft.status]);
    finish(p);
    } catch (error) {
      const conflict = (error as { data?: { error?: string; candidates?: CatalogMatch[] } }).data;
      if (conflict?.candidates) {
        setSharedCandidates(conflict.candidates.map(resolveMatch).filter((p): p is Product => !!p));
        setConfirmDistinct(false);
      }
      setSaveError(conflict?.error ?? (error instanceof Error ? error.message : 'The product could not be saved. Please retry.'));
      setSaving(false);
    }
  };

  return (
    <Localized>
    <div className={embedded ? '' : 'pb-nav'}>
      {embedded ? <button onClick={onCancel} disabled={saving} className="mb-4 text-sm font-semibold underline underline-offset-4" data-testid="button-cancel-inline-import">Back to products</button> : <BackBar title="Add by link" />}
      <div className={cn('mx-auto max-w-[620px]', !embedded && 'px-5 pt-2 md:pt-6')}>
        <Eyebrow>New entry</Eyebrow>
        <h1 className="mt-1 text-[32px] font-light leading-[0.95] min-[380px]:text-[38px] md:text-[48px]">Add a product <em>by link</em></h1>
        <p className="serif mt-2 text-[16px] italic text-cocoa">Paste or drop a retailer link. We read what the page shares, you check it, and the original link stays with it.</p>

        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop} data-testid="dropzone-link"
          className={cn('mt-6 rounded-[22px] border-2 border-dashed p-4 transition-colors', drag ? 'border-rose bg-blush/60' : 'border-espresso/15 bg-card')}>
          <form onSubmit={(e) => { e.preventDefault(); void fetchPreview(); }} className="flex items-center gap-1.5 rounded-full border border-espresso/12 bg-ivory pl-3.5 pr-1.5 focus-within:border-rose min-[380px]:gap-2 min-[380px]:pl-4">
            <Link2 className="h-4 w-4 shrink-0 text-cocoa" />
            <input value={url} onChange={(e) => reset(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text/plain'); if (t) { e.preventDefault(); take(t); } }}
              inputMode="url" autoComplete="off" placeholder="https://www.sephora.com/product/..." className="h-12 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-cocoa/60" data-testid="input-product-url" />
            {url && <button type="button" onClick={() => reset('')} aria-label={t('Clear link')} data-testid="button-clear-url" className="flex h-10 w-9 shrink-0 items-center justify-center text-cocoa"><X className="h-4 w-4" /></button>}
            <Btn type="submit" size="sm" className="h-10 shrink-0" disabled={!url.trim() || phase === 'loading'} data-testid="button-fetch-preview">{phase === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Read'}</Btn>
          </form>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-cocoa">
            <span>{drag ? 'Let go to read this link' : 'Or drag a link from another tab right here'}</span>
            <button type="button" onClick={pasteClip} className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-espresso underline-offset-4 hover:underline" data-testid="button-paste-clipboard"><ClipboardPaste className="h-3.5 w-3.5" /> Paste from clipboard</button>
          </div>
        </div>

        <AnimatePresence>
          {existing && phase !== 'loading' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 flex items-center gap-3 rounded-[18px] bg-butter/70 p-3" data-testid="notice-existing-product">
              <Img src={existing.img} alt={existing.name} className="h-14 w-14 shrink-0 rounded-[12px]" />
              <div className="min-w-0 flex-1">
                <div className="eyebrow text-[9px]">Already in Swatch</div>
                <div className="line-clamp-2 break-anywhere text-[14px] font-semibold">{existing.name}</div>
                <div className="text-[12px] text-cocoa">Use this product instead of adding a duplicate.</div>
              </div>
              <Btn size="sm" disabled={saving} onClick={() => useExisting(existing)} data-testid="button-open-existing">Use existing <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Btn>
            </motion.div>
          )}
        </AnimatePresence>

        {matching && <p className="mt-3 text-xs text-cocoa" role="status">Checking for existing products across Swatch…</p>}
        {matchError && <p className="mt-3 text-xs text-cocoa" role="status">{matchError} <button onClick={() => setMatchAttempt(v => v + 1)} className="font-semibold underline">Retry check</button></p>}
        {!existing && candidates.length > 0 && <div className="mt-4 rounded-[18px] bg-butter/50 p-3" data-testid="notice-possible-duplicates">
          <Eyebrow>Could this be the same product?</Eyebrow>
          <p className="mt-1 text-xs text-cocoa">Check the exact size, shade, model, and formula. Similar names are suggestions, not automatic merges.</p>
          {candidates.map(p => <button key={p.id} onClick={() => useExisting(p)} disabled={saving} className="mt-2 flex w-full items-center gap-2 rounded-xl bg-card p-2 text-left" data-testid={`button-use-match-${p.id}`}>
            <Img src={p.img} alt={p.name} className="h-10 w-10 shrink-0 rounded-lg" /><span className="min-w-0 flex-1 text-xs"><b>{p.brand}</b><span className="block break-anywhere">{p.name}</span></span><span className="shrink-0 text-xs font-semibold">Use this</span>
          </button>)}
          <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmDistinct} onChange={e => { setConfirmDistinct(e.target.checked); setSaveError(''); }} data-testid="checkbox-distinct-product" /><span>This is a different product or variant. Create a separate entry.</span></label>
        </div>}
        {saveError && phase !== 'review' && <p role="alert" className="mt-3 text-sm text-destructive">{saveError}</p>}

        <AnimatePresence mode="wait">
          {phase === 'idle' && (
            <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-8">
              <Eyebrow className="mb-2">Links we can read</Eyebrow>
              <div className="flex flex-wrap gap-1.5">{SOURCES.map((s) => <span key={s} className="rounded-full border border-espresso/12 px-3 py-1 text-[12px]">{s}</span>)}</div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-cocoa">Amazon covers .com, .co.uk, .ca, .de, .fr, .com.au, .co.jp and amzn.to short links. Some pages hide their details, so you may need to fill a few things in.</p>
              <button onClick={startManual} className="mt-6 inline-flex items-center gap-2 text-[13px] font-semibold underline underline-offset-4" data-testid="button-manual-entry"><PencilLine className="h-4 w-4" /> No link? Add it by hand</button>
            </motion.div>
          )}
          {phase === 'loading' && (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-6 flex gap-4 rounded-[22px] bg-card p-4 paper" data-testid="state-loading">
              <div className="shimmer h-28 w-24 shrink-0 rounded-[14px]" />
              <div className="flex flex-1 flex-col gap-2 pt-1">
                <div className="shimmer h-2.5 w-20 rounded-full" /><div className="shimmer h-4 w-4/5 rounded-full" /><div className="shimmer h-3 w-3/5 rounded-full" />
                <div className="serif mt-auto text-[13px] italic text-cocoa">Reading {parsed?.hostname.replace(/^www\./, '')}...</div>
              </div>
            </motion.div>
          )}
          {phase === 'error' && (
            <motion.div key="error" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-6 rounded-[22px] border border-destructive/25 bg-blush/50 p-5" data-testid="state-error">
              <div className="flex gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                <div><div className="serif text-[19px] leading-tight">That link did not come through.</div><p className="mt-1 text-[13px] text-cocoa" data-testid="text-error">{err}</p></div></div>
              <div className="mt-4 flex flex-wrap gap-2">
                {parsed && <Btn size="sm" variant="line" onClick={() => fetchPreview()} data-testid="button-retry"><RotateCcw className="mr-1.5 inline h-3.5 w-3.5" />Try again</Btn>}
                <Btn size="sm" onClick={startManual} data-testid="button-error-manual">Fill it in myself</Btn>
              </div>
            </motion.div>
          )}
          {phase === 'review' && (
            <motion.div key="review" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-6">
              <StatusBanner result={result} manual={manual} hasUrl={!!parsed} />
              <div className="mt-4 flex gap-3 rounded-[22px] bg-card p-3.5 paper min-[380px]:gap-4 min-[380px]:p-4">
                <div className="w-20 shrink-0 min-[380px]:w-24 overflow-hidden rounded-[14px] bg-cream"><Img src={validUrl(draft.img) ? draft.img : PLACEHOLDER} alt={draft.name || 'Product'} ratio={1.2} /></div>
                <div className="min-w-0 flex-1">
                  <div className="eyebrow text-[9px] text-cocoa">{draft.brand || 'Brand unknown'}</div>
                  <div className="serif line-clamp-2 break-anywhere text-[19px] leading-tight" data-testid="text-preview-name">{draft.name || 'Untitled product'}</div>
                  <div className="mt-1 text-[12.5px] text-cocoa">{priceNum !== null && !errors.price ? `${priceNum} ${draft.currency.toUpperCase() || '(currency?)'}` : 'Price not listed'}</div>
                  {(result?.url || parsed) && <div className="mt-1 truncate text-[11px] text-cocoa/80">{result?.retailer ?? parsed?.hostname}</div>}
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-5">
                <Field label="Beauty category" error={touched ? errors.domain : ''}>
                  <div className="flex flex-wrap gap-2">{(['makeup', 'skincare', 'haircare', 'fragrance'] as const).map((d) => <Chip key={d} active={draft.domain === d} onClick={() => setDraft((x) => ({ ...x, domain: d, category: catsFor(d).includes(x.category) ? x.category : '' }))} className="capitalize" testId={`chip-domain-${d}`}>{d}</Chip>)}</div>
                </Field>
                <AnimatePresence>{draft.domain && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <Field label="Category" error={touched ? errors.category : ''}>
                      <div className="flex flex-wrap gap-2">{catsFor(draft.domain).map((c) => <Chip key={c} active={draft.category === c} onClick={() => set('category', c)} testId={`chip-category-${c}`}>{c}</Chip>)}</div>
                    </Field>
                  </motion.div>
                )}</AnimatePresence>
                {draft.domain === 'skincare' && <Field label="Skin types from the listing" hint="Only choose types named by the brand; this is not a guarantee.">
                  <div className="flex flex-wrap gap-2">{SKIN_TYPE_OPTIONS.map((value) => <Chip key={value} active={draft.skinTypes.includes(value)} onClick={() => toggleProfileType('skinTypes', value, 'All skin types')} testId={`chip-product-skin-type-${value}`}>{value}</Chip>)}</div>
                </Field>}
                {draft.domain === 'haircare' && <Field label="Hair types from the listing" hint="Only choose types named by the brand; this is not a guarantee.">
                  <div className="flex flex-wrap gap-2">{HAIR_TYPE_OPTIONS.map((value) => <Chip key={value} active={draft.hairTypes.includes(value)} onClick={() => toggleProfileType('hairTypes', value, 'All hair types')} testId={`chip-product-hair-type-${value}`}>{value}</Chip>)}</div>
                </Field>}
                {draft.domain === 'fragrance' && <Field label="Fragrance notes" hint="Use the notes listed by the brand or retailer; separate them with commas.">
                  <textarea value={draft.fragranceNotes} onChange={(e) => set('fragranceNotes', e.target.value.slice(0, 500))} rows={2} maxLength={500} placeholder="Vanilla, bergamot, musk" className="w-full rounded-[14px] border border-espresso/12 bg-card p-3 text-[14px] outline-none focus:border-rose" data-testid="input-fragrance-notes" />
                </Field>}
                <Field label="Name" error={touched ? errors.name : ''}><TextIn value={draft.name} onChange={(v) => set('name', v)} placeholder="Glow Recipe Watermelon Dew Drops" testId="input-name" /></Field>
                <Field label="Brand"><TextIn value={draft.brand} onChange={(v) => set('brand', v)} placeholder="Optional" testId="input-brand" /></Field>
                <div className="grid grid-cols-[minmax(0,1fr)_92px] gap-3 min-[380px]:grid-cols-[minmax(0,1fr)_110px]">
                  <Field label="Price" hint="Leave blank if unknown" error={touched ? errors.price : ''}><TextIn value={draft.price} onChange={(v) => set('price', v)} placeholder="Not listed" inputMode="decimal" testId="input-price" /></Field>
                  <Field label="Currency" error={touched ? errors.currency : ''}><TextIn value={draft.currency} onChange={(v) => set('currency', v.toUpperCase().slice(0, 3))} placeholder="USD" testId="input-currency" /></Field>
                </div>
                <Field label="Image link" hint="Blank uses a neutral placeholder" error={touched ? errors.img : ''}><TextIn value={draft.img} onChange={(v) => set('img', v)} placeholder="https://..." inputMode="url" testId="input-image" /></Field>
                <Field label="Product description" hint="Shared product details only; leave out private notes">
                  <textarea value={draft.desc} onChange={(e) => set('desc', e.target.value)} rows={3} placeholder="What the retailer says about this product" className="w-full rounded-[14px] border border-espresso/12 bg-card p-3 text-[14px] outline-none focus:border-rose" data-testid="input-description" />
                </Field>
                {!embedded && <Field label="Put it on my shelf as">
                  <div className="flex flex-wrap gap-2">{STATUSES.map((s) => <Chip key={s} active={draft.status === s} onClick={() => set('status', s)} testId={`chip-status-${s}`}>{STATUS_LABEL[s]}</Chip>)}</div>
                </Field>}
                {!embedded && <Field label="Who can see it on your shelf" hint="Product details are shared; this only controls your shelf entry">
                  <PrivacySelector value={visibility} onChange={setVisibility} compact testId="product-shelf-privacy" />
                </Field>}
              </div>

              <p className="mt-6 rounded-[14px] bg-cream p-3 text-[12px] leading-relaxed text-cocoa">Product details and purchase links will be shared in Swatch’s catalog so everyone can reuse one entry. Your shelf entry syncs to your account with the privacy you pick above. Prices are snapshots, not live. No rating is added until you rate it.</p>
              {touched && !valid && <p className="mt-3 text-[12.5px] font-semibold text-destructive" data-testid="text-form-invalid">{errors.url || 'A few fields need you before saving.'}</p>}
              {saveError && <p role="alert" className="mt-3 text-sm text-destructive">{saveError}</p>}
              <div className={cn('sticky mt-4 flex gap-2 bg-ivory/95 py-3 backdrop-blur md:bottom-0', embedded ? 'bottom-0' : 'phone-save-bar bottom-[calc(80px+env(safe-area-inset-bottom))]')}>
                <Btn variant="line" className="shrink-0 px-4" onClick={() => reset(manual ? url : '')} data-testid="button-start-over">Start over</Btn>
                <Btn className="min-w-0 flex-1 px-4 text-center leading-tight" disabled={saving || matching} onClick={() => void save()} data-testid="button-save-product"><Check className="mr-1.5 inline h-4 w-4" />{saving ? 'Checking & saving…' : existing ? 'Use existing product' : embedded ? 'Use product' : `Save to ${STATUS_LABEL[draft.status]}`}</Btn>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
    </Localized>
  );
}

function StatusBanner({ result, manual, hasUrl }: { result: ProductLinkPreview | null; manual: boolean; hasUrl: boolean }) {
  const { t } = useLanguage();
  if (manual || !result) return (
    <Localized>
    <div className="flex gap-3 rounded-[18px] bg-sage/30 p-3.5" data-testid="status-manual">
      <PencilLine className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="text-[13px]"><b>Manual entry.</b> {hasUrl ? 'Your link will be kept as the purchase link.' : 'No purchase link will be attached.'}</div>
    </div>
    </Localized>
  );
  const tone = result.status === 'complete' ? 'bg-sage/30' : result.status === 'partial' ? 'bg-butter/70' : 'bg-blush';
  const Icon = result.status === 'blocked' ? ShieldAlert : result.status === 'partial' ? AlertCircle : Check;
  const head = result.status === 'complete' ? t('Read from {retailer}. Check it over.').replace('{retailer}', result.retailer) : result.status === 'partial' ? t('{retailer} shared some details. Fill in the gaps.').replace('{retailer}', result.retailer) : t('{retailer} blocked automatic reading. Add the details yourself; the link is kept.').replace('{retailer}', result.retailer);
  return (
    <Localized>
    <div className={cn('flex gap-3 rounded-[18px] p-3.5', tone)} data-testid={`status-preview-${result.status}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="text-[13px]"><b>{head}</b>{result.warnings.length > 0 && <ul className="mt-1 list-disc pl-4 text-cocoa">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}</div>
    </div>
    </Localized>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <label className="block">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2"><Eyebrow>{label}</Eyebrow>{hint && <span className="text-[11px] text-cocoa/80">{t(hint)}</span>}</div>
      {children}
      <AnimatePresence>{error && <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-1 text-[12px] font-semibold text-destructive">{error}</motion.div>}</AnimatePresence>
    </label>
  );
}

function TextIn({ value, onChange, placeholder, testId, inputMode }: { value: string; onChange: (v: string) => void; placeholder?: string; testId: string; inputMode?: 'url' | 'decimal' }) {
  const { t } = useLanguage();
  return <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ? t(placeholder) : undefined} inputMode={inputMode} data-testid={testId} className="h-11 w-full rounded-[14px] border border-espresso/12 bg-card px-3 text-[14px] outline-none focus:border-rose" />;
}
