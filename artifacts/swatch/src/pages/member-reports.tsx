import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useUser } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { Flag, Lock, ShieldCheck } from 'lucide-react';
import {
  getGetProductReviewAccessQueryKey, getListMemberProfileReportsQueryKey, getListMyMemberProfileReportsQueryKey,
  useGetProductReviewAccess, useListMemberProfileReports, useListMyMemberProfileReports, useResolveMemberProfileReport,
  useWithdrawMyMemberProfileReport,
  type ListMemberProfileReportsStatus, type MemberProfileReport, type MemberProfileReportSubmission,
} from '@workspace/api-client-react';
import { Avatar, BackBar, Btn, Chip, Empty, Eyebrow, Tag } from '@/components/kit';
import { Localized } from '@/lib/i18n';

const STATUSES: { value: ListMemberProfileReportsStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];
const REASON_LABELS: Record<MemberProfileReport['reason'], string> = {
  harassment: 'Harassment or bullying',
  hate_speech: 'Hate speech',
  impersonation: 'Impersonation',
  inappropriate_content: 'Inappropriate content',
  spam: 'Spam or scams',
  other: 'Other',
};
const field = 'w-full rounded-[12px] border border-espresso/15 bg-card px-3 py-2.5 text-[14px] outline-none focus:border-rosedeep';

