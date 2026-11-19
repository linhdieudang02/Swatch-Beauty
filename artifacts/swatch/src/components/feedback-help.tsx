import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, AlertCircle, MessageSquareText } from 'lucide-react';
import {
  getGetAdminOverviewQueryKey, getListAdminFeedbackQueryKey, getListMyFeedbackQueryKey,
  useListMyFeedback, useSubmitFeedback,
  type FeedbackInputKind, type FeedbackItem, type FeedbackItemStatus,
} from '@workspace/api-client-react';
import { Btn, Chip, Eyebrow, Sheet } from '@/components/kit';
import { cn } from '@/lib/utils';

export const KIND_LABEL: Record<FeedbackInputKind, string> = { feedback: 'Feedback', bug: 'Something broke', help: 'Need help' };
export const STATUS_LABEL: Record<FeedbackItemStatus, string> = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
export const STATUS_TONE: Record<FeedbackItemStatus, string> = {
  open: 'bg-butter text-espresso', in_progress: 'bg-blush text-espresso', resolved: 'bg-sage/45 text-espresso',
};

export function errorStatus(err: unknown): number | undefined {
  return typeof err === 'object' && err && 'status' in err && typeof (err as { status: unknown }).status === 'number' ? (err as { status: number }).status : undefined;
}
export function serverMessage(err: unknown): string | undefined {
  const d = typeof err === 'object' && err && 'data' in err ? (err as { data: unknown }).data : undefined;
  return d && typeof d === 'object' && 'error' in d && typeof (d as { error: unknown }).error === 'string' ? (d as { error: string }).error : undefined;
}
export function describeError(err: unknown, fallback: string): string {
  const s = errorStatus(err);
  const msg = serverMessage(err);
  if (s === 400) return msg ? `Check the form: ${msg}` : 'Some fields were not accepted. Check them and try again.';
  if (s === 401) return 'Your session ended. Log in again to continue.';
  if (s === 403) return 'This account does not have permission for that.';
  if (s === 409) return msg ?? 'This changed on the server since you loaded it.';
  if (s === 429) return 'Too many requests just now. Wait a minute, then try again.';
  if (s === 503) return 'The service is temporarily unavailable. Your text is kept; try again shortly.';
  if (s === undefined) return 'Could not reach Swatch. Check your connection and try again.';
  return msg ?? fallback;
}

export function fmtDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function StatusPill({ status }: { status: FeedbackItemStatus }) {
  return <span className={cn('inline-flex shrink-0 items-center rounded-[4px] px-2 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.12em]', STATUS_TONE[status])}>{STATUS_LABEL[status]}</span>;
}

const KINDS: FeedbackInputKind[] = ['feedback', 'bug', 'help'];
const SUBJECT_MAX = 160;
const MESSAGE_MAX = 5000;

function newRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined') crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Keep mounted (keyed by user id) so drafts survive close; the Sheet is portaled to body to escape header stacking contexts. */
export function FeedbackHelpSheet({ open, onClose, pagePath }: { open: boolean; onClose: () => void; pagePath: string }) {
  const [tab, setTab] = useState<'new' | 'mine'>('new');
  if (typeof document === 'undefined') return null;
  return createPortal(
    <Sheet open={open} onClose={onClose} kicker="Private to the Swatch team" title="Feedback & help">
      <div className="sticky top-0 z-10 -mx-5 mb-4 flex gap-2 border-b border-espresso/10 bg-ivory px-5 pb-3 pt-1">
        <Chip active={tab === 'new'} onClick={() => setTab('new')} testId="tab-feedback-new" className="min-h-11 md:min-h-0">New request</Chip>
        <Chip active={tab === 'mine'} onClick={() => setTab('mine')} testId="tab-feedback-mine" className="min-h-11 md:min-h-0">My submissions</Chip>
      </div>
      {tab === 'new' ? <FeedbackForm pagePath={pagePath} onShowMine={() => setTab('mine')} /> : <MySubmissions open={open} />}
    </Sheet>,
    document.body,
  );
}

