import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import {
  getGetAppAccessQueryKey, getListAdminRoleHistoryQueryKey, getListAdminRoleMembersQueryKey,
  useListAdminRoleHistory, useListAdminRoleMembers, useUpdateAdminMemberRole,
  type RoleAuditEntry, type RoleMember,
} from '@workspace/api-client-react';
import { Btn, Empty, Eyebrow } from '@/components/kit';
import { describeError, errorStatus, fmtDate } from '@/components/feedback-help';
import { cn } from '@/lib/utils';
import { Localized } from '@/lib/i18n';

type EditableRole = 'admin' | 'catalog_reviewer';
const EDITABLE: EditableRole[] = ['admin', 'catalog_reviewer'];
const ROLE_LABEL: Record<string, string> = { admin: 'Admin', catalog_reviewer: 'Catalog reviewer', developer: 'Developer' };
const roleLabel = (r: string) => ROLE_LABEL[r] ?? r;
const HISTORY_PAGE = 25;

type Pending = { member: RoleMember; role: EditableRole; grant: boolean; reason: string; error: string | null; conflict: boolean };
type Outcome = { tone: 'ok' | 'error'; text: string } | null;

function RolePills({ roles, testId }: { roles: string[]; testId: string }) {
  if (roles.length === 0) return <span className="text-[12px] italic text-cocoa" data-testid={testId}>Member, no extra roles</span>;
  return (
    <span className="inline-flex flex-wrap gap-1" data-testid={testId}>
      {roles.map((r) => (
        <span key={r} className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider',
          r === 'admin' ? 'bg-espresso text-ivory' : r === 'catalog_reviewer' ? 'bg-sage/40 text-espresso' : 'bg-butter text-espresso')}>{roleLabel(r)}</span>
      ))}
    </span>
  );
}

