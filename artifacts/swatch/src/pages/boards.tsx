import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { motion } from 'framer-motion';
import { ImagePlus, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useGetEntry, getGetEntryQueryKey } from '@workspace/api-client-react';
import { PrivacyBadge, PrivacySelector, SaveError } from '@/components/privacy';
import { DEFAULT_VISIBILITY, entryErrorMessage } from '@/lib/entries';
import { cn } from '@/lib/utils';
import { AESTHETIC_NAMES, ME_ID, img, type Board, type Pin, type Visibility } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Avatar, BackBar, BoardCard, Btn, Chip, Empty, Eyebrow, Img, Masonry, PinCard, timeAgo, fileToDataUrl, useUI } from '@/components/kit';
import { PinDetail } from './profile';
import { Localized, useLanguage } from '@/lib/i18n';

export default function BoardsPage() {
  const { boards, following } = useStore();
  const [, nav] = useLocation();
  const mine = boards.filter((b) => b.ownerId === ME_ID);
  const circle = boards.filter((b) => following.includes(b.ownerId));
  return (
    <Localized>
    <div className="px-5 pt-5 md:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Eyebrow>Moodboards</Eyebrow>
          <h1 className="mt-1 text-[34px] font-light leading-none min-[380px]:text-[40px] md:text-[52px]">Your <em>boards</em></h1>
        </div>
        <Btn size="sm" onClick={() => nav('/boards/new')} data-testid="button-new-board"><Plus className="h-3.5 w-3.5" /> New</Btn>
      </div>
      <div className="mt-6">
        {mine.length === 0 ? (
          <Empty title="A blank canvas for your beauty era." line="Make your first board and start pinning." img={img('m-peony')} action={<Btn onClick={() => nav('/boards/new')}>Create a board</Btn>} />
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-7 lg:grid-cols-3">
            <Link href="/boards/new" className="flex aspect-[4/3.4] flex-col items-center justify-center gap-2 rounded-[16px] border border-dashed border-espresso/25 bg-blush/30 text-cocoa transition hover:bg-blush/50" data-testid="link-new-board-tile">
              <Plus className="h-6 w-6" strokeWidth={1.4} />
              <span className="serif text-[16px] italic">Start a new board</span>
            </Link>
            {mine.map((b, i) => <motion.div key={b.id} className="relative" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}><BoardCard board={b} /><PrivacyBadge value={b.visibility ?? DEFAULT_VISIBILITY} className="pointer-events-none absolute left-2 top-2 shadow-sm" testId={`badge-board-visibility-${b.id}`} /></motion.div>)}
          </div>
        )}
      </div>
      {circle.length > 0 && (
        <section className="mt-14">
          <Eyebrow>From your circle</Eyebrow>
          <h2 className="mb-4 mt-1 text-[26px] leading-none">Boards to steal from</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-7 lg:grid-cols-3">{circle.map((b) => <BoardCard key={b.id} board={b} />)}</div>
        </section>
      )}
    </div>
    </Localized>
  );
}

export function BoardDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { boards, isLocalEntry } = useStore();
  const own = boards.find((x) => x.id === id && x.ownerId === ME_ID);
  // Demo and local drafts render from memory; every other board is fetched so access is decided by the server.
  if (isLocalEntry(id)) {
    const local = boards.find((x) => x.id === id);
    if (local) return <BoardDetail b={local} />;
  }
  if (own) return <BoardDetail b={own} />;
  return <ServerBoardDetail id={id} />;
}

function ServerBoardDetail({ id }: { id: string }) {
  const { fromEntry } = useStore();
  const q = useGetEntry(id, { query: { queryKey: getGetEntryQueryKey(id), retry: (n, err) => n < 1 && ![403, 404].includes((err as { status?: number })?.status ?? 0), refetchOnMount: 'always' } });
  if (q.isPending) return <Localized><div><BackBar /><div className="px-5 pt-6" data-testid="status-board-loading"><div className="shimmer mx-auto h-10 w-2/3 rounded" /><div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3">{[1, 2, 3, 4, 5, 6].map(i => <div key={i} className="shimmer aspect-[3/4] rounded-[14px]" />)}</div></div></div></Localized>;
  if (q.isError || !q.data || q.data.kind !== 'board') {
    const status = (q.error as { status?: number } | null)?.status;
    const gone = !q.isError || status === 403 || status === 404;
    return <Localized><div><BackBar /><Empty title={gone ? 'This board is private or was cleared away.' : 'This board could not load.'} line={gone ? undefined : entryErrorMessage(q.error)}
      action={gone ? undefined : <Btn size="sm" onClick={() => void q.refetch()} data-testid="button-retry-board"><RefreshCw className="h-3.5 w-3.5" /> Retry</Btn>} /></div></Localized>;
  }
  return <BoardDetail b={fromEntry.board(q.data)} />;
}

