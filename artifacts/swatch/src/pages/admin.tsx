import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowUpRight, CheckCircle2, Flag, Inbox, Link2, Lock, MessageSquareText, RefreshCw, ShieldAlert, UserCog } from 'lucide-react';
import { AdminReviewsSection } from '@/components/admin-reviews';
import { AdminRolesSection } from '@/components/admin-roles';
import {
  getGetAdminOverviewQueryKey, getGetAppAccessQueryKey, getListAdminFeedbackQueryKey, getListMyFeedbackQueryKey,
  useGetAdminOverview, useGetAppAccess, useListAdminFeedback, useUpdateAdminFeedback,
  type FeedbackItem, type FeedbackItemStatus, type ListAdminFeedbackStatus,
} from '@workspace/api-client-react';
import { BackBar, Btn, Chip, Empty, Eyebrow } from '@/components/kit';
import { KIND_LABEL, STATUS_LABEL, StatusPill, describeError, errorStatus, fmtDate } from '@/components/feedback-help';
import { cn } from '@/lib/utils';
import { Localized, useLanguage } from '@/lib/i18n';

type Draft = { status: FeedbackItemStatus; reply: string; baseVersion: number; conflict: boolean; error: string | null };
const FILTERS: { v: ListAdminFeedbackStatus; label: string }[] = [
  { v: 'open', label: 'Open' }, { v: 'in_progress', label: 'In progress' }, { v: 'resolved', label: 'Resolved' }, { v: 'all', label: 'All' },
];
const STATUSES: FeedbackItemStatus[] = ['open', 'in_progress', 'resolved'];

export default function AdminPage() {
  useEffect(() => { document.title = 'Admin · Swatch'; }, []);
  const access = useGetAppAccess({ query: { queryKey: getGetAppAccessQueryKey(), staleTime: 30000, refetchInterval: 30000 } });
  if (access.isPending) return <Localized><div className="pb-nav"><BackBar title="Admin" /><div className="mx-auto max-w-5xl space-y-3 p-4">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-24 rounded-2xl" />)}</div></div></Localized>;
  if (access.isError) return <Localized><div><BackBar title="Admin" /><Empty title="Could not check access." line={describeError(access.error, 'The access service did not respond.')} action={<Btn variant="line" onClick={() => void access.refetch()} data-testid="button-retry-access">Retry</Btn>} /></div></Localized>;
  if (!access.data.canAdmin) return <Localized><div><BackBar title="Admin" /><div className="flex flex-col items-center px-6 py-16 text-center"><Lock className="h-9 w-9 text-rose" strokeWidth={1.3} /><h2 className="mt-3 text-[24px]">Admins only</h2><p className="mt-2 max-w-xs text-[13.5px] text-cocoa">This account does not have admin access.</p><Link href="/feed" className="mt-5 text-sm font-semibold underline underline-offset-4" data-testid="link-back-feed">Back to Swatch</Link></div></div></Localized>;
  return <Dashboard canDevelop={access.data.canDevelop} canReview={access.data.canReview} />;
}