function FeedbackForm({ pagePath, onShowMine }: { pagePath: string; onShowMine: () => void }) {
  const qc = useQueryClient();
  const submit = useSubmitFeedback();
  const [kind, setKind] = useState<FeedbackInputKind | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [includePath, setIncludePath] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<FeedbackItem | null>(null);

  const cleanPath = pagePath.split(/[?#]/)[0] || '/';
  const problems = {
    kind: !kind ? 'Choose a category.' : null,
    subject: !subject.trim() ? 'Add a short subject.' : subject.length > SUBJECT_MAX ? `Keep the subject under ${SUBJECT_MAX} characters.` : null,
    message: !message.trim() ? 'Tell us what happened or what you need.' : message.length > MESSAGE_MAX ? `Keep the message under ${MESSAGE_MAX} characters.` : null,
  };
  const valid = !problems.kind && !problems.subject && !problems.message;

  const reset = () => {
    setKind(null); setSubject(''); setMessage(''); setIncludePath(false); setTouched(false); setError(null);
    setRequestId(newRequestId());
    submit.reset();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || !kind || submit.isPending) return;
    setError(null);
    submit.mutate(
      { data: { requestId, kind, subject: subject.trim(), message: message.trim(), ...(includePath ? { pagePath: cleanPath.slice(0, 500) } : {}) } },
      {
        onSuccess: (item) => {
          setSent(item);
          setKind(null); setSubject(''); setMessage(''); setIncludePath(false); setTouched(false);
          setRequestId(newRequestId());
          void qc.invalidateQueries({ queryKey: getListMyFeedbackQueryKey() });
          void qc.invalidateQueries({ queryKey: getListAdminFeedbackQueryKey() });
          void qc.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
        },
        onError: (err) => setError(describeError(err, 'Your request was not sent. Your text is kept; try again.')),
      },
    );
  };

  if (sent) {
    return (
      <div className="py-6 text-center" data-testid="status-feedback-sent" role="status">
        <CheckCircle2 className="mx-auto h-10 w-10 text-rosedeep" strokeWidth={1.4} />
        <h4 className="serif mt-3 text-[22px]">Sent to the Swatch team</h4>
        <p className="break-anywhere mx-auto mt-2 max-w-[340px] text-[13.5px] text-cocoa">"{sent.subject}" is saved as {STATUS_LABEL[sent.status].toLowerCase()}. Replies appear in My submissions here, not by email.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Btn variant="line" onClick={onShowMine} data-testid="button-view-submissions">View my submissions</Btn>
          <Btn onClick={() => { setSent(null); submit.reset(); }} data-testid="button-another-request">Send another</Btn>
        </div>
      </div>
    );
  }

  const fieldErr = (k: keyof typeof problems) => touched && problems[k] ? <p className="mt-1 text-[12.5px] text-destructive" data-testid={`error-${k}`}>{problems[k]}</p> : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" data-testid="form-feedback">
      <fieldset>
        <legend className="eyebrow mb-2 text-cocoa">Category</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} data-testid={`radio-kind-${k}`}
              className={cn('min-h-11 rounded-full border px-4 text-[13.5px] font-semibold transition active:scale-95', kind === k ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/15 text-espresso hover:border-espresso/40')}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        {fieldErr('kind')}
      </fieldset>
      <label className="block">
        <span className="eyebrow text-cocoa">Subject</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={SUBJECT_MAX + 20} data-testid="input-feedback-subject"
          className="mt-1.5 h-11 w-full rounded-xl border border-espresso/15 bg-card px-3 text-[14px] outline-none focus:border-rose" placeholder="Shade swatches will not save" />
        <span className={cn('mt-1 block text-right text-[11.5px]', subject.length > SUBJECT_MAX ? 'text-destructive' : 'text-cocoa')}>{subject.length}/{SUBJECT_MAX}</span>
        {fieldErr('subject')}
      </label>
      <label className="block">
        <span className="eyebrow text-cocoa">Message</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={6} data-testid="input-feedback-message"
          className="break-anywhere mt-1.5 w-full resize-y rounded-xl border border-espresso/15 bg-card px-3 py-2.5 text-[14px] leading-relaxed outline-none focus:border-rose" placeholder="What were you doing, and what did you expect?" />
        <span className={cn('mt-1 block text-right text-[11.5px]', message.length > MESSAGE_MAX ? 'text-destructive' : 'text-cocoa')}>{message.length}/{MESSAGE_MAX}</span>
        {fieldErr('message')}
      </label>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-cream px-3 py-2.5">
        <input type="checkbox" checked={includePath} onChange={(e) => setIncludePath(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#a8697a]" data-testid="checkbox-include-path" />
        <span className="min-w-0 text-[13px]">
          Include the page I was on
          <span className="break-anywhere block font-mono text-[12px] text-cocoa">{cleanPath}</span>
        </span>
      </label>
      <p className="rounded-xl border border-espresso/10 px-3 py-2.5 text-[12.5px] leading-relaxed text-cocoa" data-testid="text-privacy-note">
        Private to Swatch admins. Do not include passwords or payment details. Responses appear in My submissions here, not by automatic email.
      </p>
      {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-blush px-3 py-2.5 text-[13px] text-espresso" data-testid="error-feedback-submit"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={reset} disabled={submit.isPending || (!kind && !subject && !message)} className="min-h-11 px-1 text-[13px] font-semibold text-cocoa underline-offset-4 hover:underline disabled:opacity-40" data-testid="button-discard-feedback">Discard draft</button>
        <Btn type="submit" disabled={submit.isPending} data-testid="button-submit-feedback">{submit.isPending ? 'Sending…' : error ? 'Try again' : 'Send to Swatch'}</Btn>
      </div>
    </form>
  );
}

function MySubmissions({ open }: { open: boolean }) {
  const mine = useListMyFeedback({ query: { queryKey: getListMyFeedbackQueryKey(), enabled: open, refetchInterval: open ? 30000 : false } });
  if (mine.isPending) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-24 rounded-2xl" />)}</div>;
  if (mine.isError) return (
    <div className="py-8 text-center" role="alert">
      <p className="text-[14px]">{describeError(mine.error, 'Could not load your submissions.')}</p>
      <Btn variant="line" className="mt-4" onClick={() => void mine.refetch()} data-testid="button-retry-my-feedback">Retry</Btn>
    </div>
  );
  if (mine.data.length === 0) return (
    <div className="py-10 text-center">
      <MessageSquareText className="mx-auto h-9 w-9 text-rose" strokeWidth={1.3} />
      <p className="serif mt-3 text-[20px]">Nothing sent yet</p>
      <p className="mt-1 text-[13px] text-cocoa">Requests you send appear here with replies from the team.</p>
    </div>
  );
  return (
    <ul className="space-y-3" data-testid="list-my-feedback">
      {mine.data.map((f) => (
        <li key={f.id} className="rounded-2xl border border-espresso/10 bg-card p-4" data-testid={`card-my-feedback-${f.id}`}>
          <div className="flex flex-wrap items-center gap-2"><StatusPill status={f.status} /><Eyebrow>{KIND_LABEL[f.kind]}</Eyebrow><span className="ml-auto text-[11.5px] text-cocoa">{fmtDate(f.createdAt)}</span></div>
          <p className="break-anywhere mt-2 font-semibold">{f.subject}</p>
          <p className="break-anywhere mt-1 whitespace-pre-wrap text-[13.5px] text-cocoa">{f.message}</p>
          {f.reply ? (
            <div className="mt-3 rounded-xl bg-blush/70 px-3 py-2.5" data-testid={`text-reply-${f.id}`}>
              <Eyebrow>Reply from Swatch · {fmtDate(f.updatedAt)}</Eyebrow>
              <p className="break-anywhere mt-1 whitespace-pre-wrap text-[13.5px]">{f.reply}</p>
            </div>
          ) : <p className="mt-3 text-[12px] italic text-cocoa">No reply yet.</p>}
        </li>
      ))}
    </ul>
  );
}
