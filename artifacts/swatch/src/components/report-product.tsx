import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { useUser } from '@clerk/react';
import { Flag, ShieldCheck } from 'lucide-react';
import { useReportProduct, type ProductReportInputReason } from '@workspace/api-client-react';
import { cn } from '@/lib/utils';
import { Btn, Eyebrow } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

export const REASONS: { value: ProductReportInputReason; label: string; hint: string }[] = [
  { value: 'name', label: 'Wrong name or brand', hint: 'The title or brand does not match the actual product.' },
  { value: 'image', label: 'Wrong image', hint: 'The photo shows a different product, shade, or variant.' },
  { value: 'link', label: 'Broken or wrong link', hint: 'A retailer or source link leads somewhere else.' },
  { value: 'accidental_match', label: 'Merged with a different product', hint: 'Two distinct formulas or variants were matched as one.' },
  { value: 'other', label: 'Something else', hint: 'Anything else that is off in the shared details.' },
];

export function ReportProduct({ productId }: { productId: string }) {
  const { isSignedIn } = useUser();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ProductReportInputReason | ''>('');
  const [details, setDetails] = useState('');
  const [done, setDone] = useState(false);
  const [touched, setTouched] = useState(false);
  const report = useReportProduct();

  const trimmed = details.trim();
  const valid = !!reason && trimmed.length > 0 && trimmed.length <= 2000;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || report.isPending) return;
    report.mutate({ id: productId, data: { reason: reason as ProductReportInputReason, details: trimmed } }, {
      onSuccess: () => { setDone(true); setReason(''); setDetails(''); setTouched(false); },
    });
  };

  return (
    <Localized>
    <section className="mt-10 rounded-[18px] border border-espresso/10 bg-cream/60 p-4" data-testid="section-report-product">
      {!open && !done && (
        <button type="button" onClick={() => setOpen(true)} data-testid="button-open-report" className="flex w-full items-center gap-3 text-left">
          <Flag className="h-4 w-4 shrink-0 text-rosedeep" strokeWidth={1.7} />
          <span className="min-w-0 flex-1">
            <span className="serif block text-[16px] leading-tight">Something not right here?</span>
            <span className="text-[12px] text-cocoa">Report a wrong name, image, link, or mismatched variant.</span>
          </span>
        </button>
      )}

      {done && (
        <div role="status" data-testid="status-report-success">
          <Eyebrow className="text-rosedeep">Report received</Eyebrow>
          <p className="serif mt-1 text-[17px] leading-snug">Thank you. A reviewer will check the shared details.</p>
          <p className="mt-1 text-[12px] text-cocoa">Your shelf and reviews are not affected.</p>
          <button type="button" onClick={() => { setDone(false); setOpen(false); report.reset(); }} className="mt-3 text-[12.5px] font-semibold underline underline-offset-4" data-testid="button-report-again">Close</button>
        </div>
      )}

      {open && !done && !isSignedIn && (
        <div data-testid="status-report-signin">
          <Eyebrow>Report product details</Eyebrow>
          <p className="mt-1 text-[13.5px]">Sign in to report incorrect details. It keeps the queue free of spam.</p>
          <div className="mt-3 flex gap-2">
            <Link href="/sign-in" className="inline-flex h-10 items-center rounded-full bg-espresso px-5 text-[13.5px] font-semibold text-ivory" data-testid="link-report-signin">Sign in to report</Link>
            <Btn variant="ghost" size="md" type="button" onClick={() => setOpen(false)}>Cancel</Btn>
          </div>
        </div>
      )}

      {open && !done && isSignedIn && (
        <form onSubmit={submit} noValidate data-testid="form-report-product">
          <Eyebrow>Report product details</Eyebrow>
          <fieldset className="mt-3" disabled={report.isPending}>
            <legend className="mb-2 text-[13px] font-semibold">What is wrong?</legend>
            <div className="flex flex-col gap-2">
              {REASONS.map((r) => (
                <label key={r.value} className={cn('flex cursor-pointer items-start gap-3 rounded-[14px] border p-3 transition', reason === r.value ? 'border-rosedeep bg-blush/60' : 'border-espresso/12 bg-card')} data-testid={`option-reason-${r.value}`}>
                  <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="mt-1 accent-[#a8697a]" />
                  <span><span className="block text-[14px] font-semibold">{r.label}</span><span className="block text-[12px] text-cocoa">{r.hint}</span></span>
                </label>
              ))}
            </div>
            {touched && !reason && <p className="mt-1.5 text-[12px] font-semibold text-destructive">Choose a reason.</p>}

            <label htmlFor="report-details" className="mb-1.5 mt-4 block text-[13px] font-semibold">Details</label>
            <textarea id="report-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={4} maxLength={2000}
              placeholder={t('e.g. The image shows the matte formula, this listing is the satin one.')}
              className="w-full rounded-[14px] border border-espresso/15 bg-card p-3 text-[14px] outline-none focus:border-rosedeep" data-testid="input-report-details" />
            <div className="mt-1 flex justify-between text-[11px] text-cocoa">
              <span>{touched && !trimmed ? <span className="font-semibold text-destructive">Add a short description.</span> : 'Be specific about the formula or variant.'}</span>
              <span>{details.length}/2000</span>
            </div>
          </fieldset>

          <div className="mt-3 flex gap-2 rounded-[12px] bg-sage/25 p-3 text-[11.5px] leading-relaxed" data-testid="text-report-privacy">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} />
            <span>Do not enter personal information such as names, addresses, or contact details. Reports are private; your identity is not displayed to reviewers or other members.</span>
          </div>

          {report.isError && (
            <p role="alert" className="mt-3 rounded-[12px] bg-blush p-3 text-[12.5px] text-espresso" data-testid="status-report-error">
              Could not send the report. {(report.error as Error)?.message || 'Try again.'} Your text is kept.
            </p>
          )}

          <div className="mt-4 flex gap-2">
            <Btn type="submit" variant="solid" disabled={report.isPending} className="flex-1 sm:flex-none" data-testid="button-submit-report">
              {report.isPending ? 'Sending…' : 'Send report'}
            </Btn>
            <Btn type="button" variant="ghost" disabled={report.isPending} onClick={() => { setOpen(false); report.reset(); }} data-testid="button-cancel-report">Cancel</Btn>
          </div>
        </form>
      )}
    </section>
    </Localized>
  );
}