function Dashboard({ canDevelop, canReview }: { canDevelop: boolean; canReview: boolean }) {
  const overview = useGetAdminOverview({ query: { queryKey: getGetAdminOverviewQueryKey(), enabled: true, refetchInterval: 30000 } });
  const o = overview.data;
  return (
    <Localized>
    <div className="pb-nav">
      <BackBar title="Admin" />
      <div className="mx-auto max-w-5xl px-4 pt-4 md:px-8">
        <Eyebrow>Admin workspace</Eyebrow>
        <h1 className="mt-1 text-[34px] leading-none md:text-[44px]">Admin</h1>
        <p className="mt-2 max-w-lg text-[13.5px] text-cocoa">Live counts from the server. Replies you write here show up in the member's My submissions panel, not by email.</p>

        <section className="mt-6" aria-label="Overview">
          {overview.isPending ? <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="shimmer h-24 rounded-2xl" />)}</div>
            : overview.isError ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-blush px-4 py-3 text-[13.5px]">
                <AlertCircle className="h-5 w-5 text-destructive" /> <span className="min-w-0 flex-1">Counts unavailable. {describeError(overview.error, 'Overview request failed.')}</span>
                <Btn size="sm" variant="line" onClick={() => void overview.refetch()} data-testid="button-retry-overview">Retry</Btn>
              </div>
            ) : o && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Count label="Open feedback" n={o.openFeedback} tone="bg-butter" testId="count-open-feedback" />
                <Count label="In progress" n={o.inProgressFeedback} tone="bg-blush" testId="count-in-progress" />
                <Count label="Resolved" n={o.resolvedFeedback} tone="bg-sage/40" testId="count-resolved" />
                <Count label="Purchase links pending" n={o.pendingPurchaseLinks} tone="bg-cream" href="/purchase-link-reviews" testId="count-pending-links" />
                <Count label="Product reports open" n={o.openProductReports} tone="bg-cream" href="/product-reports" testId="count-open-reports" />
              </div>
            )}
          {overview.isError && o && <p className="mt-2 text-[12px] text-cocoa">Showing counts last checked {fmtDate(o.checkedAt)}.</p>}
        </section>

        <nav className="mt-5 rounded-2xl border border-espresso/10 bg-card p-3" aria-label="Admin workspace" data-testid="nav-admin-workspace">
          <Eyebrow className="px-1">Shared workspace</Eyebrow>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <WorkLink href="/product-reports" icon={<Flag className="h-4 w-4" />} label="Product reports" testId="link-admin-product-reports" />
            <WorkLink href="/purchase-link-reviews" icon={<Link2 className="h-4 w-4" />} label="Purchase link reviews" testId="link-admin-purchase-links" />
            <WorkLink href="/review-reports" icon={<ShieldAlert className="h-4 w-4" />} label="Spam reports" testId="link-admin-review-reports" />
            <WorkLink href="/member-reports" icon={<Flag className="h-4 w-4" />} label="Member profile reports" testId="link-admin-member-reports" />
            <WorkLink anchor="member-reviews" icon={<MessageSquareText className="h-4 w-4" />} label="All member reviews" testId="link-admin-member-reviews" />
            <WorkLink anchor="feedback-inbox" icon={<Inbox className="h-4 w-4" />} label="Feedback inbox" testId="link-admin-feedback-inbox" />
            <WorkLink anchor="member-roles" icon={<UserCog className="h-4 w-4" />} label="Member roles" testId="link-admin-member-roles" />
          </div>
          {!canReview && <p className="mt-2 px-1 text-[12px] text-cocoa">Moderation queues require reviewer access on the server.</p>}
        </nav>

        {canDevelop && (
          <section className="mt-6 rounded-2xl border border-espresso/10 bg-card p-4" aria-label="Service status" data-testid="section-service-status">
            <Eyebrow>Developer · service status</Eyebrow>
            {overview.isPending ? <div className="shimmer mt-3 h-6 w-48 rounded" />
              : overview.isError || !o ? <p className="mt-2 text-[13.5px] text-destructive" data-testid="status-service-unknown">Status unknown: the overview check failed. This is not a healthy reading.</p>
              : (
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px]">
                  <span className="inline-flex items-center gap-1.5" data-testid="status-api"><CheckCircle2 className="h-4 w-4 text-sage" /> API {o.api}</span>
                  <span className="inline-flex items-center gap-1.5" data-testid="status-database"><CheckCircle2 className="h-4 w-4 text-sage" /> Database {o.database}</span>
                  <span className="text-cocoa">Checked {fmtDate(o.checkedAt)}</span>
                  <button onClick={() => void overview.refetch()} disabled={overview.isFetching} className="inline-flex min-h-11 items-center gap-1.5 font-semibold disabled:opacity-50" data-testid="button-recheck-status"><RefreshCw className={cn('h-4 w-4', overview.isFetching && 'animate-spin')} /> Recheck</button>
                </div>
              )}
          </section>
        )}

        <AdminReviewsSection />
        <FeedbackQueue />
        <AdminRolesSection />
      </div>
    </div>
    </Localized>
  );
}

function Count({ label, n, tone, href, testId }: { label: string; n: number; tone: string; href?: string; testId: string }) {
  const { t } = useLanguage();
  const body = <><div className="serif text-[34px] leading-none">{n}</div><div className="mt-2 text-[12px] font-semibold text-cocoa">{t(label)}</div></>;
  return href
    ? <Link href={href} data-testid={testId} className={cn('block rounded-2xl p-4 paper transition hover:-translate-y-0.5', tone)}>{body}</Link>
    : <div data-testid={testId} className={cn('rounded-2xl p-4 paper', tone)}>{body}</div>;
}

