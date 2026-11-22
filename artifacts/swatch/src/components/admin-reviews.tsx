import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, RefreshCw } from 'lucide-react';
import {
  getListAdminReviewsQueryKey, getListReviewReportsQueryKey, getListReviewsQueryKey,
  useListAdminReviews, useModerateAdminReview, type AdminReview,
} from '@workspace/api-client-react';
import { Avatar, Btn, Empty, Eyebrow, Stars } from '@/components/kit';
import { describeError, errorStatus, fmtDate } from '@/components/feedback-help';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { Localized, useLanguage } from '@/lib/i18n';

const PAGE = 50;
type Target = 'visible' | 'hidden';
type Draft = { target: Target; note: string; confirming: boolean; conflict: boolean; error: string | null; baseUpdatedAt: string };

export function AdminReviewsSection() {
  const [offset, setOffset] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const params = { offset };
  const list = useListAdminReviews(params, { query: { queryKey: getListAdminReviewsQueryKey(params), refetchInterval: 30000 } });
  const setDraft = (id: string, d: Draft | null) => setDrafts((all) => { const n = { ...all }; if (d) n[id] = d; else delete n[id]; return n; });
  const rows = list.data ?? [];
  const hasNext = rows.length === PAGE;
  const page = Math.floor(offset / PAGE) + 1;

  const pager = (
    <div className="flex flex-wrap items-center gap-2">
      <Btn size="sm" variant="line" className="min-h-11" disabled={offset === 0 || list.isFetching} onClick={() => setOffset(Math.max(0, offset - PAGE))} data-testid="button-reviews-prev"><ChevronLeft className="h-4 w-4" /> Previous</Btn>
      <span className="px-1 text-[12.5px] font-semibold text-cocoa" data-testid="text-reviews-page">Page {page}</span>
      <Btn size="sm" variant="line" className="min-h-11" disabled={!hasNext || list.isFetching} onClick={() => setOffset(offset + PAGE)} data-testid="button-reviews-next">Next <ChevronRight className="h-4 w-4" /></Btn>
    </div>
  );

  return (
    <Localized>
    <section id="member-reviews" className="mt-10 scroll-mt-20" aria-label="All member reviews" data-testid="section-admin-reviews">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><Eyebrow>Community</Eyebrow><h2 className="mt-1 text-[26px] leading-none">All member reviews</h2></div>
        <button onClick={() => void list.refetch()} disabled={list.isFetching} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold disabled:opacity-50" data-testid="button-refresh-reviews">
          <RefreshCw className={cn('h-4 w-4', list.isFetching && 'animate-spin')} /> Refresh
        </button>
      </div>
      <p className="mt-2 text-[12px] text-cocoa">Newest first, 50 per page, including hidden reviews. Hiding never deletes; restore anytime. Spam reports live in <Link href="/review-reports" className="font-semibold underline underline-offset-2" data-testid="link-inline-review-reports">Spam reports</Link>.</p>
      <div className="mt-3">{pager}</div>
      <div className="mt-3">
        {list.isPending ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="shimmer h-24 rounded-2xl" />)}</div>
          : list.isError ? <Empty title="Could not load reviews." line={describeError(list.error, 'The reviews request failed.')} action={<Btn variant="line" onClick={() => void list.refetch()} data-testid="button-retry-reviews">Retry</Btn>} />
          : rows.length === 0 ? <Empty title="No reviews on this page." line={offset > 0 ? 'You reached the end. Go back a page.' : 'Members have not written reviews yet.'} />
          : <ul className="divide-y divide-espresso/10 overflow-hidden rounded-2xl border border-espresso/10 bg-card">{rows.map((r) => <ReviewRow key={r.id} r={r} draft={drafts[r.id]} setDraft={(d) => setDraft(r.id, d)} />)}</ul>}
      </div>
      {rows.length > 10 && <div className="mt-3">{pager}</div>}
    </section>
    </Localized>
  );
}

