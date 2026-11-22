import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Clapperboard, ImagePlus, Link2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useGetEntry, getGetEntryQueryKey } from '@workspace/api-client-react';
import { ProductImportForm } from './product-add';
import { cn } from '@/lib/utils';
import { DomainToggle, inDomain, type DomainFilter } from '@/components/beauty';
import { AESTHETIC_NAMES, ME_ID, OCCASIONS, img, type Look, type Visibility } from '@/lib/data';
import { useStore } from '@/lib/store';
import { Avatar, BackBar, Btn, Chip, Empty, Eyebrow, Img, Sheet, Stars, fileToDataUrl, useUI } from '@/components/kit';
import { PrivacyBadge, PrivacySelector, SaveError } from '@/components/privacy';
import { DEFAULT_VISIBILITY, MAX_VIDEO_BYTES, VIDEO_TYPES, entryErrorMessage, mediaUrl, useEntryUploader } from '@/lib/entries';
import { Localized, useLanguage } from '@/lib/i18n';

export function TutorialPlayer({ path, title }: { path: string; title: string }) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState(false);
  return (
    <figure className="overflow-hidden rounded-[20px] bg-espresso paper" data-testid="player-look-tutorial">
      {failed ? (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 p-6 text-center text-ivory/80">
          <Clapperboard className="h-6 w-6" strokeWidth={1.4} />
          <p className="text-[13px]">{t('This tutorial could not load. It may have been removed or is no longer shared with you.')}</p>
        </div>
      ) : (
        <video controls preload="metadata" playsInline src={mediaUrl(path)} onError={() => setFailed(true)} className="block aspect-video w-full bg-espresso object-contain" aria-label={`${t('Video tutorial')}: ${title}`} />
      )}
      <figcaption className="flex items-center gap-2 px-4 py-2.5 text-[11.5px] text-ivory/70"><Clapperboard className="h-3.5 w-3.5" />{t('Video tutorial')}</figcaption>
    </figure>
  );
}

function DetailSkeleton() {
  return (
    <div className="md:grid md:grid-cols-[1.05fr_1fr] md:gap-10 md:px-5 md:pt-6" data-testid="status-look-loading">
      <div className="shimmer aspect-[1/1.25] w-full md:rounded-[24px]" />
      <div className="px-5 pt-6 md:px-0">
        <div className="shimmer h-5 w-28 rounded" /><div className="shimmer mt-4 h-10 w-3/4 rounded" /><div className="shimmer mt-6 h-20 w-full rounded-[14px]" />
      </div>
    </div>
  );
}

export function LookDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { looks, isLocalEntry } = useStore();
  const local = isLocalEntry(id) ? looks.find((x) => x.id === id) : undefined;
  if (local) return <LookDetail l={local} />;
  return <ServerLookDetail id={id} />;
}

function ServerLookDetail({ id }: { id: string }) {
  const { fromEntry } = useStore();
  const q = useGetEntry(id, { query: { queryKey: getGetEntryQueryKey(id), retry: (n, err) => n < 1 && ![403, 404].includes((err as { status?: number })?.status ?? 0), refetchOnMount: 'always' } });
  if (q.isPending) return <Localized><div><BackBar /><DetailSkeleton /></div></Localized>;
  if (q.isError || !q.data || q.data.kind !== 'look') {
    const status = (q.error as { status?: number } | null)?.status;
    const gone = !q.isError || status === 403 || status === 404;
    return (
      <Localized><div><BackBar />
        <Empty title={gone ? 'This look is private or was wiped off.' : 'This look could not load.'} line={gone ? undefined : entryErrorMessage(q.error)}
          action={gone ? undefined : <Btn size="sm" onClick={() => void q.refetch()} data-testid="button-retry-look"><RefreshCw className="h-3.5 w-3.5" /> Retry</Btn>} />
      </div></Localized>
    );
  }
  return <LookDetail l={fromEntry.look(q.data)} />;
}

