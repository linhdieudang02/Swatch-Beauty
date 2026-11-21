import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { Lock, Plus, Trash2 } from 'lucide-react';
import {
  getGetProductReviewAccessQueryKey, getListProductCatalogQueryKey, getListProductMetadataOverridesQueryKey, getListProductReportsQueryKey,
  useGetProductReviewAccess, useListProductReports, useResolveProductReport,
  type CatalogRetailer, type ListProductReportsStatus, type ProductMetadataPatch, type ProductReport, type ProductReportResolutionAction,
} from '@workspace/api-client-react';
import { useStore } from '@/lib/store';
import { productLinkKey } from '@workspace/product-identity';
import { cn } from '@/lib/utils';
import { BackBar, Btn, Chip, Empty, Eyebrow, Img, Tag } from '@/components/kit';
import { REASONS } from '@/components/report-product';
import { Localized, useLanguage } from '@/lib/i18n';

const STATUSES: { v: ListProductReportsStatus; label: string }[] = [
  { v: 'open', label: 'Open' }, { v: 'corrected', label: 'Corrected' }, { v: 'dismissed', label: 'Dismissed' },
];

export default function ProductReportsPage() {
  useEffect(() => { document.title = 'Product reports · Swatch'; }, []);
  const [status, setStatus] = useState<ListProductReportsStatus>('open');
  const access = useGetProductReviewAccess({ query: { queryKey: getGetProductReviewAccessQueryKey() } });
  const canReview = !!access.data?.canReview;
  const params = { status };
  const reports = useListProductReports(params, { query: { enabled: canReview, refetchInterval: 30000, queryKey: getListProductReportsQueryKey(params) } });

  if (access.isPending) return <Localized><div><BackBar title="Product reports" /><Skeleton /></div></Localized>;
  if (access.isError) return <Localized><div><BackBar title="Product reports" /><Empty title="Could not check access." line="The review service did not respond." action={<button onClick={() => void access.refetch()} className="text-sm font-semibold underline underline-offset-4" data-testid="button-retry-access">Retry</button>} /></div></Localized>;
  if (!canReview) return (
    <Localized>
    <div><BackBar title="Product reports" />
      <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="status-access-denied">
        <Lock className="h-8 w-8 text-rosedeep" strokeWidth={1.4} />
        <h1 className="mt-4 text-[26px]">Reviewers only</h1>
        <p className="mt-2 max-w-xs text-[13.5px] text-cocoa">Your account does not have access to the product report queue.</p>
        <Link href="/discover" className="mt-5 text-[13px] font-semibold underline underline-offset-4">Back to Discover</Link>
      </div>
    </div>
    </Localized>
  );

  return (
    <Localized>
    <div>
      <BackBar title="Product reports" />
      <div className="px-5 pt-6">
        <Eyebrow>Reviewer queue</Eyebrow>
        <h1 className="mt-1 text-[32px] leading-tight">Product reports</h1>
        <p className="mt-1 text-[12.5px] text-cocoa">Reporter identities are never shown. Corrections change shared metadata only, never anyone's shelf or reviews. Also see <Link href="/purchase-link-reviews" className="font-semibold underline underline-offset-4" data-testid="link-to-purchase-link-reviews">Purchase link reviews</Link>.</p>
        <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto">
          {STATUSES.map((s) => <Chip key={s.v} active={status === s.v} onClick={() => setStatus(s.v)} testId={`chip-status-${s.v}`}>{s.label}</Chip>)}
        </div>
        <div className="mt-5 flex flex-col gap-4 pb-6">
          {reports.isPending ? <Skeleton /> : reports.isError ? (
            <Empty title="Could not load reports." line={(reports.error as Error)?.message} action={<button onClick={() => void reports.refetch()} className="text-sm font-semibold underline underline-offset-4" data-testid="button-retry-reports">Retry</button>} />
          ) : !reports.data.length ? (
            <Empty title={status === 'open' ? 'Queue is clear.' : `No ${status} reports.`} line={status === 'open' ? 'Nothing waiting for review right now.' : undefined} />
          ) : reports.data.map((r) => <ReportCard key={r.id} report={r} />)}
        </div>
      </div>
    </div>
    </Localized>
  );
}

function Skeleton() {
  return <div className="flex flex-col gap-4 px-5 py-4">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-40 rounded-[18px]" />)}</div>;
}