function BoardDetail({ b }: { b: Board }) {
  const { userMap, actions } = useStore();
  const ui = useUI();
  const { t } = useLanguage();
  const [openPin, setOpenPin] = useState<Pin | null>(null);
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const removePin = async (pinId: string) => {
    setBusy(true); setError('');
    try { await actions.removePin(b.id, pinId); ui.toast('Pin removed'); }
    catch (err) { setError(entryErrorMessage(err, 'Could not remove that pin. Try again.')); throw err; }
    finally { setBusy(false); }
  };
  const owner = userMap[b.ownerId];
  const isMine = b.ownerId === ME_ID;
  return (
    <Localized>
    <div>
      <BackBar right={isMine ? (
        <>
          <Btn size="sm" variant={edit ? 'solid' : 'line'} onClick={() => setEdit((e) => !e)} data-testid="button-toggle-edit-pins">{edit ? 'Done' : 'Edit pins'}</Btn>
          <Link href={`/board/${b.id}/edit`} aria-label={t('Edit board details')} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-espresso/5" data-testid="link-edit-board"><Pencil className="h-4 w-4" /></Link>
        </>
      ) : undefined} />
      <header className="px-5 pb-6 pt-4 text-center">
        <div className="flex flex-wrap justify-center gap-1.5">{isMine && <PrivacyBadge value={b.visibility ?? DEFAULT_VISIBILITY} testId="badge-board-visibility" />}{b.tags.map((t) => <span key={t} className="eyebrow rounded-[4px] bg-blush px-2 py-1 text-espresso">{t}</span>)}</div>
        <h1 className="mx-auto mt-3 max-w-[560px] break-anywhere text-[34px] font-light leading-[0.98] min-[380px]:text-[42px] md:text-[56px]">{b.title}</h1>
        {b.desc && <p className="serif mx-auto mt-3 max-w-[440px] text-[17px] italic text-cocoa">{b.desc}</p>}
        {owner && (
          <Link href={isMine ? '/profile' : `/u/${owner.id}`} className="mt-4 inline-flex items-center gap-2 text-[13px]" data-testid="link-board-owner">
            <Avatar user={owner} size={24} /> <span>by <b>@{owner.handle}</b> &middot; {b.pins.length} pins &middot; {timeAgo(b.createdAt)}</span>
          </Link>
        )}
        <div className="mx-auto max-w-[440px]"><SaveError message={error} /></div>
        {isMine && (
          <div className="mt-5 flex justify-center">
            <Btn onClick={() => ui.open({ t: 'addPin', boardId: b.id })} data-testid="button-add-pin"><Plus className="h-4 w-4" /> Add a pin</Btn>
          </div>
        )}
      </header>
      <div className="px-4">
        {b.pins.length === 0 ? (
          <Empty title="A blank canvas for your beauty era." line="Drop a social or shopping link, or add a photo, product, look, or note." img={b.cover} action={isMine ? <Btn size="sm" onClick={() => ui.open({ t: 'addPin', boardId: b.id })}>Add the first pin</Btn> : undefined} />
        ) : (
          <Masonry>
            {b.pins.map((p) => (
              <PinCard key={p.id} pin={p} onOpen={() => !edit && setOpenPin(p)} overlay={edit ? (
                 <button disabled={busy} onClick={() => void removePin(p.id).catch(() => undefined)} aria-label={t('Remove pin')} className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-ivory text-destructive shadow" data-testid={`button-remove-pin-${p.id}`}><X className="h-4 w-4" /></button>
              ) : undefined} />
            ))}
          </Masonry>
        )}
      </div>
      <PinDetail pin={openPin} onClose={() => setOpenPin(null)} onRemove={isMine && openPin ? () => removePin(openPin.id) : undefined}
        onVisibility={isMine && openPin ? (v) => actions.updateBoardPin(b.id, openPin.id, { visibility: v }) : undefined} />
    </div>
    </Localized>
  );
}

const COVERS = ['m-vanity', 'm-flatlay', 'm-pinkflat', 'm-peony', 'm-softpink', 'm-berry', 'm-glass', 'm-douyin', 'm-vintage', 'm-graphic', 'm-bronze', 'm-swatches'].map(img);

