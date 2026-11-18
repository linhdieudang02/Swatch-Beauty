import { type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { motion } from 'framer-motion';
import { Compass, Home, LayoutGrid, Plus, UserRound, Archive } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useStore } from '@/lib/store';
import { Avatar } from './kit';
import { useUI } from './ui';
import { AccountMenu } from '@/lib/auth';
import { useUser } from '@clerk/react';

const TABS = [
  { href: '/', label: 'Home', icon: Home, match: (l: string) => l === '/' || l === '/feed' },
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
  const { me } = useStore();
  const { isSignedIn } = useUser();
  return (
    <div className="min-h-[100dvh] bg-ivory text-espresso">
      {/* desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-espresso/8 bg-ivory px-5 py-7 md:flex">
        <Link href="/" data-testid="link-logo"><Wordmark className="text-[34px]" /></Link>
        <p className="serif mt-1 text-[13px] italic text-cocoa">a vanity, a diary, a moodboard</p>
        <nav className="mt-10 flex flex-col gap-1">
          {TABS.filter((t) => t.href !== '/profile').map((t) => {
            const on = t.match(loc);
            return (
              <Link key={t.href} href={t.href} data-testid={`link-nav-${t.label.toLowerCase()}`}
                className={cn('flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-semibold transition', on ? 'bg-blush text-espresso' : 'text-cocoa hover:bg-espresso/[0.04]')}>
                <t.icon className="h-[18px] w-[18px]" strokeWidth={on ? 2 : 1.6} /> {t.label}
              </Link>
            );
          })}
          <Link href="/shelf" data-testid="link-nav-shelf" className={cn('flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-semibold transition', loc.startsWith('/shelf') ? 'bg-blush' : 'text-cocoa hover:bg-espresso/[0.04]')}>
            <Archive className="h-[18px] w-[18px]" strokeWidth={1.6} /> My Shelf
          </Link>
        </nav>
        <button onClick={() => ui.open({ t: 'create' })} data-testid="button-create-desktop" className="mt-6 flex items-center justify-center gap-2 rounded-full bg-espresso py-3 text-[14px] font-semibold text-ivory transition active:scale-95">
          <Plus className="h-4 w-4" /> New entry
        </button>
        {isSignedIn && <Link href="/profile" data-testid="link-profile-card" aria-label="View your profile"
          aria-current={loc.startsWith('/profile') ? 'page' : undefined}
          className={cn('mt-auto flex items-center gap-3 rounded-[16px] p-3 transition hover:bg-blush focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose', loc.startsWith('/profile') ? 'bg-blush' : 'bg-cream')}>
          <Avatar user={me} size={38} />
          <div className="min-w-0"><div className="truncate text-[13px] font-semibold">{me.name}</div><div className="truncate text-[12px] text-cocoa">@{me.handle}</div></div>
        </Link>}
      </aside>

      <main className="md:pl-[232px]">
        <header className="relative z-50 flex min-h-16 items-center justify-between border-b border-espresso/8 px-5 py-3 md:px-8">
          <span className="max-w-[65%] text-xs text-cocoa">{isSignedIn ? 'Your beauty space' : 'Makeup, skincare & haircare'}</span>
          <AccountMenu />
        </header>
        <motion.div key={loc} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-[1180px] pb-nav">
          {children}
        </motion.div>
      </main>

      {/* mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-espresso/8 bg-ivory/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="mx-auto grid h-[68px] max-w-[520px] grid-cols-5 items-center">
          {TABS.slice(0, 2).map((t) => <TabItem key={t.href} {...t} on={t.match(loc)} />)}
          <div className="flex justify-center">
            <button onClick={() => ui.open({ t: 'create' })} data-testid="button-create" aria-label="Create"
              className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-espresso text-ivory shadow-md transition active:scale-90">
              <Plus className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>
          {TABS.slice(2).map((t) => <TabItem key={t.href} {...t} on={t.match(loc)} />)}
        </div>
      </nav>
    </div>
  );
}

function TabItem({ href, label, icon: Icon, on }: { href: string; label: string; icon: typeof Home; on: boolean }) {
  return (
    <Link href={href} data-testid={`link-tab-${label.toLowerCase()}`} className="relative flex flex-col items-center gap-1 py-2">
      <Icon className={cn('h-[21px] w-[21px] transition', on ? 'text-espresso' : 'text-cocoa/70')} strokeWidth={on ? 2 : 1.5} />
      <span className={cn('text-[10.5px] font-semibold tracking-wide', on ? 'text-espresso' : 'text-cocoa/70')}>{label}</span>
      {on && <motion.span layoutId="tabdot" className="absolute -top-px h-[2px] w-6 rounded-full bg-rose" />}
    </Link>
  );
}