function WorkLink({ href, anchor, icon, label, testId }: { href?: string; anchor?: string; icon: ReactNode; label: string; testId: string }) {
  const { t } = useLanguage();
  const cls = 'group flex min-h-11 items-center gap-2 rounded-xl bg-ivory px-3 py-2.5 text-left text-[13px] font-semibold transition hover:bg-blush/60';
  const body = <><span className="text-rosedeep">{icon}</span><span className="min-w-0 flex-1">{t(label)}</span>{href ? <ArrowUpRight className="h-4 w-4 text-cocoa" /> : <span className="text-[11px] text-cocoa">{t('On this page')}</span>}</>;
  if (href) return <Link href={href} className={cls} data-testid={testId}>{body}</Link>;
  return <button type="button" className={cls} data-testid={testId} onClick={() => document.getElementById(anchor ?? '')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{body}</button>;
}

function FeedbackQueue() {
  const [filter, setFilter] = useState<ListAdminFeedbackStatus>('open');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const params = { status: filter };
  const list = useListAdminFeedback(params, { query: { queryKey: getListAdminFeedbackQueryKey(params), enabled: true, refetchInterval: 30000 } });
  const setDraft = (id: string, d: Draft | null) => setDrafts((all) => { const n = { ...all }; if (d) n[id] = d; else delete n[id]; return n; });

  return (
    <Localized>
    <section id="feedback-inbox" className="mt-10 scroll-mt-20" aria-label="Feedback queue">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><Eyebrow>Inbox</Eyebrow><h2 className="mt-1 text-[26px] leading-none">Feedback & help</h2></div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {FILTERS.map((f) => <Chip key={f.v} active={filter === f.v} onClick={() => setFilter(f.v)} testId={`filter-feedback-${f.v}`} className="min-h-11 md:min-h-0">{f.label}</Chip>)}
        </div>
      </div>
      <p className="mt-2 text-[12px] text-cocoa">Latest 100 for this filter. Submitter identity is not shown.</p>
      <div className="mt-4">
        {list.isPending ? <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-32 rounded-2xl" />)}</div>
          : list.isError ? <Empty title="Could not load the inbox." line={describeError(list.error, 'The feedback request failed.')} action={<Btn variant="line" onClick={() => void list.refetch()} data-testid="button-retry-feedback">Retry</Btn>} />
          : list.data.length === 0 ? <Empty title="All quiet here." line={filter === 'all' ? 'No feedback has been sent yet.' : `Nothing marked ${FILTERS.find((f) => f.v === filter)?.label.toLowerCase()}.`} />
          : <ul className="space-y-3">{list.data.map((item) => <FeedbackRow key={item.id} item={item} draft={drafts[item.id]} setDraft={(d) => setDraft(item.id, d)} />)}</ul>}
      </div>
    </section>
    </Localized>
  );
}

function FeedbackRow({ item, draft, setDraft }: { item: FeedbackItem; draft?: Draft; setDraft: (d: Draft | null) => void }) {
  const qc = useQueryClient();
  const update = useUpdateAdminFeedback();
  const [saved, setSaved] = useState(false);
  const stale = !!draft && item.version !== draft.baseVersion;
  const start = () => { setSaved(false); setDraft({ status: item.status, reply: item.reply, baseVersion: item.version, conflict: false, error: null }); };

  const save = () => {
    if (!draft || update.isPending || draft.conflict) return;
    if (draft.reply.length > 5000) { setDraft({ ...draft, error: 'Reply must be 5000 characters or fewer.' }); return; }
    setDraft({ ...draft, error: null });
    update.mutate({ id: item.id, data: { status: draft.status, reply: draft.reply, version: draft.baseVersion } }, {
      onSuccess: () => {
        setDraft(null); setSaved(true);
        void qc.invalidateQueries({ queryKey: getListAdminFeedbackQueryKey() });
        void qc.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
        void qc.invalidateQueries({ queryKey: getListMyFeedbackQueryKey() });
      },
      onError: (err) => {
        if (errorStatus(err) === 409) {
          setDraft({ ...draft, conflict: true, error: 'Someone changed this request since you started. Your draft is kept. Load the latest version, review it, then save again.' });
          void qc.invalidateQueries({ queryKey: getListAdminFeedbackQueryKey() });
        } else setDraft({ ...draft, error: describeError(err, 'Update failed. Your draft is kept.') });
      },
    });
  };

  return (
    <Localized>
    <li className="rounded-2xl border border-espresso/10 bg-card p-4 md:p-5" data-testid={`card-feedback-${item.id}`}>
      <div className="flex flex-wrap items-center gap-2"><StatusPill status={item.status} /><Eyebrow>{KIND_LABEL[item.kind]}</Eyebrow><span className="ml-auto text-[11.5px] text-cocoa">{fmtDate(item.createdAt)} · v{item.version}</span></div>
      <p className="break-anywhere mt-2 text-[16px] font-semibold">{item.subject}</p>
      <p className="break-anywhere mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-cocoa">{item.message}</p>
      {item.pagePath && <p className="break-anywhere mt-2 font-mono text-[12px] text-cocoa">Page: {item.pagePath}</p>}
      {item.reply && !draft && <div className="mt-3 rounded-xl bg-blush/60 px-3 py-2.5"><Eyebrow>Current reply</Eyebrow><p className="break-anywhere mt-1 whitespace-pre-wrap text-[13.5px]">{item.reply}</p></div>}
      {saved && !draft && <p role="status" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-espresso" data-testid={`status-saved-${item.id}`}><CheckCircle2 className="h-4 w-4 text-sage" /> Saved. The member sees this in My submissions.</p>}

      {!draft ? (
        <div className="mt-3"><Btn size="sm" variant="line" className="min-h-11" onClick={start} data-testid={`button-respond-${item.id}`}>{item.reply ? 'Edit status or reply' : 'Update status or reply'}</Btn></div>
      ) : (
        <div className="mt-4 space-y-3 border-t border-espresso/10 pt-4">
          {stale && !draft.conflict && <p className="rounded-xl bg-butter px-3 py-2 text-[12.5px]" data-testid={`warning-stale-${item.id}`}>This request changed (now v{item.version}) after you started editing v{draft.baseVersion}. Saving will be rejected until you load the latest.</p>}
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Status">
            {STATUSES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={draft.status === s} onClick={() => setDraft({ ...draft, status: s })} data-testid={`radio-status-${s}-${item.id}`}
                className={cn('min-h-11 rounded-full border px-4 text-[13px] font-semibold', draft.status === s ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/15')}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
          <label className="block">
            <span className="eyebrow text-cocoa">In-app reply (leave empty to clear)</span>
            <textarea value={draft.reply} onChange={(e) => setDraft({ ...draft, reply: e.target.value })} rows={4} data-testid={`input-reply-${item.id}`}
              className="break-anywhere mt-1.5 w-full resize-y rounded-xl border border-espresso/15 bg-ivory px-3 py-2.5 text-[14px] outline-none focus:border-rose" />
            <span className={cn('block text-right text-[11.5px]', draft.reply.length > 5000 ? 'text-destructive' : 'text-cocoa')}>{draft.reply.length}/5000</span>
          </label>
          {draft.error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-blush px-3 py-2.5 text-[13px]" data-testid={`error-update-${item.id}`}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{draft.error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {(draft.conflict || stale)
              ? <Btn size="sm" className="min-h-11" onClick={() => setDraft({ ...draft, baseVersion: item.version, conflict: false, error: null })} disabled={item.version === draft.baseVersion} data-testid={`button-rebase-${item.id}`}>{item.version === draft.baseVersion ? 'Loading latest…' : `Keep my draft on v${item.version}`}</Btn>
              : <Btn size="sm" className="min-h-11" onClick={save} disabled={update.isPending} data-testid={`button-save-${item.id}`}>{update.isPending ? 'Saving…' : 'Save'}</Btn>}
            {(draft.conflict || stale) && item.version !== draft.baseVersion && <Btn size="sm" variant="line" className="min-h-11" onClick={start} data-testid={`button-load-latest-${item.id}`}>Discard draft, load v{item.version}</Btn>}
            <Btn size="sm" variant="ghost" className="min-h-11" onClick={() => setDraft(null)} disabled={update.isPending} data-testid={`button-cancel-${item.id}`}>Cancel</Btn>
          </div>
        </div>
      )}
    </li>
    </Localized>
  );
}
