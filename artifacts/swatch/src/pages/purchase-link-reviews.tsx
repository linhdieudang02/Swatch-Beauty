import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Lock } from 'lucide-react';
import {
  getGetProductReviewAccessQueryKey, getListApprovedPurchaseLinksQueryKey, getListPurchaseLinkReviewsQueryKey,
  useGetProductReviewAccess, useListPurchaseLinkReviews, useResolvePurchaseLinkReview,
  type ListPurchaseLinkReviewsStatus, type PurchaseLinkResolutionAction, type PurchaseLinkReview,
} from '@workspace/api-client-react';
import { cn } from '@/lib/utils';
import { BackBar, Btn, Chip, Empty, Eyebrow, Tag } from '@/components/kit';
import { errStatus, hostOf } from '@/components/purchase-links';
import { Localized } from '@/lib/i18n';

const STATUSES: { v: ListPurchaseLinkReviewsStatus; label: string }[] = [
  { v: 'pending', label: 'Pending' }, { v: 'approved', label: 'Approved' }, { v: 'rejected', label: 'Rejected' },
];
const field = 'w-full rounded-[12px] border border-espresso/15 bg-card px-3 py-2.5 text-[14px] outline-none focus:border-rosedeep';

export default function PurchaseLinkReviewsPage() {
  useEffect(() => { document.title = 'Purchase link reviews · Swatch'; }, []);
  const [status, setStatus] = useState<ListPurchaseLinkReviewsStatus>('pending');
  const access = useGetProductReviewAccess({ query: { queryKey: getGetProductReviewAccessQueryKey() } });
  const canReview = !!access.data?.canReview;
  const params = { status };
  const list = useListPurchaseLinkReviews(params, { query: { enabled: canReview, queryKey: getListPurchaseLinkReviewsQueryKey(params) } });

  if (access.isPending) return <Localized><div><BackBar title="Purchase links" /><Skeleton /></div></Localized>;
  if (access.isError) return <Localized><div><BackBar title="Purchase links" /><Empty title="Could not check access." line="The review service did not respond." action={<button onClick={() => void access.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-access">Retry</button>} /></div></Localized>;
  if (!canReview) return (
    <Localized>
    <div><BackBar title="Purchase links" />
      <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="status-access-denied">
        <Lock className="h-8 w-8 text-rosedeep" strokeWidth={1.4} />
        <h1 className="mt-4 text-[26px]">Reviewers only</h1>
        <p className="mt-2 max-w-xs text-[13.5px] text-cocoa">Your account does not have access to the purchase link queue.</p>
        <Link href="/discover" className="mt-5 text-[13px] font-semibold underline underline-offset-4">Back to Discover</Link>
      </div>
    </div>
    </Localized>
  );

  return (
    <Localized>
    <div>
      <BackBar title="Purchase links" />
      <div className="px-5 pt-6">
        <Eyebrow>Reviewer queue</Eyebrow>
        <h1 className="mt-1 text-[32px] leading-tight">Purchase link reviews</h1>
        <p className="mt-1 text-[12.5px] text-cocoa">Suggester identities are never shown. Nothing goes public until you approve it. Also see <Link href="/product-reports" className="font-semibold underline underline-offset-4" data-testid="link-to-product-reports">Product reports</Link>.</p>
        <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto">
          {STATUSES.map((s) => <Chip key={s.v} active={status === s.v} onClick={() => setStatus(s.v)} testId={`chip-link-status-${s.v}`}>{s.label}</Chip>)}
        </div>
        <div className="mt-5 flex flex-col gap-4 pb-6">
          {list.isPending ? <Skeleton /> : list.isError ? (
            <Empty title="Could not load suggestions." line={(list.error as Error)?.message} action={<button onClick={() => void list.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-link-reviews">Retry</button>} />
          ) : !list.data.length ? (
            <Empty title={status === 'pending' ? 'Nothing waiting.' : `No ${status} links.`} line={status === 'pending' ? 'New suggestions will appear here.' : undefined} />
          ) : list.data.map((r) => <LinkCard key={r.id} item={r} />)}
        </div>
      </div>
    </div>
    </Localized>
  );
}

function Skeleton() {
  return <div className="flex flex-col gap-4 px-5 py-4">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-40 rounded-[18px]" />)}</div>;
}

function LinkCard({ item }: { item: PurchaseLinkReview }) {
  const qc = useQueryClient();
  const resolve = useResolvePurchaseLinkReview();
  const [mode, setMode] = useState<PurchaseLinkResolutionAction | null>(null);
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const pending = item.status === 'pending';
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: getListPurchaseLinkReviewsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListApprovedPurchaseLinksQueryKey(item.productId) });
  };
  const open = (m: PurchaseLinkResolutionAction) => { setMode(m); setChecked(false); setErrors([]); resolve.reset(); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!mode || resolve.isPending) return;
    const errs: string[] = [];
    if (!note.trim()) errs.push('A short resolution note is required.');
    if (mode === 'approve' && !checked) errs.push('Confirm you checked the destination before approving.');
    setErrors(errs);
    if (errs.length) return;
    resolve.mutate({ id: item.id, data: { action: mode, note: note.trim() } }, { onSuccess: refresh, onError: (er) => { if (errStatus(er) === 409) refresh(); } });
  };
  const st = errStatus(resolve.error);

  return (
    <Localized>
    <article className="rounded-[18px] bg-card p-4 paper" data-testid={`card-link-review-${item.id}`}>
      <Eyebrow className="text-[9px]">{item.brand || 'Unknown brand'}</Eyebrow>
      <Link href={`/product/${item.productId}`} className="serif block break-anywhere text-[17px] leading-tight underline-offset-4 hover:underline" data-testid={`link-review-product-${item.id}`}>{item.productName || item.productId}</Link>
      <div className="mt-1.5 flex flex-wrap gap-1"><Tag tone={pending ? 'butter' : item.status === 'approved' ? 'sage' : 'blush'}>{item.status}</Tag></div>

      <div className={cn('mt-3 rounded-[14px] border p-3', pending ? 'border-dashed border-rosedeep/40 bg-blush/30' : 'border-espresso/10 bg-cream')}>
        <div className="flex items-center justify-between gap-2">
          <span className="serif break-anywhere text-[16px]">{item.name}</span>
          {pending && <span className="eyebrow shrink-0 text-[9px] text-rosedeep">Unverified</span>}
        </div>
        <div className="mt-1 break-anywhere text-[12px] font-semibold" data-testid={`text-link-host-${item.id}`}>{hostOf(item.url)}</div>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-start gap-1 break-all text-[12px] text-cocoa underline underline-offset-2" data-testid={`link-destination-${item.id}`}>{item.url}<ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0" /></a>
        {item.regionNote && <p className="mt-1 text-[12px]"><span className="font-semibold">Region:</span> {item.regionNote}</p>}
      </div>
      <div className="mt-1.5 text-[11px] text-cocoa">Suggested {new Date(item.createdAt).toLocaleString()}{item.reviewedAt && ` · reviewed ${new Date(item.reviewedAt).toLocaleString()}`}</div>
      {!pending && item.resolutionNote && <p className="mt-2 text-[12.5px]"><span className="font-semibold">Note:</span> {item.resolutionNote}</p>}

      {pending && resolve.isSuccess && <p role="status" className="mt-3 text-[12.5px] font-semibold text-[#32654c]">Decision saved. Refreshing queue…</p>}
      {pending && !mode && !resolve.isSuccess && (
        <div className="mt-4 flex gap-2">
          <Btn onClick={() => open('approve')} className="flex-1" data-testid={`button-approve-${item.id}`}>Approve</Btn>
          <Btn variant="line" onClick={() => open('reject')} className="flex-1" data-testid={`button-reject-${item.id}`}>Reject</Btn>
        </div>
      )}
      {pending && mode && !resolve.isSuccess && (
        <form onSubmit={submit} noValidate className="mt-4 border-t border-espresso/8 pt-4" data-testid={`form-link-resolve-${item.id}`}>
          <fieldset disabled={resolve.isPending} className="flex flex-col gap-3">
            <Eyebrow>{mode === 'approve' ? 'Approve destination' : 'Reject destination'}</Eyebrow>
            {mode === 'approve' && (
              <label className={cn('flex min-h-11 items-start gap-2.5 rounded-[12px] border p-3 text-[12.5px] leading-relaxed', checked ? 'border-sage bg-sage/25' : 'border-espresso/12')}>
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#a8697a]" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-testid="checkbox-confirm-destination" />
                <span>I opened this link and confirmed it is the same product, formula, and variant, sold by an appropriate retailer or the brand.</span>
              </label>
            )}
            <label className="block"><span className="mb-1 block text-[12.5px] font-semibold">Resolution note (required)</span>
              <textarea className={field} rows={2} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} data-testid="input-link-resolution-note" /></label>
          </fieldset>
          {errors.length > 0 && <ul role="alert" className="mt-3 list-disc rounded-[12px] bg-blush p-3 pl-7 text-[12.5px]" data-testid="status-link-validation">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
          {resolve.isError && <p role="alert" className="mt-3 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid="status-link-resolve-error">{st === 409 ? 'This suggestion was already reviewed or its link belongs to another product. The queue is refreshing; check the destination before trying again.' : `Could not save. ${(resolve.error as Error)?.message ?? ''} Your note is kept.`}</p>}
          <div className="mt-4 flex gap-2">
            <Btn type="submit" variant={mode === 'reject' ? 'line' : 'solid'} disabled={resolve.isPending} className="flex-1" data-testid="button-submit-link-resolution">{resolve.isPending ? 'Saving…' : mode === 'approve' ? 'Approve and publish' : 'Reject suggestion'}</Btn>
            <Btn type="button" variant="ghost" disabled={resolve.isPending} onClick={() => { setMode(null); setErrors([]); resolve.reset(); }} data-testid="button-cancel-link-resolution">Cancel</Btn>
          </div>
        </form>
      )}
    </article>
    </Localized>
  );
}
