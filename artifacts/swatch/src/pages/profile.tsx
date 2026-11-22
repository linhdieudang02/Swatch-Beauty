import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Check, ExternalLink, FileText, GripVertical, Pencil, Plus, Search, Settings2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { img, ME_ID, type Pin, type User, type Visibility } from '@/lib/data';
import { PrivacySelector, SaveError } from '@/components/privacy';
import { DEFAULT_VISIBILITY, entryErrorMessage } from '@/lib/entries';
import { profileTraitTags } from '@/lib/profile-traits';
import { ProfileLinks } from '@/components/profile-links';
import { LinkPinPreview } from '@/components/link-pin-preview';
import { publicPinUrl } from '@/lib/pin-links';
import { useStore } from '@/lib/store';
import { Avatar, BackBar, BoardCard, BoardCover, Btn, Empty, Eyebrow, Img, Masonry, PinCard, Sheet, Stars, useUI } from '@/components/kit';
import { ShelfView } from './shelf';
import { ReviewCard } from './product';
import { Localized, useLanguage } from '@/lib/i18n';
import { useGetMemberSocial, type MemberProfile } from '@workspace/api-client-react';
import { canShowProfileMemberBlockButton, filterProfilePeople, filterRatedReviews, ProfileCounts, ProfileListEmpty, ProfileMemberBlockButton, ProfileMemberFollowButton, ProfileMemberListContent, ProfileMemberRemoveFollowerButton, profileReviewsForViewer, ratedReviewVisibilityLabel, visibleRatedCount, type ProfileList, type ProfilePerson } from './profile-lists';
import { ReportMemberButton } from '@/components/report-member';

const TABS = ['Moodboard', 'Boards', 'My Shelf', 'Reviews', 'Looks'] as const;

export function MePage() {
  const { me } = useStore();
  return <ProfileView user={me} isMe />;
}

export function UserPage() {
  const { id } = useParams<{ id: string }>();
  const { me, userMap, authMemberId, remoteMemberIds } = useStore();
  const social = useGetMemberSocial(id ?? '', { query: { enabled: !!id && !userMap[id] && id !== authMemberId } });
  const u = id === authMemberId ? me : userMap[id] ?? (social.data ? memberAsUser(social.data.profile, me) : undefined);
  if (!u && social.isPending) return <div><BackBar /><p className="px-5 py-8 text-center text-[13px] text-cocoa">Loading member profile…</p></div>;
  if (!u) return <div><BackBar /><Empty title="No vanity at this address." /></div>;
  const isMe = u.id === ME_ID || u.id === authMemberId;
  const socialId = isMe ? authMemberId : social.data || remoteMemberIds.has(u.id) ? u.id : undefined;
  return <ProfileView user={u} isMe={isMe} socialId={socialId} />;
}

function memberAsUser(member: MemberProfile, template: User): User {
  return {
    ...template,
    id: member.id,
    name: member.name,
    handle: member.handle,
    avatar: member.avatar,
    bio: '',
    vibe: '',
    tags: [],
    followers: 0,
    following: 0,
    topShelf: [],
    shelf: {},
    profilePins: [],
    featuredBoard: undefined,
    banner: [img('m-flatlay')],
  };
}