export default function MemberReportsPage() {
  useEffect(() => { document.title = 'Member profile reports · Swatch'; }, []);
  const [status, setStatus] = useState<ListMemberProfileReportsStatus>('open');
  const access = useGetProductReviewAccess({ query: { queryKey: getGetProductReviewAccessQueryKey() } });
  const canReview = !!access.data?.canReview;
  const params = { status };
  const reports = useListMemberProfileReports(params, {
    query: { enabled: canReview, refetchInterval: 30000, queryKey: getListMemberProfileReportsQueryKey(params) },
  });

  if (access.isPending) return <Localized><div><BackBar title="Member profile reports" /><Skeleton /></div></Localized>;
  if (access.isError) return <Localized><div><BackBar title="Member profile reports" /><Empty title="Could not check access." line="The review service did not respond." action={<button onClick={() => void access.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-member-report-access">Retry</button>} /></div></Localized>;
  if (!canReview) return (
    <Localized>
    <div>
      <BackBar title="Member profile reports" />
      <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="status-member-report-access-denied">
        <Lock className="h-8 w-8 text-rosedeep" strokeWidth={1.4} />
        <h1 className="mt-4 text-[26px]">Reviewers only</h1>
        <p className="mt-2 max-w-xs text-[13.5px] text-cocoa">Your account does not have access to private member reports.</p>
        <Link href="/discover" className="mt-5 inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-4">Back to Discover</Link>
      </div>
    </div>
    </Localized>
  );

  return (
    <Localized>
    <div>
      <BackBar title="Member profile reports" />
      <main className="mx-auto max-w-[900px] px-4 pb-8 pt-6 sm:px-6">
        <section className="rounded-[20px] border border-espresso/8 bg-blush/45 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card text-rosedeep"><ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.6} /></span>
            <div>
              <Eyebrow className="text-rosedeep">Private reviewer queue</Eyebrow>
              <h1 className="mt-1 text-[30px] leading-tight sm:text-[36px]">Member profile reports</h1>
              <p className="mt-1 max-w-[650px] text-[12.5px] leading-relaxed text-cocoa">Review profile concerns and record a decision. Reporter identities are never shown. Every decision needs a resolution note.</p>
            </div>
          </div>
        </section>
        <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Report status">
          {STATUSES.map((item) => <Chip key={item.value} active={status === item.value} onClick={() => setStatus(item.value)} testId={`chip-member-report-status-${item.value}`}>{item.label}</Chip>)}
        </div>
        <div className="mt-5 flex flex-col gap-4">
          {reports.isPending ? <Skeleton /> : reports.isError ? (
            <Empty title="Could not load reports." line={(reports.error as Error)?.message} action={<button onClick={() => void reports.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-member-reports">Retry</button>} />
          ) : !reports.data?.length ? (
            <Empty title={status === 'open' ? 'Queue is clear.' : `No ${status} reports.`} line={status === 'open' ? 'Nothing waiting for review right now.' : 'Reports will appear here once they reach this status.'} />
          ) : reports.data.map((report) => <MemberReportCard key={report.id} report={report} />)}
        </div>
      </main>
    </div>
    </Localized>
  );
}

export function MySubmittedMemberReportsPage() {
  const { user } = useUser();
  const [withdrawalMessage, setWithdrawalMessage] = useState('');
  useEffect(() => { document.title = 'My profile reports · Swatch'; }, []);
  const reports = useListMyMemberProfileReports({
    query: {
      enabled: !!user?.id,
      refetchInterval: 30000,
      refetchOnMount: 'always',
      queryKey: [...getListMyMemberProfileReportsQueryKey(), user?.id],
    },
  });

  return (
    <Localized>
      <div>
        <BackBar title="My profile reports" />
        <main className="mx-auto max-w-[900px] px-4 pb-8 pt-6 sm:px-6">
          <section className="rounded-[20px] border border-espresso/8 bg-blush/45 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card text-rosedeep"><ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.6} /></span>
              <div>
                <Eyebrow className="text-rosedeep">Private to you</Eyebrow>
                <h1 className="mt-1 text-[30px] leading-tight sm:text-[36px]">My profile reports</h1>
                <p className="mt-1 max-w-[650px] text-[12.5px] leading-relaxed text-cocoa">See the status of reports you sent and any note from the reviewer. These details are not visible on the reported profile.</p>
              </div>
            </div>
          </section>
          <div className="mt-5 flex flex-col gap-4">
            {withdrawalMessage && <p role="status" className="rounded-[12px] bg-sage/25 p-3 text-[12.5px] font-semibold" data-testid="status-my-member-report-withdrawn">{withdrawalMessage}</p>}
            {reports.isPending ? <Skeleton /> : reports.isError ? (
              <Empty title="Could not load your reports." line={(reports.error as Error)?.message} action={<button onClick={() => void reports.refetch()} className="min-h-11 text-sm font-semibold underline underline-offset-4" data-testid="button-retry-my-member-reports">Retry</button>} />
            ) : !reports.data?.length ? (
              <Empty title="No reports yet." line="Reports you submit about member profiles will appear here." />
            ) : reports.data.map((report) => <SubmittedMemberReportCard key={report.id} report={report} onWithdrawn={() => setWithdrawalMessage('Report withdrawn. Your status list is up to date.')} />)}
          </div>
        </main>
      </div>
    </Localized>
  );
}

function Skeleton() {
  return <div className="flex flex-col gap-4 px-4 py-5 sm:px-6" aria-label="Loading member reports">{[0, 1, 2].map((item) => <div key={item} className="shimmer h-44 rounded-[18px]" />)}</div>;
}

function SubmittedMemberReportCard({ report, onWithdrawn }: { report: MemberProfileReportSubmission; onWithdrawn: () => void }) {
  const queryClient = useQueryClient();
  const withdraw = useWithdrawMyMemberProfileReport();
  const [confirming, setConfirming] = useState(false);
  const statusTone = report.status === 'open' ? 'butter' : report.status === 'resolved' ? 'sage' : 'blush';
  const submitWithdrawal = () => {
    if (withdraw.isPending) return;
    withdraw.mutate({ id: report.id }, {
      onSuccess: () => {
        setConfirming(false);
        onWithdrawn();
        void queryClient.invalidateQueries({ queryKey: getListMyMemberProfileReportsQueryKey() });
      },
    });
  };
  return (
    <article className="rounded-[18px] border border-espresso/8 bg-card p-4 paper sm:p-5" data-testid={`card-my-member-report-${report.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Eyebrow className="text-rosedeep">{REASON_LABELS[report.reason]}</Eyebrow>
          <p className="mt-1 text-[11px] text-cocoa">Submitted {new Date(report.createdAt).toLocaleString()}{report.resolvedAt && ` · reviewed ${new Date(report.resolvedAt).toLocaleString()}`}</p>
        </div>
        <Tag tone={statusTone}>{report.status}</Tag>
      </div>
      {report.details && <p className="mt-3 whitespace-pre-wrap break-anywhere rounded-[12px] bg-cream/70 p-3 text-[13px] leading-relaxed">{report.details}</p>}
      {report.status === 'open' ? (
        <>
          <p className="mt-3 text-[12.5px] text-cocoa">Your report is waiting for review.</p>
          {!confirming ? (
            <Btn variant="line" className="mt-3" onClick={() => setConfirming(true)} data-testid={`button-withdraw-my-member-report-${report.id}`}>Withdraw report</Btn>
          ) : (
            <div className="mt-3 rounded-[12px] border border-espresso/10 bg-cream/70 p-3" data-testid={`confirm-withdraw-my-member-report-${report.id}`}>
              <p className="text-[12.5px]">Withdraw this report? It will be removed from your status list and can’t be restored.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn onClick={submitWithdrawal} disabled={withdraw.isPending} data-testid={`button-confirm-withdraw-my-member-report-${report.id}`}>{withdraw.isPending ? 'Withdrawing…' : 'Confirm withdrawal'}</Btn>
                <Btn variant="ghost" onClick={() => setConfirming(false)} disabled={withdraw.isPending} data-testid={`button-cancel-withdraw-my-member-report-${report.id}`}>Keep report</Btn>
              </div>
            </div>
          )}
          {withdraw.isError && <p role="alert" className="mt-2 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid={`status-my-member-report-withdraw-error-${report.id}`}>Could not withdraw this report. {(withdraw.error as Error)?.message ?? 'Please retry.'}</p>}
        </>
      ) : report.resolutionNote ? (
        <p className="mt-3 rounded-[12px] bg-sage/20 p-3 text-[12.5px] leading-relaxed" data-testid={`text-my-member-report-note-${report.id}`}><span className="font-semibold">Reviewer note:</span> {report.resolutionNote}</p>
      ) : null}
    </article>
  );
}

function MemberReportCard({ report }: { report: MemberProfileReport }) {
  const queryClient = useQueryClient();
  const resolve = useResolveMemberProfileReport();
  const [decision, setDecision] = useState<'resolved' | 'dismissed' | null>(null);
  const [note, setNote] = useState('');
  const [validationError, setValidationError] = useState('');
  const isOpen = report.status === 'open';
  const statusTone = report.status === 'open' ? 'butter' : report.status === 'resolved' ? 'sage' : 'blush';

  const chooseDecision = (value: 'resolved' | 'dismissed') => {
    setDecision(value);
    setNote('');
    setValidationError('');
    resolve.reset();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!decision || resolve.isPending) return;
    if (!note.trim()) { setValidationError('A resolution note is required.'); return; }
    setValidationError('');
    resolve.mutate({ id: report.id, data: { status: decision, note: note.trim() } }, {
      onSuccess: () => { void queryClient.invalidateQueries({ queryKey: getListMemberProfileReportsQueryKey() }); },
    });
  };
  const decisionLabel = decision === 'resolved' ? 'Resolve report' : 'Dismiss report';

  return (
    <article className="rounded-[18px] border border-espresso/8 bg-card p-4 paper sm:p-5" data-testid={`card-member-report-${report.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link href={`/u/${report.memberId}`} className="flex min-w-0 items-center gap-3" data-testid={`link-member-report-profile-${report.id}`}>
          <Avatar user={{ name: report.memberName, avatar: report.memberAvatar }} size={42} />
          <span className="min-w-0">
            <span className="serif block truncate text-[17px] leading-tight">{report.memberName}</span>
            <span className="mt-0.5 block truncate text-[11px] text-cocoa">@{report.memberHandle}</span>
          </span>
        </Link>
        <div className="flex flex-wrap gap-1.5">
          <Tag tone={statusTone}>{report.status}</Tag>
          <Tag tone="blush">{REASON_LABELS[report.reason]}</Tag>
        </div>
      </div>
      <div className="mt-4 rounded-[14px] border border-dashed border-rosedeep/35 bg-blush/30 p-3.5" data-testid={`text-member-report-details-${report.id}`}>
        <div className="flex items-center gap-2">
          <Flag aria-hidden="true" className="h-4 w-4 text-rosedeep" />
          <Eyebrow className="text-[9px] text-rosedeep">Private report details</Eyebrow>
        </div>
        {report.details ? <p className="mt-2 whitespace-pre-wrap break-anywhere text-[13px] leading-relaxed">{report.details}</p> : <p className="mt-2 text-[12.5px] italic text-cocoa">No additional details were provided.</p>}
      </div>
      <div className="mt-2 text-[11px] text-cocoa">Report received {new Date(report.createdAt).toLocaleString()}{report.resolvedAt && ` · reviewed ${new Date(report.resolvedAt).toLocaleString()}`}</div>
      {!isOpen && report.resolutionNote && <p className="mt-2 rounded-[12px] bg-sage/20 p-3 text-[12.5px] leading-relaxed"><span className="font-semibold">Resolution note:</span> {report.resolutionNote}</p>}
      {isOpen && !decision && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={() => chooseDecision('resolved')} data-testid={`button-resolve-member-report-${report.id}`}>Resolve report</Btn>
          <Btn variant="line" onClick={() => chooseDecision('dismissed')} data-testid={`button-dismiss-member-report-${report.id}`}>Dismiss report</Btn>
        </div>
      )}
      {isOpen && resolve.isSuccess && <p role="status" className="mt-3 rounded-[12px] bg-sage/25 p-3 text-[12.5px] font-semibold" data-testid={`status-member-report-resolved-${report.id}`}>Decision saved. The queue is refreshing.</p>}
      {isOpen && decision && !resolve.isSuccess && (
        <form onSubmit={submit} noValidate className="mt-4 border-t border-espresso/8 pt-4" data-testid={`form-resolve-member-report-${report.id}`}>
          <Eyebrow>{decisionLabel}</Eyebrow>
          <label className="mt-3 block">
            <span className="mb-1 block text-[12.5px] font-semibold">Resolution note <span className="text-rosedeep">required</span></span>
            <textarea className={field} rows={3} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="Briefly record the reason for this decision." data-testid={`input-member-report-resolution-note-${report.id}`} />
          </label>
          {validationError && <p role="alert" className="mt-2 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid={`status-member-report-resolution-validation-${report.id}`}>{validationError}</p>}
          {resolve.isError && <p role="alert" className="mt-2 rounded-[12px] bg-blush p-3 text-[12.5px]" data-testid={`status-member-report-resolution-error-${report.id}`}>Could not save this decision. {(resolve.error as Error)?.message ?? 'Please retry.'} Your note is kept.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn type="submit" variant={decision === 'dismissed' ? 'line' : 'solid'} disabled={resolve.isPending} className="flex-1 sm:flex-none" data-testid={`button-submit-member-report-resolution-${report.id}`}>{resolve.isPending ? 'Saving…' : decisionLabel}</Btn>
            <Btn type="button" variant="ghost" disabled={resolve.isPending} onClick={() => { setDecision(null); setValidationError(''); resolve.reset(); }} data-testid={`button-cancel-member-report-resolution-${report.id}`}>Cancel</Btn>
          </div>
        </form>
      )}
    </article>
  );
}