type RetailerRow = { name: string; url: string; checkedAt: string; priceLabel: string; regionNote: string; kind: 'product' | 'search' };
const toRows = (rs?: CatalogRetailer[]): RetailerRow[] => (rs ?? []).map((r) => ({ name: r.name, url: r.url, checkedAt: r.checkedAt, priceLabel: r.priceLabel, regionNote: r.regionNote ?? '', kind: r.kind ?? 'product' }));
const fromRows = (rows: RetailerRow[]): CatalogRetailer[] => rows.map((r) => ({ name: r.name.trim(), url: r.url.trim(), checkedAt: r.checkedAt.trim(), priceLabel: r.priceLabel.trim(), kind: r.kind, ...(r.regionNote.trim() ? { regionNote: r.regionNote.trim() } : {}) }));
const linkKey = (u: string) => { try { return productLinkKey(u); } catch { return u; } };
const isUrl = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && (x.port === '' || x.port === '443'); } catch { return false; } };
const isImg = (u: string) => isUrl(u) || u === '/img/product-placeholder.svg';

type Base = { name: string; brand: string; img: string; sourceUrl: string; retailers: RetailerRow[] };
function makeBase(r: ProductReport, p?: { name: string; brand: string; img: string; sourceUrl?: string; retailers?: CatalogRetailer[] }): Base {
  return {
    name: r.metadata.name ?? p?.name ?? '',
    brand: r.metadata.brand ?? p?.brand ?? '',
    img: r.metadata.img ?? p?.img ?? '',
    sourceUrl: r.metadata.sourceUrl ?? p?.sourceUrl ?? '',
    retailers: toRows(r.metadata.retailers ?? p?.retailers),
  };
}

const field = 'w-full rounded-[12px] border border-espresso/15 bg-card px-3 py-2.5 text-[14px] outline-none focus:border-rosedeep';

