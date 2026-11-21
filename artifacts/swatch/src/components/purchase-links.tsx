import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useUser } from '@clerk/react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Check, Lock, Plus, X } from 'lucide-react';
import { getListApprovedPurchaseLinksQueryKey, useListApprovedPurchaseLinks, useSuggestPurchaseLink } from '@workspace/api-client-react';
import { productLinkKey } from '@workspace/product-identity';
import { Btn, Eyebrow } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

export const errStatus = (e: unknown): number | undefined => {
  const s = (e as { status?: unknown } | null)?.status;
  return typeof s === 'number' ? s : undefined;
};
export const linkKey = (u: string) => { try { return productLinkKey(u); } catch { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/$/, '')}`.toLowerCase(); } catch { return u.trim().toLowerCase(); } } };
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const isHttps = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password; } catch { return false; } };
const fmtDate = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };

const field = 'w-full min-h-11 rounded-[12px] border border-espresso/15 bg-card px-3 py-2.5 text-[14px] outline-none transition focus:border-rosedeep';

export function PurchaseLinks({ productId, sharedProduct, existingRetailers }: { productId: string; sharedProduct: boolean; existingRetailers: { url: string }[] }) {
  const approved = useListApprovedPurchaseLinks(productId, { query: { queryKey: getListApprovedPurchaseLinksQueryKey(productId), enabled: sharedProduct } });
  const existing = useMemo(() => new Set(existingRetailers.map((r) => linkKey(r.url))), [existingRetailers]);
  const links = useMemo(() => {
    const seen = new Set(existing);
    return (approved.data ?? []).filter((l) => { const k = linkKey(l.url); if (seen.has(k)) return false; seen.add(k); return true; });
  }, [approved.data, existing]);

  return (
    <Localized>
    <section className="mt-6" data-testid="section-community-links">
      <div className="flex items-baseline justify-between gap-3">
        <Eyebrow>Also found at</Eyebrow>
        <span className="text-[10.5px] text-cocoa">Community suggested, developer reviewed</span>
      </div>
      {!sharedProduct ? (
        <div className="mt-2 flex items-start gap-2.5 rounded-[16px] bg-cream p-3.5 text-[12.5px] leading-relaxed text-cocoa" data-testid="status-private-product">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rosedeep" strokeWidth={1.6} />
          <span>This product lives only in your browser, so it cannot accept community purchase links. Shared catalog products can.</span>
        </div>
      ) : (
        <>
          {approved.isPending ? <div className="mt-2 flex flex-col gap-2"><div className="shimmer h-14 rounded-[16px]" /></div>
          : approved.isError ? (
            <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-[12px] bg-butter/70 px-3 py-2 text-[12px]" data-testid="status-links-error">
              <span>Community links could not load right now.</span>
              <button onClick={() => void approved.refetch()} className="min-h-11 shrink-0 font-semibold underline underline-offset-4" data-testid="button-retry-links">Retry</button>
            </div>
          ) : links.length ? (
            <div className="mt-2 flex flex-col gap-2">
              {links.map((l, i) => (
                <motion.a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                  data-testid={`link-community-${l.id}`}
                  className="group flex min-h-14 items-center gap-3 rounded-[16px] border border-dashed border-espresso/20 bg-card p-3.5 transition hover:border-espresso/40 active:scale-[0.99]">
                  <span className="min-w-0 flex-1">
                    <span className="serif block break-anywhere text-[17px] leading-tight">{l.name}</span>
                    <span className="mt-0.5 block break-anywhere text-[11.5px] text-cocoa">{hostOf(l.url)} &middot; Reviewed {fmtDate(l.reviewedAt)}{l.regionNote ? ` \u00b7 ${l.regionNote}` : ''}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </motion.a>
              ))}
              <p className="text-[11px] leading-relaxed text-cocoa">Reviewed means a developer checked the destination once. It is not a live price, stock, or shipping guarantee.</p>
            </div>
          ) : <p className="mt-2 text-[12.5px] text-cocoa" data-testid="text-no-community-links">No community destinations yet.</p>}
          <SuggestForm productId={productId} />
        </>
      )}
    </section>
    </Localized>
  );
}

function SuggestForm({ productId }: { productId: string }) {
  const { isSignedIn } = useUser();
  const { t } = useLanguage();
  const suggest = useSuggestPurchaseLink();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [region, setRegion] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  if (!isSignedIn) return (
    <Localized>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-blush/50 p-3.5">
      <span className="text-[12.5px]">Know another place to buy this?</span>
      <Link href="/sign-in" className="inline-flex min-h-11 items-center rounded-full bg-espresso px-5 text-[13px] font-semibold text-ivory" data-testid="link-suggest-signin">Sign in to suggest</Link>
    </div>
    </Localized>
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (suggest.isPending) return;
    const errs: string[] = [];
    if (!name.trim()) errs.push('Add the retailer or brand name.');
    if (!isHttps(url.trim())) errs.push('Link must be a full https:// address.');
    setErrors(errs);
    if (errs.length) return;
    suggest.mutate({ id: productId, data: { name: name.trim(), url: url.trim(), ...(region.trim() ? { regionNote: region.trim() } : {}) } }, {
      onSuccess: () => { setDone(true); setName(''); setUrl(''); setRegion(''); },
    });
  };

  const st = errStatus(suggest.error);
  const errMsg = st === 409 ? 'This destination is already known, waiting for review, or linked to another product. Check the exact product and variant.'
    : st === 429 ? 'Too many suggestions in a short time. Wait a little and try again.'
    : st === 400 || st === 422 ? 'The server rejected this link. Check the name and https:// address.'
    : st === 401 || st === 403 ? 'Your session expired. Sign in again to suggest a link.'
    : 'Suggestions are unavailable right now. Your entry is kept; try again shortly.';

  return (
    <Localized>
    <div className="mt-3">
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div key="done" role="status" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex items-start gap-3 rounded-[16px] bg-sage/35 p-3.5" data-testid="status-suggest-success">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-espresso text-ivory"><Check className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1 text-[12.5px] leading-relaxed"><span className="serif block text-[16px]">Sent for review.</span>It stays private until a developer approves it, so it will not appear here yet.</span>
            <button onClick={() => { setDone(false); suggest.reset(); }} className="min-h-11 shrink-0 text-[12px] font-semibold underline underline-offset-4" data-testid="button-suggest-another">Suggest another</button>
          </motion.div>
        ) : !open ? (
          <motion.button key="cta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-dashed border-espresso/25 px-4 text-[13.5px] font-semibold transition hover:border-espresso/50" data-testid="button-open-suggest">
            <Plus className="h-4 w-4" />Suggest where else to buy
          </motion.button>
        ) : (
          <motion.form key="form" onSubmit={submit} noValidate initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-[18px] bg-cream p-4" data-testid="form-suggest-link">
            <div className="flex items-center justify-between"><Eyebrow>Suggest a destination</Eyebrow>
              <button type="button" aria-label={t('Close')} onClick={() => { setOpen(false); setErrors([]); suggest.reset(); }} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-espresso/5" data-testid="button-close-suggest"><X className="h-4 w-4" /></button>
            </div>
            <fieldset disabled={suggest.isPending} className="mt-1 flex flex-col gap-3">
              <label className="block"><span className="mb-1 block text-[12.5px] font-semibold">Retailer or brand</span>
                <input className={field} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Cult Beauty')} data-testid="input-suggest-name" /></label>
              <label className="block"><span className="mb-1 block text-[12.5px] font-semibold">Product page link</span>
                <input className={field} value={url} maxLength={2048} inputMode="url" type="url" autoComplete="off" onChange={(e) => setUrl(e.target.value)} placeholder="https://" data-testid="input-suggest-url" /></label>
              <label className="block"><span className="mb-1 block text-[12.5px] font-semibold">Region note <span className="font-normal text-cocoa">(optional)</span></span>
                <input className={field} value={region} maxLength={500} onChange={(e) => setRegion(e.target.value)} placeholder={t('e.g. Ships within the UK')} data-testid="input-suggest-region" /></label>
              <p className="text-[11px] leading-relaxed text-cocoa">Link the exact product, shade range, and formula. No prices needed. Only include retailer details, not personal information: these fields become public if approved. Your account identity is not shown.</p>
            </fieldset>
            {errors.length > 0 && <ul role="alert" className="mt-3 list-disc rounded-[12px] bg-blush p-3 pl-7 text-[12.5px]" data-testid="status-suggest-validation">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
            {suggest.isError && <p role="alert" className="mt-3 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid="status-suggest-error">{errMsg}</p>}
            <Btn type="submit" disabled={suggest.isPending} className="mt-4 w-full" data-testid="button-submit-suggest">{suggest.isPending ? 'Sending…' : 'Send for review'}</Btn>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
    </Localized>
  );
}
