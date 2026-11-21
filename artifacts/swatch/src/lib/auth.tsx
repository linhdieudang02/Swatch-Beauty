import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { useLocation, Link, Redirect } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAppAccessQueryKey, useGetAppAccess } from '@workspace/api-client-react';
import { FeedbackHelpSheet } from '@/components/feedback-help';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
export const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function stripBase(path: string) {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY');

const clerkAppearance = {
  theme: 'simple' as const,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#864552',
    colorForeground: '#382c27',
    colorMutedForeground: '#736159',
    colorBackground: '#fffdf9',
    colorInput: '#ffffff',
    colorInputForeground: '#382c27',
    colorDanger: '#aa253d',
    colorNeutral: '#382c27',
    fontFamily: 'Manrope, "Noto Sans", sans-serif',
    borderRadius: '1rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#fffdf9] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-sm',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#382c27]',
    headerSubtitle: 'text-[#736159]',
    socialButtonsBlockButtonText: 'text-[#382c27]',
    formFieldLabel: 'text-[#382c27]',
    footerActionLink: 'text-[#864552]',
    footerActionText: 'text-[#736159]',
    dividerText: 'text-[#736159]',
    identityPreviewEditButton: 'text-[#864552]',
    formFieldSuccessText: 'text-[#32654c]',
    alertText: 'text-[#aa253d]',
    logoImage: 'h-12',
    formButtonPrimary: 'bg-[#864552] text-white',
    formFieldInput: 'bg-white text-[#382c27]',
  },
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    signInFallbackRedirectUrl={`${basePath}/feed`}
    signUpFallbackRedirectUrl={`${basePath}/feed`}
    localization={{
      signIn: { start: { title: 'Welcome back', subtitle: 'Log in to your Swatch account' } },
      signUp: { start: { title: 'Join Swatch', subtitle: 'Make space for your beauty favorites' } },
    }}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >{children}</ClerkProvider>;
}

export function AuthReady({ children }: { children: ReactNode }) {
  const { isLoaded, user } = useUser();
  const queryClient = useQueryClient();
  const account = user?.id ?? 'guest';
  const [preparedAccount, setPreparedAccount] = useState<string | null>(null);
  useEffect(() => {
    if (!isLoaded) return;
    queryClient.clear();
    setPreparedAccount(account);
  }, [isLoaded, account, queryClient]);
  if (!isLoaded || preparedAccount !== account) {
    return <div className="flex min-h-screen items-center justify-center bg-ivory text-cocoa" role="status">Loading Swatch…</div>;
  }
  return children;
}

export function RequireAccount({ children }: { children: ReactNode }) {
  const { isSignedIn } = useUser();
  return isSignedIn ? children : <Redirect to="/sign-in" />;
}

export function AuthPage({ signup = false }: { signup?: boolean }) {
  const { isSignedIn } = useUser();
  useEffect(() => { document.title = signup ? 'Join Swatch' : 'Log in · Swatch'; }, [signup]);
  if (isSignedIn) return <Redirect to="/feed" />;
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-ivory px-4 py-10">
    <Link href="/" className="mb-6 text-sm font-semibold text-cocoa hover:underline">← Back to Swatch</Link>
    {signup
      ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
      : <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />}
    <p className="mt-6 max-w-sm text-center text-xs leading-5 text-cocoa">Your member reviews sync across devices. Personal shelves, boards, and looks remain saved in this browser.</p>
  </div>;
}

export function AccountMenu() {
  const { user, isSignedIn } = useUser();
  const { signOut } = useClerk();
  const [location] = useLocation();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackPath, setFeedbackPath] = useState('/');
  const access = useGetAppAccess({ query: { queryKey: getGetAppAccessQueryKey(), enabled: !!isSignedIn, staleTime: 30_000 } });
  useEffect(() => { if (detailsRef.current) detailsRef.current.open = false; }, [location]);
  if (!isSignedIn || !user) return <Link href="/sign-in" data-testid="link-login" className="rounded-full bg-espresso px-5 py-2 text-sm font-semibold text-ivory">Log in</Link>;
  const closeMenu = () => { if (detailsRef.current) detailsRef.current.open = false; };
  const item = 'flex min-h-11 items-center text-sm font-semibold md:min-h-9';
  return <>
    <details ref={detailsRef} className="relative">
      <summary className="cursor-pointer list-none rounded-full border border-espresso/15 bg-cream px-4 py-2 text-sm font-semibold" data-testid="button-account">
        {user.firstName || user.fullName || 'My account'} <span aria-hidden>⌄</span>
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-2xl border border-espresso/10 bg-ivory p-4 shadow-lg">
        <p className="font-semibold" data-testid="account-name">{user.fullName || 'My account'}</p>
        <p className="mt-1 break-all text-xs text-cocoa" data-testid="account-email">{user.primaryEmailAddress?.emailAddress}</p>
        <div className="mt-3 flex flex-col">
          <Link href="/profile" onClick={closeMenu} data-testid="link-my-profile" className={item}>My profile</Link>
          <Link href="/profile/edit" onClick={closeMenu} data-testid="link-settings" className={item}>Settings</Link>
          <button type="button" data-testid="button-feedback-help" className={`${item} text-left`} onClick={() => { setFeedbackPath(location); closeMenu(); setFeedbackOpen(true); }}>Feedback & help</button>
          {access.data?.canAdmin && <Link href="/admin" onClick={closeMenu} data-testid="link-admin" className={item}>Admin dashboard</Link>}
          {access.data?.canReview && <Link href="/product-reports" onClick={closeMenu} data-testid="link-product-reports" className={item}>Product reports</Link>}
          {access.data?.canReview && <Link href="/review-reports" onClick={closeMenu} data-testid="link-review-reports" className={item}>Spam review reports</Link>}
          {access.data?.canReview && <Link href="/purchase-link-reviews" onClick={closeMenu} data-testid="link-purchase-link-reviews" className={item}>Purchase link reviews</Link>}
          <button type="button" data-testid="button-logout" onClick={() => void signOut({ redirectUrl: basePath || '/' })} className={`${item} mt-1 text-left text-[#864552]`}>Log out</button>
        </div>
      </div>
    </details>
    <FeedbackHelpSheet key={user.id} open={feedbackOpen} onClose={() => setFeedbackOpen(false)} pagePath={feedbackPath} />
  </>;
}