export function AdminRolesSection() {
  const qc = useQueryClient();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [offsets, setOffsets] = useState<number[]>([0]);
  const offset = offsets[offsets.length - 1];
  const params = { query: query || undefined, offset };
  const list = useListAdminRoleMembers(params, { query: { queryKey: getListAdminRoleMembersQueryKey(params), refetchInterval: 30000 } });
  const update = useUpdateAdminMemberRole();
  const [pending, setPending] = useState<Pending | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const actorId = list.data?.actorId;
  const members = list.data?.members ?? [];

  useEffect(() => { if (pending && !pending.conflict) reasonRef.current?.focus(); }, [pending?.member.id, pending?.role, pending?.grant]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the pending member's view current after refetches so stale checks use fresh roles.
  const live = pending ? members.find((m) => m.id === pending.member.id) : undefined;
  const changed = !!pending && !!live && live.roles.join('|') !== pending.member.roles.join('|');

  const search = (e: FormEvent) => { e.preventDefault(); setQuery(input.trim()); setOffsets([0]); };
  const refreshAll = () => Promise.all([
    qc.invalidateQueries({ queryKey: getListAdminRoleMembersQueryKey() }),
    qc.invalidateQueries({ queryKey: getListAdminRoleHistoryQueryKey() }),
    qc.invalidateQueries({ queryKey: getGetAppAccessQueryKey() }),
  ]);

  const start = (member: RoleMember, role: EditableRole, grant: boolean) => { setOutcome(null); setPending({ member, role, grant, reason: '', error: null, conflict: false }); };
  const reload = () => {
    if (!pending || !live) return;
    // A stale grant must never silently turn into a revoke (or vice versa).
    if (live.roles.includes(pending.role) === pending.grant) {
      setPending(null);
      setOutcome({ tone: 'ok', text: `${live.name}'s latest roles already match this request. No additional change was made.` });
      return;
    }
    setPending({ ...pending, member: live, conflict: false, error: null });
  };

  const confirm = (e: FormEvent) => {
    e.preventDefault();
    if (!pending || update.isPending) return;
    const reason = pending.reason.trim();
    if (!reason) { setPending({ ...pending, error: 'A reason is required. It is saved in the audit history.' }); return; }
    if (reason.length > 1000) { setPending({ ...pending, error: 'Reason must be 1000 characters or fewer.' }); return; }
    if (pending.grant && pending.member.id === actorId) { setPending({ ...pending, error: 'You cannot grant roles to yourself.' }); return; }
    const p = pending;
    update.mutate({ id: p.member.id, data: { role: p.role, grant: p.grant, expectedRoles: p.member.roles, reason, confirmed: true } }, {
      onSuccess: (m) => {
        setPending(null);
        const self = m.id === actorId;
        setOutcome({ tone: 'ok', text: `${p.grant ? 'Granted' : 'Revoked'} ${roleLabel(p.role)} ${p.grant ? 'to' : 'from'} ${m.name}. Roles now: ${m.roles.length ? m.roles.map(roleLabel).join(', ') : 'none'}.${self && !p.grant ? ' Your own access is being rechecked.' : ''}` });
        void refreshAll();
      },
      onError: (err) => {
        const s = errorStatus(err);
        const msg = s === 409
          ? describeError(err, 'This member\u2019s roles changed, or this would remove the last admin. The list has been refreshed; review it and try again.')
          : describeError(err, 'Role change failed. Your reason is kept.');
        setPending({ ...p, conflict: s === 409, error: msg });
        setOutcome({ tone: 'error', text: msg });
        void refreshAll();
      },
    });
  };

  return (
    <Localized>
    <section id="member-roles" className="mt-10 scroll-mt-20" aria-label="Member roles" data-testid="section-admin-roles">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><Eyebrow>Team</Eyebrow><h2 className="mt-1 text-[26px] leading-none">Member roles</h2></div>
        <button onClick={() => void list.refetch()} disabled={list.isFetching} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold disabled:opacity-50" data-testid="button-refresh-roles">
          <RefreshCw className={cn('h-4 w-4', list.isFetching && 'animate-spin')} /> Refresh
        </button>
      </div>
      <p className="mt-2 max-w-2xl text-[12px] text-cocoa">Verified registered members only. Grant or revoke Admin and Catalog reviewer with a recorded reason. The Developer role is set on the server and cannot be edited here. You cannot grant roles to yourself, and the last admin cannot be removed.</p>

      <form onSubmit={search} role="search" className="mt-3 flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search members by name, email or id</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cocoa" aria-hidden />
          <input type="search" value={input} onChange={(e) => setInput(e.target.value)} maxLength={200} placeholder="Name, email or member id" data-testid="input-role-search"
            className="min-h-11 w-full rounded-xl border border-espresso/15 bg-ivory pl-9 pr-3 text-[14px] outline-none focus:border-rose" />
        </label>
        <Btn size="sm" className="min-h-11" type="submit" data-testid="button-role-search">Search</Btn>
        {query && <Btn size="sm" variant="ghost" className="min-h-11" type="button" onClick={() => { setInput(''); setQuery(''); setOffsets([0]); }} data-testid="button-role-clear">Clear</Btn>}
      </form>

      <div aria-live="polite">
        {outcome && (
          <p role={outcome.tone === 'error' ? 'alert' : 'status'} className={cn('mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[13px]', outcome.tone === 'ok' ? 'bg-sage/30' : 'bg-blush')} data-testid="status-role-outcome">
            {outcome.tone === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-espresso" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}{outcome.text}
          </p>
        )}
      </div>

      <div className="mt-3">
        {list.isPending ? <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-20 rounded-2xl" />)}</div>
          : list.isError ? <Empty title="Could not load members." line={describeError(list.error, 'The roles request failed.')} action={<Btn variant="line" onClick={() => void list.refetch()} data-testid="button-retry-roles">Retry</Btn>} />
          : members.length === 0 ? <Empty title="No members found." line={query ? `Nobody matches "${query}".` : offset > 0 ? 'You reached the end. Go back a page.' : 'No verified members yet.'} />
          : (
            <ul className="divide-y divide-espresso/10 overflow-hidden rounded-2xl border border-espresso/10 bg-card">
              {members.map((m) => {
                const isSelf = m.id === actorId;
                const editing = pending?.member.id === m.id;
                return (
                  <li key={m.id} className="p-4 md:px-5" data-testid={`row-role-member-${m.id}`}>
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                      <div className="min-w-0 flex-1">
                        <p className="break-anywhere text-[14px] font-semibold" data-testid={`text-member-name-${m.id}`}>{m.name}{isSelf && <span className="ml-2 rounded-full bg-blush px-2 py-0.5 text-[11px] font-bold">You</span>}</p>
                        <p className="break-anywhere text-[12.5px] text-cocoa" data-testid={`text-member-email-${m.id}`}>{m.email}</p>
                        <p className="break-anywhere font-mono text-[11px] text-cocoa">{m.id}</p>
                      </div>
                      <RolePills roles={m.roles} testId={`text-member-roles-${m.id}`} />
                    </div>
                    {m.roles.includes('developer') && <p className="mt-2 text-[11.5px] text-cocoa">Developer is managed on the server and is not editable here.</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {EDITABLE.map((r) => {
                        const has = m.roles.includes(r);
                        const blocked = !has && isSelf;
                        return (
                          <Btn key={r} size="sm" variant="line" className="min-h-11" disabled={blocked || update.isPending}
                            title={blocked ? 'You cannot grant roles to yourself' : undefined}
                            aria-label={`${has ? 'Revoke' : 'Grant'} ${roleLabel(r)} ${has ? 'from' : 'to'} ${m.name}`}
                            onClick={() => start(m, r, !has)} data-testid={`button-${has ? 'revoke' : 'grant'}-${r}-${m.id}`}>
                            {has ? 'Revoke' : 'Grant'} {roleLabel(r)}
                          </Btn>
                        );
                      })}
                    </div>
                    {isSelf && <p className="mt-1 text-[11.5px] text-cocoa">Self grants are blocked. Revoking your own Admin role closes this page unless you also have Developer access.</p>}

                    {editing && pending && (
                      <form onSubmit={confirm} className="mt-3 space-y-2.5 rounded-xl border border-espresso/10 bg-ivory p-3" aria-label="Confirm role change" data-testid={`form-role-change-${m.id}`}>
                        <Eyebrow>{pending.grant ? 'Grant' : 'Revoke'} {roleLabel(pending.role)}</Eyebrow>
                        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                          <RolePills roles={pending.member.roles} testId={`text-before-roles-${m.id}`} />
                          <ArrowRight className="h-4 w-4 text-cocoa" aria-label="becomes" />
                          <RolePills roles={pending.grant ? [...pending.member.roles, pending.role] : pending.member.roles.filter((x) => x !== pending.role)} testId={`text-after-roles-${m.id}`} />
                        </div>
                        {changed && <p className="rounded-lg bg-butter px-3 py-2 text-[12.5px]" data-testid={`warning-roles-changed-${m.id}`}>This member's roles changed since you started. Reload the latest before confirming.</p>}
                        <label className="block">
                          <span className="eyebrow text-cocoa">Reason (required, saved in audit history)</span>
                          <textarea ref={reasonRef} value={pending.reason} rows={2} disabled={update.isPending} required aria-required
                            onChange={(e) => setPending({ ...pending, reason: e.target.value, error: null })} data-testid={`input-role-reason-${m.id}`}
                            className="break-anywhere mt-1.5 w-full resize-y rounded-xl border border-espresso/15 bg-card px-3 py-2 text-[14px] outline-none focus:border-rose" />
                          <span className={cn('block text-right text-[11.5px]', pending.reason.length > 1000 ? 'text-destructive' : 'text-cocoa')}>{pending.reason.length}/1000</span>
                        </label>
                        {pending.error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-blush px-3 py-2 text-[13px]" data-testid={`error-role-${m.id}`}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{pending.error}</p>}
                        <p className="text-[12.5px]">{pending.grant ? `${m.name} will gain ${roleLabel(pending.role)} access immediately.` : `${m.name} will lose ${roleLabel(pending.role)} access immediately.`}</p>
                        <div className="flex flex-wrap gap-2">
                          {changed || pending.conflict
                            ? <Btn size="sm" type="button" className="min-h-11" onClick={reload} disabled={list.isFetching || !live} data-testid={`button-reload-role-${m.id}`}>{list.isFetching ? 'Refreshing…' : 'Review latest, keep reason'}</Btn>
                            : <Btn size="sm" type="submit" className="min-h-11" disabled={update.isPending || !pending.reason.trim()} data-testid={`button-confirm-role-${m.id}`}>
                                <ShieldCheck className="h-4 w-4" /> {update.isPending ? 'Saving…' : `Confirm ${pending.grant ? 'grant' : 'revoke'}`}
                              </Btn>}
                          <Btn size="sm" type="button" variant="ghost" className="min-h-11" onClick={() => setPending(null)} disabled={update.isPending} data-testid={`button-cancel-role-${m.id}`}>Cancel</Btn>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn size="sm" variant="line" className="min-h-11" disabled={offsets.length === 1 || list.isFetching} onClick={() => setOffsets(offsets.slice(0, -1))} data-testid="button-roles-prev"><ChevronLeft className="h-4 w-4" /> Previous</Btn>
        <span className="px-1 text-[12.5px] font-semibold text-cocoa" data-testid="text-roles-page">Page {offsets.length}</span>
        <Btn size="sm" variant="line" className="min-h-11" disabled={!list.data?.hasMore || list.isFetching} onClick={() => setOffsets([...offsets, offset + members.length])} data-testid="button-roles-next">Next <ChevronRight className="h-4 w-4" /></Btn>
      </div>

      <RoleHistory />
    </section>
    </Localized>
  );
}

function RoleHistory() {
  const [offset, setOffset] = useState(0);
  const params = { offset };
  const list = useListAdminRoleHistory(params, { query: { queryKey: getListAdminRoleHistoryQueryKey(params), refetchInterval: 30000 } });
  const rows = list.data ?? [];
  return (
    <div className="mt-8" data-testid="section-role-history">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><Eyebrow>Audit</Eyebrow><h3 className="mt-1 text-[20px] leading-none">Role history</h3></div>
        <button onClick={() => void list.refetch()} disabled={list.isFetching} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold disabled:opacity-50" data-testid="button-refresh-role-history">
          <RefreshCw className={cn('h-4 w-4', list.isFetching && 'animate-spin')} /> Refresh
        </button>
      </div>
      <div className="mt-3">
        {list.isPending ? <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="shimmer h-20 rounded-2xl" />)}</div>
          : list.isError ? <Empty title="Could not load role history." line={describeError(list.error, 'The history request failed.')} action={<Btn variant="line" onClick={() => void list.refetch()} data-testid="button-retry-role-history">Retry</Btn>} />
          : rows.length === 0 ? <Empty title="No role changes yet." line={offset > 0 ? 'You reached the end. Go back a page.' : 'Every grant and revoke will be recorded here.'} />
          : <ol className="divide-y divide-espresso/10 overflow-hidden rounded-2xl border border-espresso/10 bg-card">{rows.map((e) => <HistoryRow key={e.id} e={e} />)}</ol>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn size="sm" variant="line" className="min-h-11" disabled={offset === 0 || list.isFetching} onClick={() => setOffset(Math.max(0, offset - HISTORY_PAGE))} data-testid="button-role-history-prev"><ChevronLeft className="h-4 w-4" /> Previous</Btn>
        <span className="px-1 text-[12.5px] font-semibold text-cocoa" data-testid="text-role-history-page">Page {Math.floor(offset / HISTORY_PAGE) + 1}</span>
        <Btn size="sm" variant="line" className="min-h-11" disabled={rows.length < HISTORY_PAGE || list.isFetching} onClick={() => setOffset(offset + HISTORY_PAGE)} data-testid="button-role-history-next">Next <ChevronRight className="h-4 w-4" /></Btn>
      </div>
    </div>
  );
}

function HistoryRow({ e }: { e: RoleAuditEntry }) {
  return (
    <li className="p-4 md:px-5" data-testid={`row-role-history-${e.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider', e.grant ? 'bg-sage/40' : 'bg-blush')} data-testid={`text-history-action-${e.id}`}>{e.grant ? 'Granted' : 'Revoked'} {roleLabel(e.role)}</span>
        <time className="ml-auto text-[11.5px] text-cocoa" dateTime={e.createdAt}>{fmtDate(e.createdAt)}</time>
      </div>
      <p className="break-anywhere mt-1.5 text-[13px]">
        <span className="font-semibold" data-testid={`text-history-actor-${e.id}`}>{e.actorName}</span> <span className="font-mono text-[11px] text-cocoa">{e.actorId}</span>
        <span className="text-cocoa"> {e.grant ? 'to' : 'from'} </span>
        <span className="font-semibold" data-testid={`text-history-target-${e.id}`}>{e.targetName}</span> <span className="font-mono text-[11px] text-cocoa">{e.targetId}</span>
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <span className="sr-only">Before:</span><RolePills roles={e.beforeRoles} testId={`text-history-before-${e.id}`} />
        <ArrowRight className="h-4 w-4 text-cocoa" aria-hidden /><span className="sr-only">After:</span>
        <RolePills roles={e.afterRoles} testId={`text-history-after-${e.id}`} />
      </div>
      <p className="break-anywhere mt-2 rounded-lg bg-cream px-2.5 py-1.5 text-[12.5px]" data-testid={`text-history-reason-${e.id}`}><span className="font-semibold">Reason:</span> {e.reason}</p>
    </li>
  );
}
