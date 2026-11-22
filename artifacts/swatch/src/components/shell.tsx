import { type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { motion } from 'framer-motion';
import { Compass, Rss, LayoutGrid, Plus, UserRound, Archive } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useStore } from '@/lib/store';
import { Avatar } from './kit';
import { useUI } from './ui';
import { AccountMenu } from '@/lib/auth';
import { useUser } from '@clerk/react';
import { useLanguage } from '@/lib/i18n';

const TABS = [
  { href: '/', label: 'Feed', icon: Rss, match: (l: string) => l === '/' || l === '/feed' },
  { href: '/discover', label: 'Discover', icon: Compass, match: (l: string) => l.startsWith('/discover') || l.startsWith('/aesthetic') },
  { href: '/boards', label: 'Boards', icon: LayoutGrid, match: (l: string) => l.startsWith('/board') },
  { href: '/profile', label: 'Profile', icon: UserRound, match: (l: string) => l.startsWith('/profile') },
];

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('serif text-[26px] italic leading-none tracking-tight', className)}>Swatch<span className="text-rose">.</span></span>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const ui = useUI();
  const { me, migrationError, retryMigration, entriesError, refreshEntries } = useStore();
  const { isSignedIn } = useUser();
  const { t } = useLanguage();
  return (
    <div className="min-h-[100dvh] bg-ivory text-espresso">
      {/* desktop rail */}
      <aside className="swatch-desktop-rail fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-espresso/8 bg-ivory px-5 py-7 md:flex">
        <Link href="/" data-testid="link-logo"><Wordmark className="text-[34px]" /></Link>
        <p className="serif mt-1 text-[13px] italic text-cocoa">a vanity, a diary, a moodboard</p>
        <nav className="mt-10 flex flex-col gap-1">
          {TABS.filter((tab) => tab.href !== '/profile' && tab.href !== '/boards').map((tab) => {
            const on = tab.match(loc);
            return (
              <Link key={tab.href} href={tab.href} data-testid={`link-nav-${tab.label.toLowerCase()}`}
                className={cn('flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-semibold transition', on ? 'bg-blush text-espresso' : 'text-cocoa hover:bg-espresso/[0.04]')}>
                <tab.icon className="h-[18px] w-[18px]" strokeWidth={on ? 2 : 1.6} /> {t(tab.label)}
              </Link>
            );
          })}
          <Link href="/shelf" data-testid="link-nav-shelf" className={cn('flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-semibold transition', loc.startsWith('/shelf') ? 'bg-blush' : 'text-cocoa hover:bg-espresso/[0.04]')}>
            <Archive className="h-[18px] w-[18px]" strokeWidth={1.6} /> {t('My Shelf')}
          </Link>
          <Link href="/profile" data-testid="link-nav-profile" aria-current={loc.startsWith('/profile') ? 'page' : undefined}
            className={cn('flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-semibold transition', loc.startsWith('/profile') ? 'bg-blush text-espresso' : 'text-cocoa hover:bg-espresso/[0.04]')}>
            <UserRound className="h-[18px] w-[18px]" strokeWidth={loc.startsWith('/profile') ? 2 : 1.6} /> {t('Profile')}
          </Link>
        </nav>
          <button onClick={() => ui.open({ t: 'create' })} data-testid="button-create-desktop" aria-label={t('New entry')} className="mt-6 flex items-center justify-center gap-2 rounded-full bg-espresso py-3 text-[14px] font-semibold text-ivory transition active:scale-95">
          <Plus className="h-4 w-4" /> {t('New entry')}
        </button>
        {isSignedIn && <Link href="/profile" data-testid="link-profile-card" aria-label="View your profile"
          aria-current={loc.startsWith('/profile') ? 'page' : undefined}
          className={cn('mt-auto flex items-center gap-3 rounded-[16px] p-3 transition hover:bg-blush focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose', loc.startsWith('/profile') ? 'bg-blush' : 'bg-cream')}>
          <Avatar user={me} size={38} />
          <div className="min-w-0"><div className="truncate text-[13px] font-semibold">{me.name}</div><div className="truncate text-[12px] text-cocoa">@{me.handle}</div></div>
        </Link>}
      </aside>

      <main className="swatch-main min-w-0 md:pl-[232px]">
        <header className="relative z-50 flex min-h-14 items-center justify-between gap-3 border-b border-espresso/8 px-4 pb-2.5 pt-[max(10px,env(safe-area-inset-top))] sm:px-5 md:min-h-16 md:px-8 md:py-3">
          <Link href="/" aria-label="Swatch feed" className="swatch-phone-logo shrink-0 md:hidden"><Wordmark className="text-[24px]" /></Link>
          <span className="swatch-desktop-caption hidden max-w-[65%] text-xs text-cocoa md:inline">{isSignedIn ? t('Your beauty space') : t('Makeup, skincare, haircare & fragrance')}</span>
          <div className="min-w-0 max-w-[55%] [&_summary]:max-w-full [&_summary]:truncate"><AccountMenu /></div>
        </header>
        <motion.div key={loc} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-[1180px] pb-nav">
          {isSignedIn && (migrationError || entriesError) && (
            <div role="alert" className="mx-4 my-3 rounded-xl border border-rosedeep/20 bg-blush/70 p-3 text-[13px] text-espresso" data-testid="status-entry-sync-error">
              <p>{migrationError || t('Entries could not load. Your saved content has not been deleted.')}</p>
              <button className="mt-2 min-h-10 font-semibold underline underline-offset-4" onClick={() => void (migrationError ? retryMigration() : refreshEntries())}>{t('Retry sync')}</button>
            </div>
          )}
          {children}
        </motion.div>
      </main>

      {/* mobile tab bar */}
      <nav aria-label={t('Main navigation')} className="swatch-phone-tabs fixed inset-x-0 bottom-0 z-40 border-t border-espresso/8 bg-ivory/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="mx-auto grid h-[64px] max-w-[560px] grid-cols-5 items-center px-[max(4px,env(safe-area-inset-left))] pr-[max(4px,env(safe-area-inset-right))]">
          {TABS.slice(0, 2).map((tab) => <TabItem key={tab.href} {...tab} label={t(tab.label)} testLabel={tab.label} on={tab.match(loc)} />)}
          <div className="flex justify-center">
            <button onClick={() => ui.open({ t: 'create' })} data-testid="button-create" aria-label={t('New entry')}
              className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-espresso text-ivory shadow-md transition active:scale-90">
              <Plus className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>
          <TabItem href="/shelf" label={t('Shelf')} testLabel="Shelf" icon={Archive} on={loc.startsWith('/shelf')} />
          <TabItem {...TABS[3]} label={t(TABS[3].label)} testLabel={TABS[3].label} on={TABS[3].match(loc)} />
        </div>
      </nav>
    </div>
  );
}

function TabItem({ href, label, testLabel = label, icon: Icon, on }: { href: string; label: string; testLabel?: string; icon: typeof Rss; on: boolean }) {
  return (
    <Link href={href} data-testid={`link-tab-${testLabel.toLowerCase()}`} aria-current={on ? 'page' : undefined} className="relative flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 rounded-[12px] py-1.5 transition active:scale-95">
      <Icon className={cn('h-[21px] w-[21px] transition', on ? 'text-espresso' : 'text-cocoa')} strokeWidth={on ? 2 : 1.5} />
      <span className={cn('max-w-full truncate text-[10.5px] font-semibold tracking-wide', on ? 'text-espresso' : 'text-cocoa')}>{label}</span>
      {on && <motion.span layoutId="tabdot" className="absolute -top-px h-[2px] w-6 rounded-full bg-rose" />}
    </Link>
  );
}