export function PinDetail({ pin, onClose, onRemove, onVisibility }: { pin: Pin | null; onClose: () => void; onRemove?: () => Promise<unknown> | void; onVisibility?: (v: Visibility) => Promise<unknown> }) {
  const { productMap, looks, stats } = useStore();
  const ui = useUI();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [vis, setVis] = useState<Visibility | undefined>(pin?.visibility);
  const pinId = pin?.id;
  useEffect(() => { setVis(pin?.visibility); setError(''); /* reset per pin */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinId]);
  if (!pin) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const p = pin.productId ? productMap[pin.productId] : undefined;
  const l = pin.lookId ? looks.find((x) => x.id === pin.lookId) : undefined;
  const sourceLink = publicPinUrl(pin.link ?? '');
  const { id: _omit, visibility: _v, serverVersion: _sv, ...rest } = pin;
  void _omit; void _v; void _sv;
  return (
    <Localized>
    <Sheet open onClose={onClose}>
      <div className="pt-3">
        {pin.kind === 'link' ? <LinkPinPreview pin={pin} /> : pin.kind === 'note' ? (
          <div className={cn('rounded-[20px] p-8', { blush: 'bg-blush', butter: 'bg-butter', sage: 'bg-sage/50', espresso: 'bg-espresso text-ivory', ivory: 'bg-cream' }[pin.tone ?? 'blush'])}>
            <p className="serif text-[30px] italic leading-[1.1]">{pin.text}</p>
          </div>
        ) : (
          <Img src={(pin.img ?? p?.img ?? l?.img) || ''} alt={pin.caption ?? 'Pin'} ratio={l ? 1.25 : 1} className="rounded-[20px]" />
        )}
        {pin.caption && <p className="serif mt-4 text-[20px] italic leading-snug">{pin.caption}</p>}
        {p && (
          <Link href={`/product/${p.id}`} onClick={onClose} className="mt-4 flex items-center gap-3 rounded-[16px] bg-card p-3 paper" data-testid="link-pin-product">
            <Img src={p.img} alt={p.name} className="h-12 w-12 rounded-[10px]" />
            <span className="min-w-0 flex-1"><Eyebrow className="text-[9px]">{p.brand}</Eyebrow><span className="block truncate text-[14px]">{p.name}</span></span>
            <span className="flex items-center gap-1 text-[12px]"><Stars value={stats(p.id).avg} size={10} /></span>
          </Link>
        )}
        {l && (
          <Link href={`/look/${l.id}`} onClick={onClose} className="mt-4 block rounded-[16px] bg-card p-3 paper" data-testid="link-pin-look">
            <Eyebrow>Look &middot; {l.occasion}</Eyebrow>
            <div className="serif text-[20px]">{l.title}</div>
            <div className="mt-1 text-[12.5px] text-cocoa">{l.productIds.length} products used</div>
          </Link>
        )}
        {sourceLink && (
          <a href={sourceLink} target="_blank" rel="noopener noreferrer" className="mt-3 flex min-h-11 items-center gap-2 break-all text-[13px] font-semibold underline underline-offset-4" data-testid="link-pin-external">
            <ExternalLink className="h-3.5 w-3.5 shrink-0" /> {pin.kind === 'link' ? `Open on ${pin.siteName || new URL(sourceLink).hostname}` : sourceLink}
          </a>
        )}
        {onVisibility && <>
          <Eyebrow className="mb-2 mt-5">Who can see this pin</Eyebrow>
          <PrivacySelector value={vis ?? DEFAULT_VISIBILITY} compact disabled={busy} testId="pin-privacy" onChange={async (v) => {
            const prev = vis; setVis(v); setBusy(true); setError('');
            try { await onVisibility(v); ui.toast('Pin privacy updated'); } catch (err) { setVis(prev); setError(entryErrorMessage(err)); } finally { setBusy(false); }
          }} />
        </>}
        <SaveError message={error} />
        <div className="mt-5 flex flex-wrap gap-2">
          {onRemove && <Btn variant="line" disabled={busy} onClick={async () => {
            setBusy(true); setError('');
            try { await onRemove(); onClose(); } catch (err) { setError(entryErrorMessage(err, 'Could not remove that pin. Try again.')); } finally { setBusy(false); }
          }} data-testid="button-remove-pin"><Trash2 className="h-4 w-4" /> Remove</Btn>}
          <Btn className="flex-1" onClick={() => { onClose(); ui.open({ t: 'saveToBoard', pin: rest }); }} data-testid="button-save-pin">Save to my board</Btn>
        </div>
      </div>
    </Sheet>
    </Localized>
  );
}