function ReportCard({ report: live }: { report: ProductReport }) {
  const { productMap } = useStore();
  const qc = useQueryClient();
  const resolve = useResolveProductReport();
  const [mode, setMode] = useState<ProductReportResolutionAction | null>(null);
  // While a resolve form is open, freeze the report (including version) and base so polling cannot change them.
  const [snap, setSnap] = useState<{ report: ProductReport; base: Base } | null>(null);
  const liveP = productMap[live.productId];
  const liveBase = useMemo(() => makeBase(live, liveP), [live, liveP]);
  const report = mode && snap ? snap.report : live;
  const base = mode && snap ? snap.base : liveBase;
  const p = liveP;
  const isOpen = report.status === 'open';

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [img, setImg] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [rows, setRows] = useState<RetailerRow[]>([]);
  const openMode = (m: ProductReportResolutionAction) => {
    setSnap({ report: live, base: liveBase });
    setName(liveBase.name); setBrand(liveBase.brand); setImg(liveBase.img); setSourceUrl(liveBase.sourceUrl); setRows(liveBase.retailers);
    setRemoveLinks([]); setNote(''); setErrors([]); resolve.reset();
    setMode(m);
  };
  const [removeLinks, setRemoveLinks] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const reasonLabel = REASONS.find((r) => r.value === report.reason)?.label ?? report.reason;
  const toggleLink = (l: string, on: boolean) => {
    setRemoveLinks((xs) => on ? [...xs, l] : xs.filter((x) => x !== l));
    const k = linkKey(l);
    if (on) {
      setRows((rs) => rs.filter((r) => linkKey(r.url) !== k));
      setSourceUrl((u) => (u && linkKey(u) === k ? '' : u));
    } else {
      const restore = base.retailers.filter((r) => linkKey(r.url) === k);
      setRows((rs) => [...rs, ...restore.filter((r) => !rs.some((x) => linkKey(x.url) === k))]);
      setSourceUrl((u) => (!u && base.sourceUrl && linkKey(base.sourceUrl) === k ? base.sourceUrl : u));
    }
  };
  const setRow = (i: number, patch: Partial<RetailerRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!mode || resolve.isPending) return;
    const errs: string[] = [];
    if (!note.trim()) errs.push('A resolution note is required.');
    let metadata: ProductMetadataPatch | undefined;
    if (mode === 'correct') {
      const m: ProductMetadataPatch = {};
      if (name.trim() !== base.name) { if (!name.trim()) errs.push('Name cannot be empty.'); m.name = name.trim(); }
      if (brand.trim() !== base.brand) { if (!brand.trim()) errs.push('Brand cannot be empty.'); m.brand = brand.trim(); }
      if (img.trim() !== base.img) { if (!img.trim() || !isImg(img.trim())) errs.push('Image must be a valid URL.'); m.img = img.trim(); }
      const removed = new Set(removeLinks.map(linkKey));
      const baseSource = base.sourceUrl && removed.has(linkKey(base.sourceUrl)) ? '' : base.sourceUrl;
      const baseRows = base.retailers.filter((r) => !removed.has(linkKey(r.url)));
      if (sourceUrl.trim() !== baseSource) { if (sourceUrl.trim() && !isUrl(sourceUrl.trim())) errs.push('Source link must be a valid URL, or empty to remove it.'); m.sourceUrl = sourceUrl.trim(); }
      const next = fromRows(rows);
      if (JSON.stringify(next) !== JSON.stringify(fromRows(baseRows))) {
        if (next.length > 10) errs.push('At most 10 retailers.');
        next.forEach((r, i) => {
          if (!r.name) errs.push(`Retailer ${i + 1}: name is required.`);
          if (!isUrl(r.url)) errs.push(`Retailer ${i + 1}: URL must start with https://.`);
          if (!r.checkedAt) errs.push(`Retailer ${i + 1}: checked date is required.`);
          if (!r.priceLabel) errs.push(`Retailer ${i + 1}: price label is required.`);
        });
        m.retailers = next;
      }
      if (Object.keys(m).length) metadata = m;
      if (!metadata && !removeLinks.length) errs.push('Change at least one field or select links to remove, or dismiss instead.');
    }
    setErrors(errs);
    if (errs.length) return;
    resolve.mutate({
      id: report.id,
      data: {
        action: mode, note: note.trim(), version: report.version,
        ...(mode === 'correct' && metadata ? { metadata } : {}),
        ...(mode === 'correct' && removeLinks.length ? { removeMatchingLinks: removeLinks } : {}),
      },
    }, {
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: getListProductReportsQueryKey() });
        if (mode === 'correct') {
          void qc.invalidateQueries({ queryKey: getListProductCatalogQueryKey() });
          void qc.invalidateQueries({ queryKey: getListProductMetadataOverridesQueryKey() });
        }
      },
    });
  };

  return (
    <Localized>
    <article className="rounded-[18px] bg-card p-4 paper" data-testid={`card-report-${report.id}`}>
      <div className="flex gap-3">
        {p ? <Img src={(mode && img) || base.img || p.img} alt={p.name} className="h-16 w-16 shrink-0 rounded-[12px]" /> : <div className="h-16 w-16 shrink-0 rounded-[12px] bg-cream" />}
        <div className="min-w-0 flex-1">
          <Eyebrow className="text-[9px]">{base.brand || 'Unknown brand'}</Eyebrow>
          <Link href={`/product/${report.productId}`} className="serif block truncate text-[17px] leading-tight underline-offset-4 hover:underline" data-testid={`link-report-product-${report.id}`}>{base.name || report.productId}</Link>
          <div className="mt-1.5 flex flex-wrap gap-1"><Tag tone="blush">{reasonLabel}</Tag><Tag tone={report.status === 'open' ? 'butter' : 'sage'}>{report.status}</Tag></div>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap rounded-[12px] bg-cream p-3 text-[13.5px] leading-relaxed" data-testid={`text-report-details-${report.id}`}>{report.details}</p>
      <div className="mt-1.5 text-[11px] text-cocoa">Reported {new Date(report.createdAt).toLocaleString()}{report.resolvedAt && ` · resolved ${new Date(report.resolvedAt).toLocaleString()}`}</div>
      {!isOpen && report.resolutionNote && <p className="mt-2 text-[12.5px]"><span className="font-semibold">Note:</span> {report.resolutionNote}</p>}

      {isOpen && !mode && (
        <div className="mt-4 flex gap-2">
          <Btn size="md" onClick={() => openMode('correct')} className="flex-1" data-testid={`button-correct-${report.id}`}>Correct</Btn>
          <Btn size="md" variant="line" onClick={() => openMode('dismiss')} className="flex-1" data-testid={`button-dismiss-${report.id}`}>Dismiss</Btn>
        </div>
      )}

      {isOpen && resolve.isSuccess && <p role="status" className="mt-3 text-[12.5px] font-semibold text-[#32654c]">Resolved. Refreshing queue…</p>}

      {isOpen && mode && !resolve.isSuccess && (
        <form onSubmit={submit} noValidate className="mt-4 border-t border-espresso/8 pt-4" data-testid={`form-resolve-${report.id}`}>
          <fieldset disabled={resolve.isPending} className="flex flex-col gap-3">
            <Eyebrow>{mode === 'correct' ? 'Correct shared metadata' : 'Dismiss report'}</Eyebrow>
            {mode === 'correct' && <>
              <p className="text-[11.5px] text-cocoa">Prefilled with current details. Only fields you change are sent.</p>
              <L label="Name"><input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={300} data-testid="input-fix-name" /></L>
              <L label="Brand"><input className={field} value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={300} data-testid="input-fix-brand" /></L>
              <L label="Image URL"><input className={field} value={img} onChange={(e) => setImg(e.target.value)} maxLength={2048} inputMode="url" data-testid="input-fix-img" /></L>
              <L label="Source link (empty removes it)"><input className={field} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} maxLength={2048} inputMode="url" data-testid="input-fix-source" /></L>
              <div>
                <div className="mb-1.5 flex items-center justify-between"><span className="text-[12.5px] font-semibold">Retailers ({rows.length}/10)</span>
                  <Btn type="button" size="sm" variant="line" disabled={rows.length >= 10} onClick={() => setRows((rs) => [...rs, { name: '', url: '', checkedAt: new Date().toISOString().slice(0, 10), priceLabel: '', regionNote: '', kind: 'product' }])} data-testid="button-add-retailer"><Plus className="h-3.5 w-3.5" />Add</Btn>
                </div>
                {!rows.length && <p className="text-[12px] text-cocoa">No retailers.</p>}
                <div className="flex flex-col gap-2">
                  {rows.map((r, i) => (
                    <div key={i} className="rounded-[14px] border border-espresso/10 bg-ivory p-3" data-testid={`row-retailer-${i}`}>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input className={field} placeholder="Retailer name" value={r.name} maxLength={100} onChange={(e) => setRow(i, { name: e.target.value })} data-testid={`input-retailer-name-${i}`} />
                        <input className={field} placeholder="https://" value={r.url} maxLength={2048} inputMode="url" onChange={(e) => setRow(i, { url: e.target.value })} data-testid={`input-retailer-url-${i}`} />
                        <input className={field} placeholder="Price label" value={r.priceLabel} maxLength={200} onChange={(e) => setRow(i, { priceLabel: e.target.value })} data-testid={`input-retailer-price-${i}`} />
                        <input className={field} placeholder="Checked (e.g. 2025-03-02)" value={r.checkedAt} maxLength={30} onChange={(e) => setRow(i, { checkedAt: e.target.value })} data-testid={`input-retailer-checked-${i}`} />
                        <input className={field} placeholder="Region note (optional)" value={r.regionNote} maxLength={500} onChange={(e) => setRow(i, { regionNote: e.target.value })} data-testid={`input-retailer-region-${i}`} />
                        <select className={field} value={r.kind} onChange={(e) => setRow(i, { kind: e.target.value as RetailerRow['kind'] })} data-testid={`select-retailer-kind-${i}`}>
                          <option value="product">Product page</option><option value="search">Search page</option>
                        </select>
                      </div>
                      <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-destructive" data-testid={`button-remove-retailer-${i}`}><Trash2 className="h-3.5 w-3.5" />Remove</button>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-[12.5px] font-semibold">Remove matching links</span>
                <p className="text-[11px] text-cocoa">Select links that were wrongly matched to this product.</p>
                {!report.matchingLinks.length ? <p className="mt-1 text-[12px] text-cocoa">No matching links recorded.</p> : (
                  <div className="mt-1.5 flex flex-col gap-1.5">
                    {report.matchingLinks.map((l) => (
                      <label key={l} className={cn('flex items-start gap-2 rounded-[10px] border p-2.5 text-[12px]', removeLinks.includes(l) ? 'border-destructive/50 bg-blush/50' : 'border-espresso/10')}>
                        <input type="checkbox" className="mt-0.5 accent-[#a8697a]" checked={removeLinks.includes(l)} onChange={(e) => toggleLink(l, e.target.checked)} data-testid="checkbox-remove-link" />
                        <span className="break-all">{l}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>}
            <L label="Resolution note (required)"><textarea className={field} rows={3} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} data-testid="input-resolution-note" /></L>
          </fieldset>
          {errors.length > 0 && <ul role="alert" className="mt-3 list-disc rounded-[12px] bg-blush p-3 pl-7 text-[12.5px]" data-testid="status-resolve-validation">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
          {resolve.isError && <p role="alert" className="mt-3 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid="status-resolve-error">Could not save. {(resolve.error as Error)?.message} If someone else changed this product, refresh the queue. Your edits are kept.</p>}
          <div className="mt-4 flex gap-2">
            <Btn type="submit" variant={mode === 'dismiss' ? 'line' : 'solid'} disabled={resolve.isPending} className="flex-1" data-testid="button-submit-resolution">
              {resolve.isPending ? 'Saving…' : mode === 'correct' ? 'Apply correction' : 'Dismiss report'}
            </Btn>
            <Btn type="button" variant="ghost" disabled={resolve.isPending} onClick={() => { setMode(null); setSnap(null); setErrors([]); resolve.reset(); }} data-testid="button-cancel-resolution">Cancel</Btn>
          </div>
        </form>
      )}
    </article>
    </Localized>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  const { t } = useLanguage();
  return <label className="block"><span className="mb-1 block text-[12.5px] font-semibold">{t(label)}</span>{children}</label>;
}
