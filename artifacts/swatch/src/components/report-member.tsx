import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useUser } from '@clerk/react';
import { Flag, ShieldCheck } from 'lucide-react';
import { useReportMemberProfile, type MemberProfileReportInputReason } from '@workspace/api-client-react';
import { Btn, Eyebrow } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

const REASONS: { value: MemberProfileReportInputReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'spam', label: 'Spam or scams' },
  { value: 'other', label: 'Other' },
];

export function ReportMemberButton({
  memberId,
  memberName,
  compact = false,
}: {
  memberId: string;
  memberName: string;
  compact?: boolean;
}) {
  const { isSignedIn, user } = useUser();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<MemberProfileReportInputReason | ''>('');
  const [details, setDetails] = useState('');
  const [done, setDone] = useState(false);
  const [touched, setTouched] = useState(false);
  const report = useReportMemberProfile();
  const ownProfile = user?.id === memberId;
  const valid = !!reason && details.trim().length <= 1000;
  const detailsId = `member-report-details-${memberId}`;
  const reasonId = `member-report-reason-${memberId}`;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    if (!valid || report.isPending) return;
    report.mutate(
      { memberId, data: { reason: reason as MemberProfileReportInputReason, ...(details.trim() ? { details: details.trim() } : {}) } },
      { onSuccess: () => { setDone(true); setDetails(''); setTouched(false); } },
    );
  };

  if (ownProfile) return null;

  return (
    <Localized>
    <section className={compact ? 'shrink-0' : 'mt-3'} data-testid={`section-report-member-${memberId}`}>
      {!open && !done && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Report ${memberName}`}
          className={compact
            ? 'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-current/25 px-3 text-[12px] font-semibold transition hover:bg-current/5'
            : 'inline-flex min-h-10 items-center gap-2 rounded-full border border-current/25 px-4 text-[12px] font-semibold transition hover:bg-current/5'}
          data-testid={`button-open-member-report-${memberId}`}
        >
          <Flag aria-hidden="true" className="h-3.5 w-3.5 text-rosedeep" />
          Report
        </button>
      )}

      {done && (
        <div role="status" className="rounded-[14px] bg-sage/25 p-3" data-testid={`status-member-report-success-${memberId}`}>
          <Eyebrow className="text-rosedeep">Report received</Eyebrow>
          <p className="mt-1 text-[12.5px]">Thank you. An authorized reviewer will check this profile.</p>
          <p className="mt-1 text-[11.5px] text-cocoa">Your identity is private and is not shown to the reported member.</p>
          <Link href="/my-member-reports" className="mt-2 inline-flex min-h-10 items-center text-[12px] font-semibold underline underline-offset-4" data-testid={`link-member-report-status-${memberId}`}>View your report status</Link>
          <button type="button" onClick={() => { setDone(false); setOpen(false); report.reset(); setReason(''); }} className="mt-2 min-h-10 text-[12px] font-semibold underline underline-offset-4" data-testid={`button-close-member-report-${memberId}`}>Close</button>
        </div>
      )}

      {open && !done && !isSignedIn && (
        <div className="rounded-[14px] border border-espresso/10 bg-cream/70 p-3" data-testid={`status-member-report-signin-${memberId}`}>
          <Eyebrow>Report this profile</Eyebrow>
          <p className="mt-1 text-[12.5px]">Sign in to send a private profile report for review.</p>
          <div className="mt-2 flex gap-2">
            <Link href="/sign-in" className="inline-flex min-h-10 items-center rounded-full bg-espresso px-4 text-[12.5px] font-semibold text-ivory" data-testid={`link-member-report-signin-${memberId}`}>Sign in to report</Link>
            <Btn variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Btn>
          </div>
        </div>
      )}

      {open && !done && isSignedIn && (
        <form onSubmit={submit} noValidate className="rounded-[14px] border border-espresso/10 bg-cream/70 p-3" data-testid={`form-member-report-${memberId}`}>
          <Eyebrow>Report this profile</Eyebrow>
          <label htmlFor={reasonId} className="mb-1 mt-2 block text-[12.5px] font-semibold">Why are you reporting this profile?</label>
          <select id={reasonId} value={reason} onChange={(event) => setReason(event.target.value as MemberProfileReportInputReason | '')} className="inp min-h-11 w-full" data-testid={`select-member-report-reason-${memberId}`}>
            <option value="">Choose a reason</option>
            {REASONS.map((item) => <option key={item.value} value={item.value}>{t(item.label)}</option>)}
          </select>
          <label htmlFor={detailsId} className="mb-1 mt-3 block text-[12.5px] font-semibold">Additional details <span className="font-normal text-cocoa">(optional)</span></label>
          <textarea
            id={detailsId}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={t('Share context that may help the reviewer.')}
            className="w-full rounded-[12px] border border-espresso/15 bg-card p-3 text-[13px] outline-none focus:border-rosedeep"
            data-testid={`input-member-report-details-${memberId}`}
          />
          <div className="mt-1 flex justify-between gap-2 text-[11px] text-cocoa">
            <span>{touched && !reason ? <span className="font-semibold text-destructive">Choose a reason.</span> : 'Please do not include personal or identifying information.'}</span>
            <span className="shrink-0">{details.length}/1000</span>
          </div>
          <div className="mt-2 flex gap-2 rounded-[12px] bg-sage/25 p-2.5 text-[11px] leading-relaxed" data-testid={`text-member-report-privacy-${memberId}`}>
            <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span>Your report and identity are private. Only authorized reviewers can see report details.</span>
          </div>
          {report.isError && (
            <p role="alert" className="mt-2 rounded-[12px] bg-blush p-2.5 text-[12px]" data-testid={`status-member-report-error-${memberId}`}>
              Could not send the report. {(report.error as Error)?.message || 'Please retry.'} Your details are kept.
            </p>
          )}
          {touched && reason && !valid && <p role="alert" className="mt-2 text-[12px] font-semibold text-destructive">Keep details under 1,000 characters.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn type="submit" disabled={report.isPending} className="flex-1 sm:flex-none" data-testid={`button-submit-member-report-${memberId}`}>
              {report.isPending ? 'Sending…' : 'Send report'}
            </Btn>
            <Btn type="button" variant="ghost" disabled={report.isPending} onClick={() => { setOpen(false); report.reset(); }} data-testid={`button-cancel-member-report-${memberId}`}>Cancel</Btn>
          </div>
        </form>
      )}
    </section>
    </Localized>
  );
}