function ReviewRow({ r, draft, setDraft }: { r: AdminReview; draft?: Draft; setDraft: (d: Draft | null) => void }) {
  const { t } = useLanguage();
  const { productMap } = useStore();
  const qc = useQueryClient();
  const moderate = useModerateAdminReview();
  const [done, setDone] = useState<Target | null>(null);
  const product = productMap[r.productId];
  const hidden = r.moderationStatus === 'hidden';
  const target: Target = hidden ? 'visible' : 'hidden';
  const changed = !!draft && r.updatedAt !== draft.baseUpdatedAt;

  const start = () => { setDone(null); setDraft({ target, note: '', confirming: false, conflict: false, error: null, baseUpdatedAt: r.updatedAt }); };
  const review = () => {
    if (!draft) return;
    const note = draft.note.trim();
    if (!note) { setDraft({ ...draft, error: t('A reason is required.') }); return; }
    if (note.length > 2000) { setDraft({ ...draft, error: t('Reason must be 2000 characters or fewer.') }); return; }
    setDraft({ ...draft, confirming: true, error: null });
  };
  const confirm = () => {
    if (!draft || moderate.isPending) return;
    moderate.mutate({ id: r.id, data: { status: draft.target, note: draft.note.trim(), updatedAt: draft.baseUpdatedAt } }, {
      onSuccess: () => {
        setDone(draft.target); setDraft(null);
        void qc.invalidateQueries({ queryKey: getListAdminReviewsQueryKey() });
        void qc.invalidateQueries({ queryKey: getListReviewsQueryKey() });
        void qc.invalidateQueries({ queryKey: getListReviewReportsQueryKey() });
      },
      onError: (err) => {
        if (errorStatus(err) === 409) {
          setDraft({ ...draft, confirming: false, conflict: true, error: t('This review changed since you opened it. Your reason is kept. Reload the latest version, check it, then confirm again.') });
          void qc.invalidateQueries({ queryKey: getListAdminReviewsQueryKey() });
        } else setDraft({ ...draft, confirming: false, error: describeError(err, t('Moderation failed. Your reason is kept.')) });
      },
    });
  };
  const reload = () => { if (draft) setDraft({ ...draft, target, baseUpdatedAt: r.updatedAt, conflict: false, confirming: false, error: null }); };

  return (
    <Localized>
    <li className={cn('p-4 md:px-5', hidden && 'bg-cream/60')} data-testid={`row-admin-review-${r.id}`}>
      <div className="flex gap-3">
        <Avatar user={{ avatar: r.authorAvatar, name: r.authorName }} size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/u/${r.authorId}`} className="text-[13.5px] font-semibold hover:underline" data-testid={`link-review-author-${r.id}`}>{r.authorName}</Link>
            <span className="text-cocoa">·</span>
            {product
              ? <Link href={`/product/${r.productId}`} className="break-anywhere text-[13px] text-cocoa hover:underline" data-testid={`link-review-product-${r.id}`}>{product.brand} {product.name}</Link>
              : <span className="break-anywhere font-mono text-[12px] text-cocoa" data-testid={`text-review-product-${r.id}`}>{t('Unknown product')} {r.productId}</span>}
            <span className={cn('ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider', hidden ? 'bg-espresso text-ivory' : 'bg-sage/40 text-espresso')} data-testid={`status-review-${r.id}`}>
              {hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}{hidden ? 'Hidden' : 'Visible'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-cocoa">
            <Stars value={r.rating} /> <span data-testid={`text-review-rating-${r.id}`}>{r.rating}/5</span>
            {r.shade && <span>· {r.shade}</span>}
            <span>· {fmtDate(r.createdAt)}</span>
          </div>
          {r.text ? <p className={cn('break-anywhere mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed', hidden && 'text-cocoa')} data-testid={`text-review-body-${r.id}`}>{r.text}</p>
            : <p className="mt-1.5 text-[12.5px] italic text-cocoa">Rating only, no text.</p>}
          {r.moderationNote && <p className="break-anywhere mt-2 rounded-lg bg-blush/60 px-2.5 py-1.5 text-[12px]" data-testid={`text-review-note-${r.id}`}><span className="font-semibold">Moderation note:</span> {r.moderationNote}</p>}
          {done && !draft && <p role="status" className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold" data-testid={`status-moderated-${r.id}`}><CheckCircle2 className="h-4 w-4 text-sage" />{done === 'hidden' ? 'Hidden from the community.' : 'Restored to the community.'}</p>}

          {!draft ? (
            <div className="mt-2">
              <Btn size="sm" variant="line" className="min-h-11" onClick={start} data-testid={`button-moderate-${r.id}`}>{hidden ? <><Eye className="h-4 w-4" /> Restore review</> : <><EyeOff className="h-4 w-4" /> Hide review</>}</Btn>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5 rounded-xl border border-espresso/10 bg-ivory p-3">
              <Eyebrow>{draft.target === 'hidden' ? 'Hide this review' : 'Restore this review'}</Eyebrow>
              {changed && !draft.conflict && <p className="rounded-lg bg-butter px-3 py-2 text-[12.5px]" data-testid={`warning-review-changed-${r.id}`}>This review changed after you started. Reload the latest before confirming.</p>}
              <label className="block">
                <span className="eyebrow text-cocoa">Reason (required, kept in the moderation record)</span>
                <textarea value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value, confirming: false, error: null })} rows={2} disabled={moderate.isPending} data-testid={`input-moderation-reason-${r.id}`}
                  className="break-anywhere mt-1.5 w-full resize-y rounded-xl border border-espresso/15 bg-card px-3 py-2 text-[14px] outline-none focus:border-rose" />
                <span className={cn('block text-right text-[11.5px]', draft.note.length > 2000 ? 'text-destructive' : 'text-cocoa')}>{draft.note.length}/2000</span>
              </label>
              {draft.error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-blush px-3 py-2 text-[13px]" data-testid={`error-moderate-${r.id}`}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{draft.error}</p>}
              {draft.confirming && !draft.conflict && !changed && (
                <p className="rounded-lg bg-blush/60 px-3 py-2 text-[12.5px]" data-testid={`text-confirm-${r.id}`}>{draft.target === 'hidden' ? 'Members will no longer see this review. It is not deleted and can be restored.' : 'This review will be visible to members again.'}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {(draft.conflict || changed)
                  ? <Btn size="sm" className="min-h-11" onClick={reload} disabled={!changed} data-testid={`button-reload-review-${r.id}`}>{changed ? 'Reload latest, keep reason' : 'Loading latest…'}</Btn>
                  : !draft.confirming
                    ? <Btn size="sm" className="min-h-11" onClick={review} disabled={!draft.note.trim()} data-testid={`button-review-moderation-${r.id}`}>Continue</Btn>
                    : <Btn size="sm" className="min-h-11" onClick={confirm} disabled={moderate.isPending} data-testid={`button-confirm-moderation-${r.id}`}>{moderate.isPending ? 'Saving…' : draft.target === 'hidden' ? 'Confirm hide' : 'Confirm restore'}</Btn>}
                <Btn size="sm" variant="ghost" className="min-h-11" onClick={() => setDraft(null)} disabled={moderate.isPending} data-testid={`button-cancel-moderation-${r.id}`}>Cancel</Btn>
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
    </Localized>
  );
}