export function BoardFormPage() {
  const { id } = useParams<{ id?: string }>();
  const { boards, actions } = useStore();
  const ui = useUI();
  const { t } = useLanguage();
  const [, nav] = useLocation();
  const existing = id ? boards.find((b) => b.id === id && b.ownerId === ME_ID) : undefined;
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [cover, setCover] = useState(COVERS[0]);
  const [tags, setTags] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<Visibility>(DEFAULT_VISIBILITY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const init = useRef<string | null>(null);
  useEffect(() => {
    if (existing && init.current !== existing.id) {
      init.current = existing.id;
      setTitle(existing.title); setDesc(existing.desc); setCover(existing.cover); setTags(existing.tags); setVisibility(existing.visibility ?? DEFAULT_VISIBILITY);
    }
  }, [existing]);

  const submit = async (addLink = false) => {
    if (!title.trim() || saving) return;
    setSaving(true); setError('');
    try {
      if (existing) {
        await actions.updateBoard(existing.id, { title: title.trim(), desc: desc.trim(), cover, tags, visibility });
        ui.toast('Board updated');
        nav(`/board/${existing.id}`);
      } else {
        const b = await actions.createBoard({ title: title.trim(), desc: desc.trim(), cover, tags: [], visibility });
        ui.toast('Board created', 'Now fill it with pretty things');
        nav(`/board/${b.id}`);
        if (addLink) ui.open({ t: 'addPin', boardId: b.id, startWithLink: true });
      }
    } catch (err) {
      setError(entryErrorMessage(err, 'Could not save this board. Your draft is still here.'));
    } finally { setSaving(false); }
  };
  const remove = async () => {
    if (!existing || !confirm(`Delete "${existing.title}"? This cannot be undone.`)) return;
    setSaving(true); setError('');
    try { await actions.deleteBoard(existing.id); ui.toast('Board deleted'); nav('/boards'); }
    catch (err) { setError(entryErrorMessage(err, 'Could not delete this board. Try again.')); setSaving(false); }
  };

  return (
    <Localized>
    <div>
      <BackBar title={existing ? 'Edit board' : 'New board'} right={<Btn size="sm" disabled={!title.trim() || saving} onClick={() => void submit()} data-testid="button-submit-board">{saving ? 'Saving…' : existing ? 'Save' : 'Create'}</Btn>} />
      <div className="mx-auto max-w-[620px] px-5 pb-10 pt-4">
        <div className="relative overflow-hidden rounded-[22px]">
          <Img src={cover} alt="Cover" ratio={0.62} />
          <div className="absolute inset-0 bg-gradient-to-t from-espresso/70 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
            <div className="eyebrow text-butter">{existing ? tags.join(' \u00b7 ') || 'Moodboard' : 'Moodboard'}</div>
            <div className="serif break-anywhere text-[28px] leading-none min-[380px]:text-[32px]">{title || 'Untitled board'}</div>
          </div>
        </div>

        <Eyebrow className="mb-1.5 mt-6">1 &middot; Board name</Eyebrow>
        <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 40))} placeholder="Pink Blush Era" className="serif h-14 w-full border-b border-espresso/20 bg-transparent text-[26px] outline-none placeholder:text-espresso/25 focus:border-rose" data-testid="input-board-title" />
        <Eyebrow className="mb-1.5 mt-6">2 &middot; Description</Eyebrow>
        <textarea value={desc} onChange={(e) => setDesc(e.target.value.slice(0, 140))} rows={2} placeholder={t('What is this board about?')} className="w-full resize-none rounded-[14px] border border-espresso/12 bg-card p-3 text-[14px] outline-none focus:border-rose" data-testid="input-board-desc" />
        <Eyebrow className="mb-2 mt-6">3 &middot; Cover image</Eyebrow>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        <button onClick={() => fileRef.current?.click()} className="flex aspect-square items-center justify-center rounded-[12px] border border-dashed border-espresso/25" aria-label={t('Upload cover photo')} data-testid="button-upload-cover"><ImagePlus className="h-5 w-5 text-cocoa" /></button>
          {(cover.startsWith('data:') ? [cover, ...COVERS] : COVERS).map((c) => (
            <button key={c.slice(-40)} onClick={() => setCover(c)} className={cn('overflow-hidden rounded-[12px] ring-offset-2 ring-offset-ivory transition', cover === c && 'ring-2 ring-espresso')} data-testid="button-cover-option">
              <Img src={c} alt="" ratio={1} />
            </button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="input-cover-file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCover(await fileToDataUrl(f)); }} />
        {existing && <>
          <Eyebrow className="mb-2 mt-6">4 &middot; Aesthetic tags</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {AESTHETIC_NAMES.map((t) => <Chip key={t} active={tags.includes(t)} onClick={() => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))} testId={`chip-board-tag-${t}`}>{t}</Chip>)}
          </div>
        </>}
        <Eyebrow className="mb-2 mt-6">Who can see this board</Eyebrow>
        <PrivacySelector value={visibility} onChange={setVisibility} disabled={saving} testId="board-privacy" />
        <p className="mt-2 text-[12px] text-cocoa">Pins inside are only seen by people who can see this board.</p>
        <SaveError message={error} onRetry={() => void submit()} testId="status-board-save-error" />
        <Btn className="mt-6 w-full" disabled={!title.trim() || saving} onClick={() => void submit()} data-testid="button-submit-board-bottom">{saving ? 'Saving…' : existing ? 'Save changes' : 'Create board'}</Btn>
        {!existing && <div className="mt-3">
          <Btn variant="line" className="w-full" disabled={!title.trim() || saving} onClick={() => void submit(true)} data-testid="button-create-board-add-link">Create &amp; add a link pin</Btn>
          <p className="mt-2 text-center text-[12px] text-cocoa">Start with a link from Instagram, Pinterest, or a beauty store.</p>
        </div>}
        {existing && (
          <button disabled={saving} onClick={() => void remove()}
            className="mx-auto mt-5 flex min-h-11 items-center gap-2 px-3 text-[13px] text-destructive" data-testid="button-delete-board">
            <Trash2 className="h-4 w-4" /> Delete board
          </button>
        )}
      </div>
    </div>
    </Localized>
  );
}
