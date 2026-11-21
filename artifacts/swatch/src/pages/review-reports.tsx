import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { Lock, ShieldCheck, Star } from 'lucide-react';
import {
  getGetProductReviewAccessQueryKey, getListReviewReportsQueryKey, getListReviewsQueryKey,
  useGetProductReviewAccess, useListReviewReports, useResolveReviewReport,
  type ListReviewReportsStatus, type MemberReviewReport, type MemberReviewReportResolutionAction,
} from '@workspace/api-client-react';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { Avatar, BackBar, Btn, Chip, Empty, Eyebrow, Tag } from '@/components/kit';
import { Localized } from '@/lib/i18n';

const STATUSES: { value: ListReviewReportsStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

const field = 'w-full rounded-[12px] border border-espresso/15 bg-card px-3 py-2.5 text-[14px] outline-none focus:border-rosedeep';

export default function ReviewReportsPage() {
  useEffect(() => { document.title = 'Review reports · Swatch'; }, []);
  const [status, setStatus] = useState<ListReviewReportsStatus>('open');
  const access = useGetProductReviewAccess({ query: { queryKey: getGetProductReviewAccessQueryKey() } });
  const canReview = !!access.data?.canReview;
  const params = { status };
  const reports = useListReviewReports(params, {
    query: { enabled: canReview, refetchInterval: 30000, queryKey: getListReviewReportsQueryKey(params) },
  });

  if (access.isPending) return <Localized><div><BackBar title="Review reports" /><Skeleton /></div></Localized>;
  if (access.isError) return (
    <Localized>
    <div>
      <BackBar title="Review reports" />
      <Empty title="Could not check access." line="The review service did not respond." action={<button onClick={() => void access.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-review-report-access">Retry</button>} />
    </div>
    </Localized>
  );
  if (!canReview) return (
    <Localized>
    <div>
      <BackBar title="Review reports" />
      <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="status-review-report-access-denied">
        <Lock className="h-8 w-8 text-rosedeep" strokeWidth={1.4} />
        <h1 className="mt-4 text-[26px]">Reviewers only</h1>
        <p className="mt-2 max-w-xs text-[13.5px] text-cocoa">Your account does not have access to private review reports.</p>
        <Link href="/discover" className="mt-5 inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-4">Back to Discover</Link>
      </div>
    </div>
    </Localized>
  );

  return (
    <Localized>
    <div>
      <BackBar title="Review reports" />
      <div className="mx-auto max-w-[900px] px-4 pb-8 pt-6 sm:px-6">
        <div className="rounded-[20px] border border-espresso/8 bg-blush/45 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card text-rosedeep"><ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.6} /></span>
            <div>
              <Eyebrow className="text-rosedeep">Private reviewer queue</Eyebrow>
              <h1 className="mt-1 text-[30px] leading-tight sm:text-[36px]">Review reports</h1>
              <p className="mt-1 max-w-[650px] text-[12.5px] leading-relaxed text-cocoa">Check reports for spam and decide whether a review should stay visible. Reporter identities are never shown. Every decision needs a resolution note.</p>
            </div>
          </div>
        </div>

        <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Report status">
          {STATUSES.map((item) => <Chip key={item.value} active={status === item.value} onClick={() => setStatus(item.value)} testId={`chip-review-report-status-${item.value}`}>{item.label}</Chip>)}
        </div>

        <div className="mt-5 flex flex-col gap-4">
          {reports.isPending ? <Skeleton /> : reports.isError ? (
            <Empty title="Could not load reports." line={(reports.error as Error)?.message} action={<button onClick={() => void reports.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-review-reports">Retry</button>} />
          ) : !reports.data?.length ? (
            <Empty title={status === 'open' ? 'Queue is clear.' : `No ${status} reports.`} line={status === 'open' ? 'Nothing waiting for review right now.' : 'Reports will appear here once they reach this status.'} />
          ) : reports.data.map((report) => <ReviewReportCard key={report.id} report={report} />)}
        </div>
      </div>
    </div>
    </Localized>
  );
}

function Skeleton() {
  return <div className="flex flex-col gap-4 px-4 py-5 sm:px-6" aria-label="Loading review reports">{[0, 1, 2].map((item) => <div key={item} className="shimmer h-56 rounded-[18px]" />)}</div>;
}

function ReviewReportCard({ report }: { report: MemberReviewReport }) {
  const { productMap } = useStore();
  const queryClient = useQueryClient();
  const resolve = useResolveReviewReport();
  const product = productMap[report.productId];
  const [mode, setMode] = useState<MemberReviewReportResolutionAction | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const isOpen = report.status === 'open';
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: getListReviewReportsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListReviewsQueryKey() });
  };

  const chooseAction = (action: MemberReviewReportResolutionAction) => {
    setMode(action);
    setNote('');
    setError('');
    resolve.reset();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mode || resolve.isPending) return;
    if (!note.trim()) {
      setError('A resolution note is required.');
      return;
    }
    setError('');
    resolve.mutate({ id: report.id, data: { action: mode, note: note.trim() } }, { onSuccess: refresh });
  };

  const actionLabel = mode === 'hide' ? 'Hide review' : mode === 'restore' ? 'Restore review' : 'Dismiss report';
  const statusTone = report.status === 'open' ? 'butter' : report.status === 'resolved' ? 'sage' : 'blush';

  return (
    <Localized>
    <article className="rounded-[18px] border border-espresso/8 bg-card p-4 paper sm:p-5" data-testid={`card-review-report-${report.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar user={{ name: report.authorName, avatar: report.authorAvatar }} size={42} />
          <div className="min-w-0">
            <div className="serif truncate text-[17px] leading-tight" data-testid={`text-review-author-${report.id}`}>{report.authorName}</div>
            <div className="mt-0.5 text-[11px] text-cocoa">Review posted {new Date(report.reviewCreatedAt).toLocaleString()}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Tag tone={statusTone}>{report.status}</Tag>
          <Tag tone={report.reviewStatus === 'hidden' ? 'blush' : report.reviewStatus === 'deleted' ? 'ivory' : 'sage'}>{report.reviewStatus === 'visible' ? 'Review visible' : report.reviewStatus === 'hidden' ? 'Review hidden' : 'Review deleted'}</Tag>
        </div>
      </div>

      <div className="mt-4 rounded-[14px] border border-espresso/10 bg-cream/65 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Eyebrow className="text-[9px]">{product?.brand ?? 'Member review'}</Eyebrow>
            <Link href={`/product/${report.productId}`} className="serif mt-0.5 block break-anywhere text-[17px] leading-tight underline-offset-4 hover:underline" data-testid={`link-review-report-product-${report.id}`}>{product?.name ?? report.productId}</Link>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-butter/75 px-2.5 py-1 text-[12px] font-semibold" aria-label={`${report.rating} out of 5 stars`} data-testid={`text-review-rating-${report.id}`}>
            <Star className="h-3.5 w-3.5 fill-rosedeep text-rosedeep" strokeWidth={1.5} />{report.rating}/5
          </span>
        </div>
        {report.shade && <div className="mt-2 text-[12px] text-cocoa"><span className="font-semibold text-espresso">Shade:</span> {report.shade}</div>}
        {report.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{report.tags.map((tag, index) => <Tag key={`${tag}-${index}`} tone="ivory">{tag}</Tag>)}</div>}
        {report.text && <p className="mt-3 whitespace-pre-wrap break-anywhere text-[13.5px] leading-relaxed text-espresso" data-testid={`text-review-body-${report.id}`}>{report.text}</p>}
      </div>

      <div className="mt-3 rounded-[14px] border border-dashed border-rosedeep/35 bg-blush/30 p-3.5" data-testid={`text-review-report-details-${report.id}`}>
        <div className="flex items-center gap-2">
          <FlagIcon />
          <Eyebrow className="text-[9px] text-rosedeep">Private report details</Eyebrow>
        </div>
        {report.details ? <p className="mt-2 whitespace-pre-wrap break-anywhere text-[13px] leading-relaxed">{report.details}</p> : <p className="mt-2 text-[12.5px] italic text-cocoa">No additional details were provided.</p>}
      </div>
      <div className="mt-2 text-[11px] text-cocoa">
        Report received {new Date(report.createdAt).toLocaleString()}{report.resolvedAt && ` · resolved ${new Date(report.resolvedAt).toLocaleString()}`}
      </div>
      {!isOpen && report.resolutionNote && <p className="mt-2 rounded-[12px] bg-sage/20 p-3 text-[12.5px] leading-relaxed" data-testid={`text-review-resolution-note-${report.id}`}><span className="font-semibold">Resolution note:</span> {report.resolutionNote}</p>}

      {isOpen && !mode && (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {report.reviewStatus === 'visible' && <Btn onClick={() => chooseAction('hide')} className="w-full" data-testid={`button-hide-review-${report.id}`}>Hide review</Btn>}
          {report.reviewStatus === 'hidden' && <Btn onClick={() => chooseAction('restore')} className="w-full" data-testid={`button-restore-review-${report.id}`}>Restore review</Btn>}
          <Btn variant="line" onClick={() => chooseAction('dismiss')} className={cn('w-full', report.reviewStatus === 'deleted' && 'sm:col-span-3')} data-testid={`button-dismiss-review-report-${report.id}`}>Dismiss report</Btn>
        </div>
      )}

      {isOpen && resolve.isSuccess && <p role="status" className="mt-3 rounded-[12px] bg-sage/25 p-3 text-[12.5px] font-semibold" data-testid={`status-review-report-resolved-${report.id}`}>Decision saved. The queue is refreshing.</p>}

      {isOpen && mode && !resolve.isSuccess && (
        <form onSubmit={submit} noValidate className="mt-4 border-t border-espresso/8 pt-4" data-testid={`form-resolve-review-report-${report.id}`}>
          <Eyebrow>{actionLabel}</Eyebrow>
          <p className="mt-1 text-[12px] text-cocoa">{mode === 'dismiss' ? 'Keep the review unchanged and close this report.' : mode === 'hide' ? 'The review will no longer be visible to members.' : 'The review will be visible to members again.'}</p>
          <label className="mt-3 block">
            <span className="mb-1 block text-[12.5px] font-semibold">Resolution note <span className="text-rosedeep">required</span></span>
            <textarea className={field} rows={3} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="Briefly record the reason for this decision." data-testid={`input-review-resolution-note-${report.id}`} />
          </label>
          {error && <p role="alert" className="mt-2 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid={`status-review-resolution-validation-${report.id}`}>{error}</p>}
          {resolve.isError && <p role="alert" className="mt-2 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid={`status-review-resolution-error-${report.id}`}>Could not save this decision. {(resolve.error as Error)?.message ?? 'Try again.'} Your note is kept.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn type="submit" variant={mode === 'dismiss' ? 'line' : 'solid'} disabled={resolve.isPending} className="flex-1 sm:flex-none" data-testid={`button-submit-review-resolution-${report.id}`}>{resolve.isPending ? 'Saving…' : actionLabel}</Btn>
            <Btn type="button" variant="ghost" disabled={resolve.isPending} onClick={() => { setMode(null); setError(''); resolve.reset(); }} data-testid={`button-cancel-review-resolution-${report.id}`}>Cancel</Btn>
          </div>
        </form>
      )}
    </article>
    </Localized>
  );
}

function FlagIcon() {
  return <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rosedeep/10 text-rosedeep"><span className="text-[11px] font-bold">!</span></span>;
}
