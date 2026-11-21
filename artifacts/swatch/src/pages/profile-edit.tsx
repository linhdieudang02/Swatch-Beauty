import { useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { Check, ImagePlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ACCENTS, ME_ID, THEMES, img } from '@/lib/data';
import { PROFILE_TRAIT_FIELDS, profileTraitTags, type ProfileTraits } from '@/lib/profile-traits';
import { PROFILE_LINK_PLATFORMS, validateProfileLinks, type ProfileLinks as Links } from '@/lib/profile-links';
import { ProfileLinks } from '@/components/profile-links';
import { useStore } from '@/lib/store';
import { Avatar, BackBar, Btn, Eyebrow, Img, fileToDataUrl, useUI } from '@/components/kit';
import { Localized, useLanguage } from '@/lib/i18n';

const BANNER_LIBRARY = ['m-flatlay', 'm-peony', 'm-swatches', 'm-pinkflat', 'm-vanity', 'm-softpink', 'm-glass', 'm-berry', 'm-vintage', 'm-bronze', 'm-graphic', 'm-douyin', 'p-blush', 'p-lipstick', 'p-palette', 'p-highlighter'].map(img);

export default function ProfileEditPage() {
  const { me, actions, boards } = useStore();
  const { language, setLanguage, t } = useLanguage();
  const ui = useUI();
  const [, nav] = useLocation();
  const [name, setName] = useState(me.name);
  const [handle, setHandle] = useState(me.handle);
  const [bio, setBio] = useState(me.bio);
  const [links, setLinks] = useState<Links>(me.profileLinks ?? {});
  const [linksTouched, setLinksTouched] = useState(false);
  const checkedLinks = validateProfileLinks(links);
  const [vibe, setVibe] = useState(me.vibe);
  const [beautyTraits, setBeautyTraits] = useState<ProfileTraits>(me.beautyTraits ?? {});
  const [avatar, setAvatar] = useState(me.avatar);
  const [banner, setBanner] = useState<string[]>(me.banner.slice(0, 3));
  const [slot, setSlot] = useState(0);
  const [themeKey, setThemeKey] = useState(Object.keys(THEMES).find((k) => THEMES[k].bg === me.theme.bg) ?? 'ivory');
  const [accent, setAccent] = useState(me.theme.accent);
  const [featured, setFeatured] = useState(me.featuredBoard);
  const avRef = useRef<HTMLInputElement>(null);
  const bnRef = useRef<HTMLInputElement>(null);
  const myBoards = boards.filter((b) => b.ownerId === ME_ID);
  const theme = { ...THEMES[themeKey], accent };

  const setBannerAt = (src: string) => setBanner((b) => { const n = [...b]; n[slot] = src; return n; });
  const save = () => {
    setLinksTouched(true);
    const invalid = PROFILE_LINK_PLATFORMS.find(({ key }) => checkedLinks.errors[key]);
    if (invalid) {
      document.getElementById(`input-profile-link-${invalid.key}`)?.focus();
      return;
    }
    actions.updateMe({ name: name.trim() || me.name, handle: handle.trim().replace(/^@/, '') || me.handle, bio, vibe, beautyTraits, profileLinks: checkedLinks.links, avatar, banner, theme, featuredBoard: featured });
    ui.toast('Profile saved', 'Looking very you');
    nav('/profile');
  };

  return (
    <Localized>
    <div>
      <BackBar title={t('Edit profile')} right={<Btn size="sm" onClick={save} data-testid="button-save-profile">{t('Save')}</Btn>} />
      <div className="mx-auto max-w-[640px] px-5 pb-10 pt-4">
        {/* live preview */}
        <div className="overflow-hidden rounded-[22px] paper transition-colors duration-500" style={{ background: theme.bg, color: theme.ink }}>
          <div className="grid h-[120px] grid-cols-[1.3fr_1fr_0.8fr] gap-[2px]">
            {[0, 1, 2].map((i) => (
              <button key={i} onClick={() => setSlot(i)} aria-label={`Banner photo ${i + 1}`} className={cn('relative', slot === i && 'ring-2 ring-inset ring-rose')} data-testid={`button-banner-slot-${i}`}>
                <Img src={banner[i] ?? banner[0]} alt="" className="h-full" />
                {slot === i && <span className="absolute bottom-1.5 left-1.5 rounded-[4px] bg-ivory/90 px-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-espresso">Editing</span>}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-3 px-4 pb-4">
            <button onClick={() => avRef.current?.click()} className="relative -mt-8 shrink-0 rounded-full p-1" style={{ background: theme.bg }} aria-label={t('Change avatar')} data-testid="button-change-avatar">
              <Avatar user={{ avatar, name: me.name }} size={64} />
              <span className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-espresso text-ivory"><ImagePlus className="h-3 w-3" /></span>
            </button>
            <div className="min-w-0 pt-2">
              <div className="serif truncate text-[20px] leading-tight">{name || 'Your name'}</div>
              <div className="truncate text-[12px] opacity-70">@{handle}</div>
            </div>
          </div>
          <div className="px-4 pb-4"><p className="serif text-[15px] italic">{bio}</p>
            <ProfileLinks links={links} ink={theme.ink} />
            <div className="mt-2 flex flex-wrap gap-1">{profileTraitTags(beautyTraits, t).map(({ key, text }) => <span key={key} className="rounded-[4px] px-1.5 py-[2px] text-[9.5px] font-semibold uppercase tracking-[0.1em]" style={{ background: theme.dark ? theme.soft : `${accent}26` }}>{text}</span>)}</div>
          </div>
        </div>
        <input ref={avRef} type="file" accept="image/*" className="hidden" data-testid="input-avatar-file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setAvatar(await fileToDataUrl(f, 400)); }} />
        <input ref={bnRef} type="file" accept="image/*" className="hidden" data-testid="input-banner-file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setBannerAt(await fileToDataUrl(f)); }} />

        <Eyebrow className="mb-2 mt-7">{t('Banner collage · slot {current} of 3').replace('{current}', String(slot + 1))}</Eyebrow>
        <div className="grid grid-cols-5 gap-1.5">
          <button onClick={() => bnRef.current?.click()} className="flex aspect-square items-center justify-center rounded-[10px] border border-dashed border-espresso/25" data-testid="button-upload-banner"><ImagePlus className="h-4 w-4 text-cocoa" /></button>
          {BANNER_LIBRARY.map((src) => (
            <button key={src} onClick={() => setBannerAt(src)} className={cn('relative overflow-hidden rounded-[10px]', banner[slot] === src && 'ring-2 ring-espresso ring-offset-2 ring-offset-ivory')} data-testid={`button-banner-${src.split('/').pop()}`}>
              <Img src={src} alt="" ratio={1} />
            </button>
          ))}
        </div>

        <Eyebrow className="mb-2 mt-7">{t('Profile theme')}</Eyebrow>
        <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
          {Object.entries(THEMES).map(([k, th]) => (
            <button key={k} onClick={() => { setThemeKey(k); setAccent(th.accent); }} className={cn('flex flex-col items-start gap-2 rounded-[14px] border p-2.5 text-left capitalize transition', themeKey === k ? 'border-espresso' : 'border-espresso/10')} style={{ background: th.bg, color: th.ink }} data-testid={`button-theme-${k}`}>
              <span className="flex gap-1"><span className="h-3.5 w-3.5 rounded-full" style={{ background: th.accent }} /><span className="h-3.5 w-3.5 rounded-full" style={{ background: th.soft }} /></span>
              <span className="text-[12px] font-semibold">{k}</span>
            </button>
          ))}
        </div>
        <Eyebrow className="mb-2 mt-5">{t('Accent color')}</Eyebrow>
        <div className="flex flex-wrap gap-2.5">
          {ACCENTS.map((a) => (
            <button key={a} onClick={() => setAccent(a)} aria-label={a} className={cn('flex h-9 w-9 items-center justify-center rounded-full ring-offset-2 ring-offset-ivory', accent === a && 'ring-2 ring-espresso')} style={{ background: a }} data-testid={`button-accent-${a}`}>
              {accent === a && <Check className="h-4 w-4 text-ivory" />}
            </button>
          ))}
        </div>

        <fieldset className="mt-7 rounded-[18px] border border-espresso/10 p-4">
          <legend className="eyebrow px-1">{t('App language')}</legend>
          <p className="mb-3 mt-1 text-[12px] text-cocoa">{t('Choose the language used across Swatch on this browser.')}</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Select a language')}>
            {(['en', 'vi'] as const).map((option) => (
              <button key={option} type="button" onClick={() => setLanguage(option)} aria-pressed={language === option}
                className={cn('min-h-11 rounded-full border px-3 text-[13px] font-semibold transition', language === option ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/15 hover:bg-espresso/[0.04]')}
                data-testid={`button-language-${option}`}>
                {t(option === 'en' ? 'English' : 'Vietnamese')}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-cocoa" role="status">{t('Changes are saved automatically.')}</p>
        </fieldset>

        <div className="mt-7 grid gap-4">
          <Field label={t('Name')}><input value={name} onChange={(e) => setName(e.target.value)} className="inp" data-testid="input-name" /></Field>
          <Field label={t('Username')}><input value={handle} onChange={(e) => setHandle(e.target.value)} className="inp" data-testid="input-handle" /></Field>
          <Field label={t('Your vibe, in a few words')}><input value={vibe} onChange={(e) => setVibe(e.target.value)} className="inp" data-testid="input-vibe" /></Field>
          <Field label={t('Bio')}><textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, 140))} rows={3} className="inp serif !h-auto resize-none py-3 text-[16px] italic" data-testid="input-bio" /><div className="text-right text-[11px] text-cocoa">{bio.length}/140</div></Field>
        </div>

        <fieldset className="mt-6">
          <legend className="eyebrow">{t('Social & beauty links')}</legend>
          <p className="mb-4 mt-2 text-[12px] text-cocoa">{t('Add your public profile or beauty-page links. All five are optional. These are links, not connected accounts; clear a field to remove it.')}</p>
          <div className="grid gap-4">
            {PROFILE_LINK_PLATFORMS.map(({ key, label, placeholder }) => (
              <Field key={key} label={label}>
                <input id={`input-profile-link-${key}`} value={links[key] ?? ''}
                  onChange={e => setLinks(current => ({ ...current, [key]: e.target.value }))}
                  type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={2048}
                  placeholder={placeholder} className="inp" data-testid={`input-profile-link-${key}`}
                  aria-invalid={linksTouched && !!checkedLinks.errors[key]}
                  aria-describedby={linksTouched && checkedLinks.errors[key] ? `error-profile-link-${key}` : undefined} />
                {linksTouched && checkedLinks.errors[key] && <span id={`error-profile-link-${key}`} role="alert" className="mt-1 block text-xs text-destructive">{checkedLinks.errors[key]}</span>}
              </Field>
            ))}
          </div>
        </fieldset>

        <Eyebrow className="mb-2 mt-5">{t('Profile tags')}</Eyebrow>
        <p className="mb-4 text-[12px] text-cocoa">{t('Choose your own details. All fields are optional.')}</p>
        <div className="grid gap-4">
          {PROFILE_TRAIT_FIELDS.map((field) => (
            <Field key={field.key} label={t(field.label)}>
              {field.kind === 'text' ? (
                <input
                  type="text"
                  value={beautyTraits[field.key] ?? ''}
                  onChange={(e) => setBeautyTraits((current) => ({ ...current, [field.key]: e.target.value.slice(0, 160) }))}
                  maxLength={160}
                  placeholder={field.placeholder ? t(field.placeholder) : undefined}
                  className="inp"
                  data-testid={`input-${field.key}`}
                />
              ) : (
                <select value={beautyTraits[field.key] ?? ''} onChange={(e) => setBeautyTraits((current) => ({ ...current, [field.key]: e.target.value }))} className="inp" data-testid={`select-${field.key}`}>
                  <option value="">{t('Not specified')}</option>
                  {field.options.map((option) => <option key={option} value={option}>{t(option)}</option>)}
                </select>
              )}
            </Field>
          ))}
        </div>

        <Eyebrow className="mb-2 mt-7">{t('Featured moodboard')}</Eyebrow>
        <div className="grid grid-cols-3 gap-2">
          {myBoards.map((b) => (
            <button key={b.id} onClick={() => setFeatured(featured === b.id ? undefined : b.id)} className={cn('overflow-hidden rounded-[14px] border text-left', featured === b.id ? 'border-espresso' : 'border-transparent')} data-testid={`button-featured-${b.id}`}>
              <Img src={b.cover} alt={b.title} ratio={0.8} />
              <div className="flex items-center justify-between gap-1 p-2 text-[12px]"><span className="min-w-0 truncate">{b.title}</span>{featured === b.id && <Check className="h-3.5 w-3.5 shrink-0" />}</div>
            </button>
          ))}
        </div>

        <div className="mt-7 grid gap-2">
          <Btn variant="line" onClick={() => ui.open({ t: 'topShelf' })} data-testid="button-edit-topshelf-settings">{t('Choose and reorder my Top Shelf')}</Btn>
          <Btn onClick={save} data-testid="button-save-profile-bottom">{t('Save profile')}</Btn>
          <button onClick={() => { if (confirm(t('Reset your Swatch data in this browser? Your profile edits, shelves, boards, and looks will be cleared. Shared member reviews will stay in your account. This cannot be undone. Your login account will not be deleted.'))) { actions.reset(); ui.toast(t('Your local Swatch data was reset')); nav('/'); } }} className="mt-4 min-h-11 text-[12px] text-cocoa underline underline-offset-4" data-testid="button-reset-demo">{t('Reset my local Swatch data')}</button>
        </div>
      </div>
      <style>{`.inp{height:44px;width:100%;border-radius:14px;border:1px solid rgba(51,43,43,.12);background:#fdfbf8;padding:0 14px;font-size:14px;outline:none}.inp:focus{border-color:#C98F98}`}</style>
    </div>
    </Localized>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><Eyebrow className="mb-1.5">{label}</Eyebrow>{children}</label>;
}
