import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useUser } from '@clerk/react';
import { Flag, ShieldCheck } from 'lucide-react';
import { useReportReview, type MemberReview } from '@workspace/api-client-react';
import { cn } from '@/lib/utils';
import { Btn, Eyebrow } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

type ReportReviewProps = {
  review: Pick<MemberReview, 'id' | 'authorId'>;
  className?: string;
};

export function ReportReviewButton({ review, className }: ReportReviewProps) {
  const { isSignedIn, user } = useUser();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState('');
  const [done, setDone] = useState(false);
  const [touched, setTouched] = useState(false);
  const report = useReportReview();
  const isOwnReview = !!user?.id && user.id === review.authorId;
  const trimmed = details.trim();
  const valid = trimmed.length <= 1000;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    if (!valid || report.isPending) return;
    report.mutate(
      { id: review.id, data: trimmed ? { details: trimmed } : {} },
      { onSuccess: () => { setDone(true); setDetails(''); setTouched(false); } },
    );
  };

  if (isOwnReview) return null;

  return (
    <Localized>
    <section className={cn('rounded-[16px] border border-espresso/10 bg-cream/55 p-3.5', className)} data-testid={`section-report-review-${review.id}`}>
      {!open && !done && (
        <button type="button" onClick={() => setOpen(true)} data-testid={`button-open-review-report-${review.id}`} className="flex min-h-11 w-full items-center gap-3 text-left">
          <Flag className="h-4 w-4 shrink-0 text-rosedeep" strokeWidth={1.7} />
          <span className="min-w-0 flex-1">
            <span className="serif block text-[16px] leading-tight">Something feel off?</span>
            <span className="block text-[12px] text-cocoa">Privately flag this review for our team.</span>
          </span>
        </button>
      )}

      {done && (
        <div role="status" data-testid={`status-review-report-success-${review.id}`}>
          <Eyebrow className="text-rosedeep">Report received</Eyebrow>
          <p className="serif mt-1 text-[17px] leading-snug">Thanks for looking out for the community.</p>
          <p className="mt-1 text-[12px] text-cocoa">Your report is private. The reviewer will not see who sent it.</p>
          <button type="button" onClick={() => { setDone(false); setOpen(false); report.reset(); }} className="mt-3 min-h-11 text-[12.5px] font-semibold underline underline-offset-4" data-testid={`button-close-review-report-${review.id}`}>Close</button>
        </div>
      )}

      {open && !done && !isSignedIn && (
        <div data-testid={`status-review-report-signin-${review.id}`}>
          <Eyebrow>Report this review</Eyebrow>
          <p className="mt-1 text-[13.5px]">Sign in to send a private report to the Swatch review team.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/sign-in" className="inline-flex min-h-11 items-center rounded-full bg-espresso px-5 text-[13.5px] font-semibold text-ivory" data-testid={`link-review-report-signin-${review.id}`}>Sign in to report</Link>
            <Btn variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Btn>
          </div>
        </div>
      )}

      {open && !done && isSignedIn && (
        <form onSubmit={submit} noValidate data-testid={`form-report-review-${review.id}`}>
          <Eyebrow>Report this review</Eyebrow>
          <label htmlFor={`review-report-details-${review.id}`} className="mb-1.5 mt-3 block text-[13px] font-semibold">What should we know? <span className="font-normal text-cocoa">(optional)</span></label>
          <textarea
            id={`review-report-details-${review.id}`}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={t('Share a little context that may help our team assess the review.')}
            className="w-full rounded-[14px] border border-espresso/15 bg-card p-3 text-[14px] outline-none focus:border-rosedeep"
            data-testid={`input-review-report-details-${review.id}`}
          />
          <div className="mt-1 flex justify-between gap-2 text-[11px] text-cocoa">
            <span>{touched && !valid ? <span className="font-semibold text-destructive">Keep your note under 1,000 characters.</span> : 'Please avoid personal or identifying information.'}</span>
            <span className="shrink-0">{details.length}/1000</span>
          </div>

          <div className="mt-3 flex gap-2 rounded-[12px] bg-sage/25 p-3 text-[11.5px] leading-relaxed" data-testid={`text-review-report-privacy-${review.id}`}>
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span>Your report is private. The review author will not see your identity or report details. Only you and authorized reviewers can access report details.</span>
          </div>

          {report.isError && (
            <p role="alert" className="mt-3 rounded-[12px] bg-blush p-3 text-[12.5px] text-espresso" data-testid={`status-review-report-error-${review.id}`}>
              Could not send the report. {(report.error as Error)?.message || 'Try again.'} Your text is kept.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Btn type="submit" variant="solid" disabled={report.isPending} className="flex-1 sm:flex-none" data-testid={`button-submit-review-report-${review.id}`}>
              {report.isPending ? 'Sending…' : 'Send private report'}
            </Btn>
            <Btn type="button" variant="ghost" disabled={report.isPending} onClick={() => { setOpen(false); report.reset(); }} data-testid={`button-cancel-review-report-${review.id}`}>Cancel</Btn>
          </div>
        </form>
      )}
    </section>
    </Localized>
  );
}

export default ReportReviewButton;