function ProfileView({ user, isMe, socialId }: { user: User; isMe: boolean; socialId?: string }) {
  const { following, blockedMemberIds, actions, boards, looks, reviews, productMap, userMap, reviewImportError, retryReviewImport, reviewsError, refreshReviews, authMemberId, remoteMemberIds } = useStore();
  const [, nav] = useLocation();
  const ui = useUI();
  const { t: tr } = useLanguage();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Moodboard');
  const [arrange, setArrange] = useState(false);
  const [openPin, setOpenPin] = useState<Pin | null>(null);
  const [openList, setOpenList] = useState<ProfileList | null>(null);
  const [listSearch, setListSearch] = useState('');
  const [pendingProfileFollow, setPendingProfileFollow] = useState(false);
  const [pendingListFollowIds, setPendingListFollowIds] = useState<Set<string>>(() => new Set());
  const pendingProfileFollowRef = useRef(false);
  const pendingListFollowIdsRef = useRef(new Set<string>());
  const [pendingRemoveFollowerIds, setPendingRemoveFollowerIds] = useState<Set<string>>(() => new Set());
  const [pendingBlockIds, setPendingBlockIds] = useState<Set<string>>(() => new Set());
  const pendingBlockIdsRef = useRef(new Set<string>());
  const socialMemberId = isMe ? authMemberId : socialId ?? (remoteMemberIds.has(user.id) ? user.id : undefined);
  const isBlockedByViewer = blockedMemberIds.includes(user.id);
  const social = useGetMemberSocial(socialMemberId ?? '', {
    query: { enabled: !!socialMemberId, staleTime: 10_000, refetchOnMount: 'always', refetchOnWindowFocus: true },
  });
  const canBlockProfile = canShowProfileMemberBlockButton({
    viewerMemberId: authMemberId,
    targetMemberId: user.id,
    confirmedMemberId: social.data?.profile.id,
  });
  const profileName = social.data?.profile.name ?? user.name;
  const profileHandle = social.data?.profile.handle ?? user.handle;
  const t = user.theme;
  const featured = boards.find((b) => b.id === user.featuredBoard);
  const myLooks = looks.filter((l) => l.ownerId === user.id);
  const ownedBoards = boards.filter((b) => b.ownerId === user.id);
  const myReviews = profileReviewsForViewer(reviews, user.id, isMe);
  const followed = social.data?.isFollowing ?? false;
  const followerCount = social.data?.followers.length ?? 0;
  const followingCount = social.data?.following.length ?? 0;
  const ratedCount = visibleRatedCount(myReviews);
  const followingUsers = socialMemberId
    ? (social.data?.following ?? []).map((person) => memberAsUser(person, userMap[person.id] ?? user))
    : isMe ? following.map((id) => userMap[id]).filter((person): person is User => !!person) : [];
  const knownFollowers = socialMemberId
    ? (social.data?.followers ?? []).map((person) => memberAsUser(person, userMap[person.id] ?? user))
    : [];
  const blockedUsers = isMe
    ? (social.data?.blocked ?? []).map((person) => memberAsUser(person, userMap[person.id] ?? user))
    : [];
  const peopleInOpenList = filterProfilePeople(
    openList === 'followers' ? knownFollowers : openList === 'blocked' ? blockedUsers : followingUsers,
    listSearch,
  );
  const ratedInOpenList = filterRatedReviews(myReviews, productMap, listSearch);
  const openProfileList = (list: ProfileList) => {
    setListSearch('');
    setOpenList(list);
  };
  const closeProfileList = () => {
    setOpenList(null);
    setListSearch('');
  };
  const toggleProfileFollow = async () => {
    if (pendingProfileFollowRef.current) return;
    pendingProfileFollowRef.current = true;
    setPendingProfileFollow(true);
    try {
      await actions.toggleFollow(user.id, followed);
      ui.toast(followed ? `Unfollowed ${profileName.split(' ')[0]}` : `Following ${profileName.split(' ')[0]}`);
    } catch {
      ui.toast('Could not update follow', 'Please retry in a moment');
    } finally {
      pendingProfileFollowRef.current = false;
      setPendingProfileFollow(false);
    }
  };
  const toggleListFollow = async (person: ProfilePerson) => {
    if (pendingListFollowIdsRef.current.has(person.id)) return;
    const isFollowing = following.includes(person.id);
    pendingListFollowIdsRef.current.add(person.id);
    setPendingListFollowIds((pending) => new Set(pending).add(person.id));
    try {
      await actions.toggleFollow(person.id, isFollowing);
      ui.toast(isFollowing ? `Unfollowed ${person.name.split(' ')[0]}` : `Following ${person.name.split(' ')[0]}`);
    } catch {
      ui.toast('Could not update follow', 'Please retry in a moment');
    } finally {
      pendingListFollowIdsRef.current.delete(person.id);
      setPendingListFollowIds((pending) => {
        const next = new Set(pending);
        next.delete(person.id);
        return next;
      });
    }
  };
  const removeFollower = async (person: ProfilePerson) => {
    if (pendingRemoveFollowerIds.has(person.id)) return;
    setPendingRemoveFollowerIds((pending) => new Set(pending).add(person.id));
    try {
      await actions.removeFollower(person.id);
      ui.toast(`Removed ${person.name.split(' ')[0]} as a follower`);
    } catch {
      ui.toast('Could not remove follower', 'Please retry in a moment');
    } finally {
      setPendingRemoveFollowerIds((pending) => {
        const next = new Set(pending);
        next.delete(person.id);
        return next;
      });
    }
  };
  const toggleMemberBlock = async (person: ProfilePerson, isBlocked: boolean) => {
    if (pendingBlockIdsRef.current.has(person.id)) return;
    pendingBlockIdsRef.current.add(person.id);
    setPendingBlockIds((pending) => new Set(pending).add(person.id));
    try {
      if (isBlocked) {
        await actions.unblockMember(person.id);
        ui.toast(`Unblocked ${person.name.split(' ')[0]}`, 'They will not be followed automatically.');
      } else {
        await actions.blockMember(person.id);
        ui.toast(`Blocked ${person.name.split(' ')[0]}`, 'Their follow was removed; they cannot follow you again.');
      }
    } catch {
      ui.toast(isBlocked ? 'Could not unblock member' : 'Could not block member', 'Please retry in a moment');
    } finally {
      pendingBlockIdsRef.current.delete(person.id);
      setPendingBlockIds((pending) => {
        const next = new Set(pending);
        next.delete(person.id);
        return next;
      });
    }
  };
  const listTitle = openList === 'followers' ? 'Followers' : openList === 'following' ? 'Following' : openList === 'blocked' ? 'Blocked accounts' : 'Rated';
  const pins = user.profilePins;
  const move = (i: number, d: number) => {
    const n = [...pins]; const j = i + d; if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]]; actions.setProfilePins(n);
  };

  return (
    <Localized>
    <div style={{ background: t.bg, color: t.ink }} className={cn('min-h-[100dvh] transition-colors duration-500', t.dark && 'dark')}>
      {/* banner */}
      <div className="relative">
        <div className="grid h-[210px] grid-cols-[1.3fr_1fr_0.8fr] gap-[3px] md:h-[280px] md:rounded-b-[26px] md:overflow-hidden">
          {[0, 1, 2].map((i) => <Img key={i} src={user.banner[i] ?? user.banner[0] ?? img('m-flatlay')} alt="" className={cn('h-full', i === 1 && 'translate-y-0')} />)}
        </div>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2">
          {!isMe ? <BackBar transparent /> : <span />}
          {isMe && (
            <Link href="/profile/edit" data-testid="link-edit-profile-icon" aria-label={tr('Edit profile')} className="m-2 flex h-11 w-11 items-center justify-center rounded-full bg-ivory/85 text-espresso backdrop-blur"><Settings2 className="h-4 w-4" /></Link>
          )}
        </div>
      </div>

      <div className="relative px-5">
        <div className="-mt-12 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-full p-1" style={{ background: t.bg }}>
            <Avatar user={social.data?.profile ? memberAsUser(social.data.profile, user) : user} size={92} />
          </motion.div>
          <div className="flex items-center gap-2 pb-2">
            {isMe ? (
              <>
                <Link href="/profile/edit" data-testid="button-edit-profile" className="inline-flex h-10 items-center gap-2 rounded-full border px-5 text-[13px] font-semibold" style={{ borderColor: `${t.ink}30` }}>
                  <Pencil className="h-3.5 w-3.5" /> Edit Profile
                </Link>
                <Link href="/my-member-reports" data-testid="link-my-member-reports" className="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold" style={{ borderColor: `${t.ink}30` }}>
                  <FileText className="h-3.5 w-3.5" /> My reports
                </Link>
              </>
            ) : !isMe ? (
              <>
                {socialMemberId && <button onClick={() => void toggleProfileFollow()} disabled={pendingProfileFollow} aria-pressed={followed} data-testid={`button-follow-${user.id}`}
                  className="inline-flex h-10 items-center gap-2 rounded-full px-6 text-[13px] font-semibold transition active:scale-95 disabled:cursor-wait disabled:opacity-60"
                  style={followed ? { border: `1px solid ${t.ink}40` } : { background: t.accent, color: t.dark ? t.bg : '#FAF7F2' }}>
                  {followed && <Check className="h-3.5 w-3.5" />}{followed ? 'Following' : 'Follow'}
                </button>}
                {canBlockProfile && (
                  <ProfileMemberBlockButton
                    person={user}
                    isBlocked={isBlockedByViewer}
                    isPending={pendingBlockIds.has(user.id)}
                    onToggle={() => toggleMemberBlock(user, isBlockedByViewer)}
                    testId={`button-profile-${isBlockedByViewer ? 'unblock' : 'block'}-${user.id}`}
                  />
                )}
                <ReportMemberButton memberId={user.id} memberName={profileName} />
              </>
            ) : null}
          </div>
        </div>
        <h1 className="mt-3 break-anywhere text-[30px] font-normal leading-[1.02] min-[380px]:text-[34px]" data-testid="text-profile-name">{profileName}</h1>
        <div className="mt-1 text-[13px] opacity-70">@{profileHandle} &middot; {user.vibe}</div>
        <p className="serif mt-3 max-w-[460px] text-[18px] italic leading-snug" data-testid="text-profile-bio">{user.bio}</p>
        <ProfileLinks links={user.profileLinks} ink={t.ink} />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {profileTraitTags(user.beautyTraits, tr).map(({ key, text }) => <span key={key} className="rounded-[4px] px-2 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.12em]" style={{ background: t.dark ? t.soft : `${t.accent}26` }}>{text}</span>)}
        </div>
        <ProfileCounts
          followerCount={followerCount}
          followingCount={followingCount}
          ratedCount={ratedCount}
          onOpenList={openProfileList}
          blockedCount={social.data?.blocked.length ?? 0}
          onOpenBlocked={isMe && socialMemberId ? () => openProfileList('blocked') : undefined}
        />
        {socialMemberId && social.isError && (
          <p role="alert" className="mt-3 flex items-center justify-between gap-3 text-[12px] text-cocoa" data-testid="status-profile-social-error">
            <span>Follower counts could not load.</span>
            <button onClick={() => void social.refetch()} className="min-h-10 font-semibold underline underline-offset-4">Retry</button>
          </p>
        )}
      </div>

      {/* top shelf */}
      <section className="mt-8">
        <div className="mb-3 flex items-end justify-between px-5">
          <div><div className="eyebrow opacity-70">The five</div><h2 className="text-[24px] leading-none">{isMe ? 'My' : `${user.name.split(' ')[0]}'s`} Top Shelf</h2></div>
          {isMe && <button onClick={() => ui.open({ t: 'topShelf' })} className="text-[12.5px] font-semibold underline underline-offset-4" data-testid="button-edit-topshelf">Edit and reorder</button>}
        </div>
        <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-2">
          {user.topShelf.map((id, i) => {
            const p = productMap[id];
            if (!p) return null;
            return (
              <Link key={id} href={`/product/${id}`} className="w-[132px] shrink-0 snap-start md:w-[160px]" data-testid={`card-topshelf-${id}`}>
                <div className="relative">
                  <Img src={p.img} alt={p.name} ratio={1.3} className="rounded-[14px]" />
                  <span className="serif absolute left-2 top-1 text-[34px] italic leading-none text-ivory drop-shadow">{i + 1}</span>
                </div>
                <div className="mt-1.5 truncate text-[12px] opacity-80">{p.name}</div>
              </Link>
            );
          })}
          {isMe && user.topShelf.length < 5 && (
            <button onClick={() => ui.open({ t: 'topShelf' })} className="flex aspect-[1/1.3] w-[132px] shrink-0 items-center justify-center rounded-[14px] border border-dashed border-current/30" data-testid="button-topshelf-add"><Plus className="h-5 w-5 opacity-60" /></button>
          )}
        </div>
      </section>

      {/* featured board */}
      {featured && (
        <section className="mt-6 px-5">
          <Link href={`/board/${featured.id}`} className="flex items-center gap-4 rounded-[20px] p-3" style={{ background: t.dark ? t.soft : `${t.accent}1f` }} data-testid="link-featured-board">
            <BoardCover board={featured} className="w-[132px] shrink-0 rounded-[12px]" />
            <div className="min-w-0">
              <div className="eyebrow opacity-70">Featured board</div>
              <div className="serif text-[22px] leading-tight">{featured.title}</div>
              <div className="mt-1 line-clamp-2 text-[12.5px] opacity-75">{featured.desc}</div>
            </div>
          </Link>
        </section>
      )}

      {/* tabs */}
      <div className="sticky top-0 z-20 mt-8 backdrop-blur-md" style={{ background: `${t.bg}e6` }}>
        <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-current/10 px-3">
          {TABS.map((x) => (
            <button key={x} onClick={() => setTab(x)} className={cn('relative min-h-12 shrink-0 px-3 py-3.5 text-[13px] font-semibold transition', tab === x ? 'opacity-100' : 'opacity-50')} data-testid={`tab-profile-${x}`}>
              {x}
              {tab === x && <motion.span layoutId={`ptab-${user.id}`} className="absolute inset-x-3 -bottom-px h-[2px] rounded-full" style={{ background: t.accent }} />}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="px-4 pb-10 pt-5">
          {tab === 'Moodboard' && (
            <>
              {isMe && (
                <div className="mb-4 flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => ui.open({ t: 'addPin', toProfile: true })} data-testid="button-add-profile-pin"><Plus className="h-3.5 w-3.5" /> Add pin</Btn>
                  <Btn size="sm" variant="line" className="!text-current" onClick={() => setArrange((a) => !a)} data-testid="button-arrange-pins">
                    {arrange ? <><Check className="h-3.5 w-3.5" /> Done</> : <><GripVertical className="h-3.5 w-3.5" /> Arrange</>}
                  </Btn>
                </div>
              )}
              {pins.length === 0 ? (
                <Empty title="A blank canvas for your beauty era." line={isMe ? 'Pin a photo, a product, a note to self.' : undefined} img={img('m-peony')} />
              ) : (
                <Masonry>
                  {pins.map((pin, i) => (
                    <PinCard key={pin.id} pin={pin} onOpen={() => (arrange ? undefined : setOpenPin(pin))} overlay={arrange ? (
                      <div className="absolute inset-0 flex items-start justify-end gap-1 rounded-[14px] bg-espresso/25 p-2">
                        <button onClick={() => move(i, -1)} disabled={i === 0} className="flex h-10 w-10 items-center justify-center rounded-full bg-ivory text-espresso disabled:opacity-30" data-testid={`button-pin-up-${pin.id}`}><ArrowUp className="h-4 w-4" /></button>
                        <button onClick={() => move(i, 1)} disabled={i === pins.length - 1} className="flex h-10 w-10 items-center justify-center rounded-full bg-ivory text-espresso disabled:opacity-30" data-testid={`button-pin-down-${pin.id}`}><ArrowDown className="h-4 w-4" /></button>
                        <button onClick={() => { actions.removeProfilePin(pin.id).then(() => ui.toast('Pin removed'), (err) => ui.toast('Could not remove pin', entryErrorMessage(err))); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-ivory text-destructive" data-testid={`button-pin-remove-${pin.id}`}><Trash2 className="h-4 w-4" /></button>
                        <span className="serif absolute bottom-2 left-3 text-[28px] italic text-ivory drop-shadow">{i + 1}</span>
                      </div>
                    ) : undefined} />
                  ))}
                </Masonry>
              )}
            </>
          )}
          {tab === 'Boards' && (
            <>
              {isMe && <Btn size="sm" className="mb-4" onClick={() => nav('/boards/new')} data-testid="button-profile-new-board"><Plus className="h-3.5 w-3.5" /> New board</Btn>}
              {ownedBoards.length ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-6 lg:grid-cols-3">
                  {ownedBoards.map((board) => <BoardCard key={board.id} board={board} />)}
                </div>
              ) : (
                <Empty title={isMe ? 'Your boards will live here.' : 'No boards yet.'} line={isMe ? 'Create a community board to collect the things you love.' : undefined}
                  action={isMe ? <Btn size="sm" onClick={() => nav('/boards/new')}>Create your first board</Btn> : undefined} />
              )}
            </>
          )}
          {tab === 'My Shelf' && <ShelfView user={user} editable={isMe} />}
          {tab === 'Reviews' && (
            <>
              {isMe && reviewImportError && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-blush/70 p-3 text-[12.5px]" data-testid="status-review-import-error">
                <span>Some older reviews could not sync. They are still saved in this browser.</span>
                <button onClick={retryReviewImport} className="min-h-10 font-semibold underline underline-offset-4" data-testid="button-retry-review-import">Retry sync</button>
              </div>}
              {reviewsError && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-blush/70 p-3 text-[12.5px]" data-testid="status-reviews-load-error">
                <span>Shared reviews could not load. Refresh to try again.</span>
                <button onClick={() => void refreshReviews()} className="min-h-10 font-semibold underline underline-offset-4" data-testid="button-retry-shared-reviews">Retry</button>
              </div>}
              {myReviews.length ? <div className="grid gap-3 md:grid-cols-2">{myReviews.map((r) => <ReviewCard key={r.id} r={r} showProduct mine={isMe} onEdit={isMe ? () => ui.open({ t: 'rate', pid: r.productId }) : undefined} />)}</div>
                : <Empty title="No reviews yet." line={isMe ? 'Rate something you used this morning.' : undefined} action={isMe ? <Btn size="sm" onClick={() => ui.open({ t: 'pick', then: 'rate' })}>Rate a product</Btn> : undefined} />}
            </>
          )}
          {tab === 'Looks' && (
            <>
              {isMe && <Link href="/looks/new" className="mb-4 inline-flex h-8 items-center gap-1.5 rounded-full bg-espresso px-3 text-[12.5px] font-semibold text-ivory" data-testid="link-new-look"><Plus className="h-3.5 w-3.5" /> New look</Link>}
              {myLooks.length ? (
                <Masonry>
                  {myLooks.map((l, i) => (
                    <Link key={l.id} href={`/look/${l.id}`} className="block" data-testid={`card-profile-look-${l.id}`}>
                      <Img src={l.img} alt={l.title} ratio={i % 2 ? 1.15 : 1.4} className="rounded-[14px]" />
                      <div className="serif mt-1.5 text-[16px]">{l.title}</div>
                      <div className="eyebrow text-[9px] opacity-70">{l.occasion}</div>
                    </Link>
                  ))}
                </Masonry>
              ) : <Empty title="No looks yet." line="A face, and the products that made it." />}
            </>
          )}
        </motion.div>
      </AnimatePresence>
      <PinDetail pin={openPin} onClose={() => setOpenPin(null)} onRemove={isMe && openPin ? () => actions.removeProfilePin(openPin.id) : undefined}
        onVisibility={isMe && openPin ? (v) => actions.updateProfilePin(openPin.id, { visibility: v }) : undefined} />
      <Sheet open={openList !== null} onClose={closeProfileList} kicker={`@${profileHandle}`} title={listTitle}>
        <label className="relative my-3 block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-45" />
          <input
            type="search"
            value={listSearch}
            onChange={(event) => setListSearch(event.target.value)}
             placeholder={tr(openList === 'rated' ? 'Search products and reviews' : `Search ${openList ?? 'people'}`)}
             aria-label={tr(`Search ${listTitle.toLocaleLowerCase()}`)}
            className="inp min-h-11 w-full rounded-xl border border-espresso/15 bg-white/60 py-2 pl-10 pr-3 text-espresso placeholder:text-cocoa focus:outline-none focus:ring-2 focus:ring-rosedeep/40"
            data-testid={`input-profile-${openList ?? 'list'}-search`}
          />
        </label>
        {isMe && openList === 'followers' && (
          <p className="mb-3 rounded-xl bg-blush/50 px-3 py-2 text-[12px] leading-relaxed text-cocoa">
            Remove only removes the current follow. Block also prevents future follows and removes any follow between you.
          </p>
        )}
        {isMe && openList === 'blocked' && (
          <p className="mb-3 rounded-xl bg-blush/50 px-3 py-2 text-[12px] leading-relaxed text-cocoa">
            Blocked accounts cannot follow you or be followed by you. Unblocking does not restore old follows.
          </p>
        )}
        {openList === 'rated' ? (
          ratedInOpenList.length ? <div className="divide-y divide-espresso/10">
            {ratedInOpenList.map((review) => {
              const product = productMap[review.productId];
              if (!product) return null;
              return (
                <Link key={review.id} href={`/product/${product.id}`} onClick={closeProfileList} className="flex min-h-[76px] items-center gap-3 py-3" data-testid={`link-profile-rated-${product.id}`}>
                  <Img src={product.img} alt="" className="h-14 w-14 shrink-0 rounded-[12px]" />
                  <span className="min-w-0 flex-1">
                    <span className="eyebrow block truncate">{product.brand}</span>
                    <span className="block truncate text-[14px] font-medium">{product.name}</span>
                    <span className="mt-1 flex items-center gap-2"><Stars value={review.rating} size={10} /><span className="text-[11px] opacity-60">{ratedReviewVisibilityLabel(review)}</span></span>
                  </span>
                  <span aria-hidden className="text-lg opacity-40">›</span>
                </Link>
              );
            })}
          </div> : (
            <ProfileListEmpty list="rated" search={listSearch} followers={followerCount} following={followingCount} />
          )
        ) : (
          <ProfileMemberListContent
            list={openList === 'following' ? 'following' : openList === 'blocked' ? 'blocked' : 'followers'}
            isPending={!!socialMemberId && social.isPending}
            isError={!!socialMemberId && social.isError}
            hasData={!!social.data}
            onRetry={() => void social.refetch()}
          >
            {peopleInOpenList.length ? <div className="divide-y divide-espresso/10">
              {peopleInOpenList.map((person) => (
                <div key={person.id} data-testid={`row-profile-person-${person.id}`}>
                  <div className="flex min-h-[68px] items-center gap-3 py-2">
                    <Link href={person.id === ME_ID ? '/profile' : `/u/${person.id}`} onClick={closeProfileList} className="flex min-w-0 flex-1 items-center gap-3 py-1" data-testid={`link-profile-person-${person.id}`}>
                      <Avatar user={person} size={42} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{person.name}</span>
                        <span className="block truncate text-[12px] opacity-65">@{person.handle}</span>
                      </span>
                      <span aria-hidden className="text-lg opacity-40">›</span>
                    </Link>
                    {socialMemberId && social.data && person.id !== ME_ID && person.id !== authMemberId && (
                      openList === 'blocked' ? (
                        <ProfileMemberBlockButton
                          person={person}
                          isBlocked
                          isPending={pendingBlockIds.has(person.id)}
                          onToggle={() => toggleMemberBlock(person, true)}
                        />
                      ) : (
                        <>
                          <ProfileMemberFollowButton
                            list={openList === 'following' ? 'following' : 'followers'}
                            person={person}
                            isFollowing={following.includes(person.id)}
                            isPending={pendingListFollowIds.has(person.id)}
                            onToggle={() => toggleListFollow(person)}
                          />
                          <ReportMemberButton memberId={person.id} memberName={person.name} compact />
                          {isMe && openList === 'followers' && socialMemberId === authMemberId && (
                            <>
                              <ProfileMemberRemoveFollowerButton
                                person={person}
                                isPending={pendingRemoveFollowerIds.has(person.id)}
                                onRemove={() => removeFollower(person)}
                              />
                              <ProfileMemberBlockButton
                                person={person}
                                isBlocked={false}
                                isPending={pendingBlockIds.has(person.id)}
                                onToggle={() => toggleMemberBlock(person, false)}
                              />
                            </>
                          )}
                        </>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div> : (
              <ProfileListEmpty list={openList ?? 'followers'} search={listSearch} followers={followerCount} following={followingCount} />
            )}
          </ProfileMemberListContent>
        )}
      </Sheet>
    </div>
    </Localized>
  );
}