function LookDetail({ l }: { l: Look }) {
  const { looks, userMap, productMap, stats, actions, savedLooks } = useStore();
  const ui = useUI();
  const [, nav] = useLocation();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const u = userMap[l.ownerId];
  const mine = l.ownerId === ME_ID;
  const saved = savedLooks.includes(l.id);
  const more = looks.filter((x) => x.ownerId === l.ownerId && x.id !== l.id).slice(0, 4);
  const remove = async () => {
    if (!confirm('Delete this look?')) return;
    setDeleting(true); setError('');
    try { await actions.deleteLook(l.id); ui.toast('Look deleted'); nav('/profile'); }
    catch (err) { setError(entryErrorMessage(err, 'Could not delete this look. Try again.')); setDeleting(false); }
  };
  return (
    <Localized>
    <div className="md:grid md:grid-cols-[1.05fr_1fr] md:gap-10 md:px-5 md:pt-6">
      <div className="relative md:sticky md:top-6 md:self-start">
        <div className="absolute inset-x-0 top-0 z-10"><BackBar transparent right={
          <button onClick={() => { actions.toggleSaveLook(l.id); ui.toast(saved ? 'Removed from saved looks' : 'Look saved'); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-ivory/85 backdrop-blur" data-testid="button-save-look-icon">
            <motion.span key={String(saved)} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}><Bookmark className={cn('h-4 w-4', saved && 'fill-rosedeep text-rosedeep')} /></motion.span>
          </button>
        } /></div>
        <motion.div initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }}>
          <Img src={l.img} alt={l.title} ratio={1.25} className="md:rounded-[24px]" />
        </motion.div>
      </div>
      <div className="px-5 pt-6 md:px-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {mine && <PrivacyBadge value={l.visibility ?? DEFAULT_VISIBILITY} testId="badge-look-visibility" />}
          <span className="eyebrow rounded-[4px] bg-butter px-2 py-1 text-espresso">{l.occasion}</span>{l.tags.map((t) => <span key={t} className="eyebrow rounded-[4px] bg-blush px-2 py-1 text-espresso">{t}</span>)}
        </div>
        <h1 className="mt-3 break-anywhere text-[34px] font-light leading-[0.98] min-[380px]:text-[40px]" data-testid="text-look-title">{l.title}</h1>
        {u && (
          <Link href={u.id === ME_ID ? '/profile' : `/u/${u.id}`} className="mt-4 flex items-center gap-2.5" data-testid="link-look-creator">
            <Avatar user={u} size={34} /><span className="text-[13px]"><b>{u.name}</b><br /><span className="text-cocoa">@{u.handle}</span></span>
          </Link>
        )}
        <p className="serif mt-5 text-[18px] leading-snug">{l.desc}</p>
        {l.tutorialPath && <div className="mt-6"><TutorialPlayer path={l.tutorialPath} title={l.title} /></div>}
        <div className="mt-5 flex flex-wrap gap-2">
          <Btn className="flex-1" onClick={() => ui.open({ t: 'saveToBoard', pin: { kind: 'look', lookId: l.id } })} data-testid="button-save-look-board">Save to Board</Btn>
          {mine && <Btn variant="line" onClick={() => nav(`/look/${l.id}/edit`)} aria-label="Edit look" data-testid="button-edit-look"><Pencil className="h-4 w-4" /></Btn>}
          {mine && <Btn variant="line" disabled={deleting} onClick={() => void remove()} aria-label="Delete look" data-testid="button-delete-look"><Trash2 className="h-4 w-4" /></Btn>}
        </div>
        <SaveError message={error} />
        <Eyebrow className="mb-3 mt-9">Products used &middot; {l.productIds.length}</Eyebrow>
        <ol className="flex flex-col gap-2">
          {l.productIds.map((pid, i) => {
            const p = productMap[pid];
            if (!p) return null;
            return (
              <motion.li key={pid} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
                <Link href={`/product/${p.id}`} className="flex items-center gap-3 rounded-[16px] bg-card p-2.5 paper transition hover:-translate-y-0.5" data-testid={`link-look-product-${p.id}`}>
                  <span className="serif w-5 text-center text-[20px] italic text-rosedeep">{i + 1}</span>
                  <Img src={p.img} alt={p.name} className="h-14 w-14 shrink-0 rounded-[10px]" />
                  <span className="min-w-0 flex-1"><Eyebrow className="text-[9px]">{p.brand}</Eyebrow><span className="block truncate text-[14px]">{p.name}</span>
                    <span className="flex items-center gap-1 text-[11px] text-cocoa"><Stars value={stats(p.id).avg} size={10} /> {stats(p.id).avg.toFixed(1)} &middot; {p.type}</span></span>
                </Link>
              </motion.li>
            );
          })}
        </ol>
        {more.length > 0 && (
          <>
            <Eyebrow className="mb-3 mt-10">More from {u?.name.split(' ')[0]}</Eyebrow>
            <div className="grid grid-cols-2 gap-3 pb-6">
              {more.map((m) => (
                <Link key={m.id} href={`/look/${m.id}`} data-testid={`link-more-look-${m.id}`}><Img src={m.img} alt={m.title} ratio={1.2} className="rounded-[14px]" /><div className="serif mt-1.5 text-[15px]">{m.title}</div></Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
    </Localized>
  );
}

const PHOTOS = ['m-softpink', 'm-berry', 'm-glass', 'm-douyin', 'm-vintage', 'm-graphic', 'm-bronze', 'm-peony', 'm-pinkflat', 'm-swatches'].map(img);
const fmtMB = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

type Tutorial = { file?: File; preview?: string; path?: string };

export function LookFormPage() {
  const params = useParams<{ id?: string }>();
  const editId = params.id && params.id !== 'new' ? params.id : undefined;
  const { actions, productMap, products, looks, entriesLoading } = useStore();
  const ui = useUI();
  const { t } = useLanguage();
  const [, nav] = useLocation();
  const { upload } = useEntryUploader();
  const existing = editId ? looks.find((l) => l.id === editId && l.ownerId === ME_ID) : undefined;
  const [title, setTitle] = useState('');
  const [photo, setPhoto] = useState<string>(PHOTOS[0]);
  const [desc, setDesc] = useState('');
  const [occasion, setOccasion] = useState('Everyday');
  const [tags, setTags] = useState<string[]>([]);
  const [prods, setProds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<Visibility>(DEFAULT_VISIBILITY);
  const [tutorial, setTutorial] = useState<Tutorial>({});
  const [videoError, setVideoError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [q, setQ] = useState('');
  const [pdom, setPdom] = useState<DomainFilter>('all');
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const uploadedFor = useRef<{ file: File; path: string } | null>(null);
  const init = useRef<string | null>(null);
  useEffect(() => {
    if (existing && init.current !== existing.id) {
      init.current = existing.id;
      setTitle(existing.title); setPhoto(existing.img); setDesc(existing.desc); setOccasion(existing.occasion);
      setTags(existing.tags); setProds(existing.productIds); setVisibility(existing.visibility ?? DEFAULT_VISIBILITY);
      setTutorial(existing.tutorialPath ? { path: existing.tutorialPath } : {});
    }
  }, [existing]);
  useEffect(() => () => { if (tutorial.preview) URL.revokeObjectURL(tutorial.preview); }, [tutorial.preview]);

  const pickVideo = (f: File | undefined) => {
    if (!f) return;
    setVideoError('');
    if (!(VIDEO_TYPES as readonly string[]).includes(f.type)) { setVideoError('Use an MP4, WebM, or MOV video.'); return; }
    if (f.size > MAX_VIDEO_BYTES) { setVideoError('Videos can be up to 100 MB.'); return; }
    setTutorial({ file: f, preview: URL.createObjectURL(f) });
    setProgress(null);
  };

  if (editId && !existing) {
    return <Localized><div><BackBar title="Edit look" />{entriesLoading ? <DetailSkeleton /> : <Empty title="This look is not yours to edit, or it no longer exists." />}</div></Localized>;
  }

  const valid = !!title.trim() && prods.length > 0;
  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true); setError('');
    try {
      let tutorialPath = tutorial.path;
      if (tutorial.file) {
        if (uploadedFor.current?.file === tutorial.file) tutorialPath = uploadedFor.current.path;
        else {
          setProgress(0);
          tutorialPath = await upload(tutorial.file, tutorial.file.name, setProgress);
          uploadedFor.current = { file: tutorial.file, path: tutorialPath };
        }
      }
      const data = { title: title.trim(), img: photo, desc: desc.trim(), occasion, tags, productIds: prods, visibility, tutorialPath };
      const l = existing ? await actions.updateLook(existing.id, data) : await actions.createLook(data);
      ui.toast(existing ? 'Look updated' : 'Look saved', visibility === 'public' ? 'Visible to everyone' : visibility === 'friends' ? 'Visible to mutual followers' : 'Only you can see it');
      nav(`/look/${l.id}`);
    } catch (err) {
      setError(entryErrorMessage(err, 'Could not save this look. Your draft is still here.'));
      setProgress(null);
    } finally { setSaving(false); }
  };
  const label = saving ? (progress !== null && progress < 100 ? `Uploading ${progress}%` : 'Saving…') : existing ? 'Save changes' : 'Save look';
  return (
    <Localized>
    <div>
      <BackBar title={existing ? 'Edit look' : 'New look'} right={<Btn size="sm" disabled={!valid || saving} onClick={() => void submit()} data-testid="button-publish-look">{saving ? 'Saving…' : 'Save'}</Btn>} />
      <div className="mx-auto max-w-[620px] px-5 pb-10 pt-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:gap-4">
          <button onClick={() => fileRef.current?.click()} className="relative overflow-hidden rounded-[20px]" data-testid="button-upload-look-photo">
            <Img src={photo} alt="Look" ratio={1.25} />
            <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-ivory/90 px-3 py-1.5 text-[12px] font-semibold text-espresso"><ImagePlus className="h-3.5 w-3.5" /> Upload your photo</span>
          </button>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:max-h-[420px] sm:w-[64px] sm:flex-col sm:overflow-y-auto sm:overflow-x-visible sm:px-0">
            {PHOTOS.map((p) => <button key={p} onClick={() => setPhoto(p)} className={cn('w-[56px] shrink-0 overflow-hidden rounded-[10px] sm:w-auto', photo === p && 'ring-2 ring-espresso')} aria-label="Use this photo" aria-pressed={photo === p} data-testid="button-look-photo-option"><Img src={p} alt="" ratio={1.2} /></button>)}
          </div>
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" data-testid="input-look-file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await fileToDataUrl(f)); e.target.value = ''; }} />

        <Eyebrow className="mb-1.5 mt-6">Look title</Eyebrow>
        <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 48))} placeholder="Soft Pink Everyday" className="serif h-14 w-full border-b border-espresso/20 bg-transparent text-[26px] outline-none placeholder:text-espresso/25 focus:border-rose" data-testid="input-look-title" />
        <Eyebrow className="mb-1.5 mt-6">Description</Eyebrow>
        <textarea value={desc} onChange={(e) => setDesc(e.target.value.slice(0, 300))} rows={3} placeholder={t('How did you put it together?')} className="w-full resize-none rounded-[14px] border border-espresso/12 bg-card p-3 text-[14px] outline-none focus:border-rose" data-testid="input-look-desc" />

        <div className="mb-2 mt-6 flex items-baseline justify-between gap-2"><Eyebrow>Video tutorial</Eyebrow><span className="text-[11px] text-cocoa">MP4, WebM or MOV &middot; up to 100 MB</span></div>
        <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" data-testid="input-look-video" onChange={(e) => { pickVideo(e.target.files?.[0]); e.target.value = ''; }} />
        <AnimatePresence mode="wait">
          {tutorial.preview || tutorial.path ? (
            <motion.div key="has" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="overflow-hidden rounded-[18px] bg-espresso">
              <video controls preload="metadata" playsInline src={tutorial.preview ?? mediaUrl(tutorial.path!)} className="block aspect-video w-full object-contain" data-testid="video-look-preview" />
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-ivory">
                <span className="min-w-0 flex-1 truncate text-[12px] text-ivory/80" data-testid="text-look-video-name">{tutorial.file ? `${tutorial.file.name} · ${fmtMB(tutorial.file.size)}` : t('Current tutorial')}</span>
                <button type="button" disabled={saving} onClick={() => videoRef.current?.click()} className="min-h-9 rounded-full bg-ivory/15 px-3 text-[12px] font-semibold disabled:opacity-40" data-testid="button-replace-look-video">Replace</button>
                <button type="button" disabled={saving} onClick={() => { setTutorial({}); setProgress(null); }} className="min-h-9 rounded-full bg-ivory/15 px-3 text-[12px] font-semibold disabled:opacity-40" data-testid="button-remove-look-video">Remove</button>
              </div>
              {progress !== null && (
                <div className="h-1.5 w-full bg-ivory/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} data-testid="progress-look-video">
                  <div className="h-full origin-left bg-rose transition-transform duration-200" style={{ transform: `scaleX(${progress / 100})` }} />
                </div>
              )}
            </motion.div>
          ) : (
            <motion.button key="empty" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => videoRef.current?.click()} className="flex w-full items-center gap-3 rounded-[18px] border border-dashed border-espresso/25 bg-blush/30 p-4 text-left transition hover:bg-blush/50" data-testid="button-add-look-video">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-ivory"><Clapperboard className="h-5 w-5" strokeWidth={1.5} /></span>
              <span><span className="serif block text-[16px]">Add a video tutorial</span><span className="text-[12px] text-cocoa">Optional. It follows this look's privacy.</span></span>
            </motion.button>
          )}
        </AnimatePresence>
        <SaveError message={videoError} testId="status-look-video-error" />

        <Eyebrow className="mb-2 mt-6">Occasion</Eyebrow>
        <div className="flex flex-wrap gap-2">{OCCASIONS.map((o) => <Chip key={o} active={occasion === o} onClick={() => setOccasion(o)} testId={`chip-occasion-${o}`}>{o}</Chip>)}</div>
        <Eyebrow className="mb-2 mt-6">Aesthetic tags</Eyebrow>
        <div className="flex flex-wrap gap-2">{AESTHETIC_NAMES.map((tg) => <Chip key={tg} active={tags.includes(tg)} onClick={() => setTags((x) => (x.includes(tg) ? x.filter((y) => y !== tg) : [...x, tg]))} testId={`chip-look-tag-${tg}`}>{tg}</Chip>)}</div>

        <div className="mb-2 mt-6 flex flex-wrap items-center justify-between gap-2"><Eyebrow>Products used &middot; {prods.length}</Eyebrow><button onClick={() => setPicking(true)} className="flex min-h-10 items-center gap-1 text-[12.5px] font-semibold" data-testid="button-add-look-products"><Plus className="h-3.5 w-3.5" /> Add products</button></div>
        {prods.length === 0 ? (
          <button onClick={() => setPicking(true)} className="w-full rounded-[16px] border border-dashed border-espresso/25 p-5 text-center" data-testid="button-add-look-products-empty"><span className="serif text-[16px] italic text-cocoa">What made this face? Add at least one.</span></button>
        ) : (
          <div className="flex flex-col gap-2">
            {prods.map((pid, i) => {
              const p = productMap[pid];
              return (
                <div key={pid} className="flex items-center gap-3 rounded-[14px] bg-card p-2 paper">
                  <span className="serif w-5 text-center italic text-rosedeep">{i + 1}</span>
                  <Img src={p?.img ?? ''} alt={p?.name ?? ''} className="h-11 w-11 shrink-0 rounded-[10px]" />
                  <span className="min-w-0 flex-1"><Eyebrow className="text-[9px]">{p?.brand ?? 'Saved product'}</Eyebrow><span className="block truncate text-[13.5px]">{p?.name ?? 'Product details not loaded yet'}</span></span>
                  <button onClick={() => setProds((x) => x.filter((y) => y !== pid))} aria-label={`${t('Remove')} ${p?.name ?? ''}`} className="flex h-10 w-10 shrink-0 items-center justify-center text-cocoa" data-testid={`button-remove-look-product-${pid}`}><X className="h-4 w-4" /></button>
                </div>
              );
            })}
          </div>
        )}

        <Eyebrow className="mb-2 mt-7">Who can see this look</Eyebrow>
        <PrivacySelector value={visibility} onChange={setVisibility} disabled={saving} testId="look-privacy" />
        <SaveError message={error} onRetry={() => void submit()} testId="status-look-save-error" />
        <Btn className="mt-6 w-full" disabled={!valid || saving} onClick={() => void submit()} data-testid="button-publish-look-bottom">{label}</Btn>
      </div>

      <Sheet open={picking} onClose={() => setPicking(false)} kicker="Products used" title="Tap everything you used, prep included">
        {importing ? <ProductImportForm onCancel={() => setImporting(false)} onComplete={p => { setProds(ids => ids.includes(p.id) ? ids : [...ids, p.id]); setImporting(false); }} /> : <>
        <div className="sticky top-0 z-10 bg-ivory pb-3"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search makeup, skincare, haircare, or fragrance" className="h-11 w-full rounded-full border border-espresso/15 bg-card px-4 text-[14px] outline-none" data-testid="input-look-product-search" /><DomainToggle value={pdom} onChange={setPdom} className="mt-2" testPrefix="look-pick" /></div>
        <button onClick={() => setImporting(true)} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-espresso/20 p-3 text-sm font-semibold" data-testid="button-look-add-link"><Link2 className="h-4 w-4" />Can’t find it? Add by link</button>
        <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
          {products.filter((p) => inDomain(p, pdom) && `${p.brand} ${p.name} ${p.category}`.toLowerCase().includes(q.toLowerCase())).map((p) => {
            const on = prods.includes(p.id);
            return (
              <button key={p.id} onClick={() => setProds((x) => (on ? x.filter((y) => y !== p.id) : [...x, p.id]))} className="text-left" data-testid={`button-look-pick-${p.id}`}>
                <div className={cn('relative overflow-hidden rounded-[12px] ring-offset-2 ring-offset-ivory transition', on && 'ring-2 ring-espresso')}>
                  <Img src={p.img} alt={p.name} ratio={1} />
                  {on && <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-espresso text-[11px] font-bold text-ivory">{prods.indexOf(p.id) + 1}</span>}
                </div>
                <div className="mt-1 truncate text-[11px] text-cocoa">{p.brand}</div>
                <div className="truncate text-[12px]">{p.name}</div>
              </button>
            );
          })}
        </div>
        <Btn className="sticky bottom-0 mt-4 w-full" onClick={() => setPicking(false)} data-testid="button-done-picking">Done &middot; {prods.length} selected</Btn>
        </>}
      </Sheet>
    </div>
    </Localized>
  );
}
