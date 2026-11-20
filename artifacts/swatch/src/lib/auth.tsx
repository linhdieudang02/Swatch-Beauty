import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useLocation, Link, Redirect } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAppAccessQueryKey, useGetAppAccess } from '@workspace/api-client-react';
import { FeedbackHelpSheet } from '@/components/feedback-help';
import { AuthForms } from '@/components/auth-forms';
import { authClient, useUser } from './auth-client';

export { basePath } from './auth-client';

// Better Auth owns the live session store; no provider keys belong in the UI.
export function AuthProvider({ children }: { children: ReactNode }) {
  return children;
}

export function AuthReady({ children }: { children: ReactNode }) {
  const { isLoaded, user, error, refetch } = useUser();
  const queryClient = useQueryClient();
  const account = user?.id ?? 'guest';
  const [preparedAccount, setPreparedAccount] = useState<string | null>(null);
  useEffect(() => {
    if (!isLoaded || error) return;
    // Unmount the previous account and clear its queries before mounting the new.
    queryClient.clear();
    setPreparedAccount(account);
  }, [isLoaded, account, error, queryClient]);
  if (error) return <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ivory p-6 text-center text-cocoa" role="alert">
    <p>We couldn’t check your account. Your saved beauty space has not been changed.</p>
    <button className="rounded-full bg-espresso px-6 py-3 text-ivory" onClick={() => void refetch()}>Try again</button>
  </div>;
  if (!isLoaded || preparedAccount !== account) return <div className="flex min-h-screen items-center justify-center bg-ivory text-cocoa" role="status">Loading Swatch…</div>;
  return children;
}

export function RequireAccount({ children }: { children: ReactNode }) {
  const { isSignedIn } = useUser();
  return isSignedIn ? children : <Redirect to="/sign-in" />;
}

type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password' | 'reset-password' | 'verify-email';
export function AuthPage({ signup = false, mode }: { signup?: boolean; mode?: AuthMode }) {
  const { isSignedIn } = useUser();
  const selected = mode ?? (signup ? 'sign-up' : 'sign-in');
  useEffect(() => {
    const title = {
      'sign-in': 'Log in', 'sign-up': 'Join Swatch', 'forgot-password': 'Recover your account',
      'reset-password': 'Set a new password', 'verify-email': 'Verify your email',
    }[selected];
    document.title = `${title} · Swatch`;
  }, [selected]);
  if (isSignedIn && selected !== 'reset-password') return <Redirect to="/feed" />;
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-ivory px-4 py-10">
    <Link href="/" className="mb-6 text-sm font-semibold text-cocoa hover:underline">← Back to Swatch</Link>
    <AuthForms key={selected} mode={selected} />
    <p className="mt-6 max-w-sm text-center text-xs leading-5 text-cocoa">Your shelf, reviews, and boards are saved in this browser only. Account login does not sync them between devices.</p>
  </div>;
}

export function AccountMenu() {
  const { user, isSignedIn } = useUser();
  const [location, navigate] = useLocation();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackPath, setFeedbackPath] = useState('/');
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const access = useGetAppAccess({ query: { queryKey: getGetAppAccessQueryKey(), enabled: isSignedIn, staleTime: 30_000 } });
  useEffect(() => { if (detailsRef.current) detailsRef.current.open = false; }, [location]);
  if (!isSignedIn || !user) return <Link href="/sign-in" data-testid="link-login" className="rounded-full bg-espresso px-5 py-2 text-sm font-semibold text-ivory">Log in</Link>;
  const closeMenu = () => { if (detailsRef.current) detailsRef.current.open = false; };
  const item = 'flex min-h-11 items-center text-sm font-semibold md:min-h-9';
  async function logout() {
    setSigningOut(true); setSignOutError('');
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error('Sign-out failed');
      navigate('/', { replace: true });
    } catch { setSignOutError('Could not log out. Please retry.'); }
    finally { setSigningOut(false); }
  }
  return <>
    <details ref={detailsRef} className="relative">
      <summary className="cursor-pointer list-none rounded-full border border-espresso/15 bg-cream px-4 py-2 text-sm font-semibold" data-testid="button-account">
        {user.name?.split(' ')[0] || 'My account'} <span aria-hidden>⌄</span>
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-2xl border border-espresso/10 bg-ivory p-4 shadow-lg">
        <p className="font-semibold" data-testid="account-name">{user.name || 'My account'}</p>
        <p className="mt-1 break-all text-xs text-cocoa" data-testid="account-email">{user.email}</p>
        <div className="mt-3 flex flex-col">
          <Link href="/profile" onClick={closeMenu} data-testid="link-my-profile" className={item}>My profile</Link>
          <Link href="/profile/edit" onClick={closeMenu} data-testid="link-settings" className={item}>Settings</Link>
          <button type="button" data-testid="button-feedback-help" className={`${item} text-left`} onClick={() => { setFeedbackPath(location); closeMenu(); setFeedbackOpen(true); }}>Feedback & help</button>
          {access.data?.canAdmin && <Link href="/admin" onClick={closeMenu} data-testid="link-admin" className={item}>Admin dashboard</Link>}
          {access.data?.canReview && <Link href="/product-reports" onClick={closeMenu} data-testid="link-product-reports" className={item}>Product reports</Link>}
          {access.data?.canReview && <Link href="/purchase-link-reviews" onClick={closeMenu} data-testid="link-purchase-link-reviews" className={item}>Purchase link reviews</Link>}
          <button type="button" disabled={signingOut} data-testid="button-logout" onClick={() => void logout()} className={`${item} mt-1 text-left text-[#864552] disabled:opacity-50`}>{signingOut ? 'Logging out…' : 'Log out'}</button>
          {signOutError && <p role="alert" className="text-xs text-red-800">{signOutError}</p>}
        </div>
      </div>
    </details>
    <FeedbackHelpSheet key={user.id} open={feedbackOpen} onClose={() => setFeedbackOpen(false)} pagePath={feedbackPath} />
  </>;
}
