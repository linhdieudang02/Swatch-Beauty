import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { enUS, viVN } from '@clerk/localizations';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { useLocation, Link, Redirect } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAppAccessQueryKey, useGetAppAccess } from '@workspace/api-client-react';
import { FeedbackHelpSheet } from '@/components/feedback-help';
import { useLanguage } from './i18n';

export function resolveClerkPublishableKey(hostname: string, configuredKey?: string) {
  const key = configuredKey?.trim();
  if (key) return key;
  // Vercel subdomains do not provide Replit's managed Clerk hostname.
  if (hostname.toLowerCase().endsWith('.vercel.app')) return undefined;
  return publishableKeyFromHost(hostname);
}

const clerkPubKey = resolveClerkPublishableKey(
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

function AuthUnavailable() {
  const { t } = useLanguage();
  return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ivory px-6 text-center text-cocoa" role="alert">
    <h1 className="text-2xl font-semibold">{t('Swatch couldn’t load')}</h1>
    <p className="max-w-md">{t('Sign-in is temporarily unavailable. Please try again in a moment.')}</p>
    <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-espresso px-5 py-2 font-semibold text-ivory">{t('Try again')}</button>
  </main>;
}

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
  const { language } = useLanguage();
  const locale = language === 'vi' ? viVN : enUS;
  if (!clerkPubKey) return <AuthUnavailable />;
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    signInFallbackRedirectUrl={`${basePath}/feed`}
    signUpFallbackRedirectUrl={`${basePath}/feed`}
    localization={{
      ...locale,
      signIn: {
        ...(locale.signIn ?? {}),
        start: {
          ...(locale.signIn?.start ?? {}),
          title: language === 'vi' ? 'Chào mừng bạn trở lại' : 'Welcome back',
          subtitle: language === 'vi' ? 'Đăng nhập vào tài khoản Swatch của bạn' : 'Log in to your Swatch account',
        },
      },
      signUp: {
        ...(locale.signUp ?? {}),
        start: {
          ...(locale.signUp?.start ?? {}),
          title: language === 'vi' ? 'Tham gia Swatch' : 'Join Swatch',
          subtitle: language === 'vi' ? 'Dành không gian cho những món làm đẹp bạn yêu thích' : 'Make space for your beauty favorites',
        },
      },
    }}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >{children}</ClerkProvider>;
}

export function AuthReady({ children }: { children: ReactNode }) {
  const { isLoaded, user } = useUser();
  const clerk = useClerk();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const account = user?.id ?? 'guest';
  const [preparedAccount, setPreparedAccount] = useState<string | null>(null);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  useEffect(() => {
    if (isLoaded) {
      setLoadTimedOut(false);
      return;
    }
    const timeout = window.setTimeout(() => setLoadTimedOut(true), 15_000);
    return () => window.clearTimeout(timeout);
  }, [isLoaded]);
  useEffect(() => {
    if (!isLoaded) return;
    queryClient.clear();
    setPreparedAccount(account);
  }, [isLoaded, account, queryClient]);
  if (clerk.status === 'error' || (!isLoaded && loadTimedOut)) return <AuthUnavailable />;
  if (!isLoaded || preparedAccount !== account) {
    return <div className="flex min-h-screen items-center justify-center bg-ivory text-cocoa" role="status">{t('Loading Swatch…')}</div>;
  }
  return children;
}

export function RequireAccount({ children }: { children: ReactNode }) {
  const { isSignedIn } = useUser();
  return isSignedIn ? children : <Redirect to="/sign-in" />;
}

export function AuthPage({ signup = false }: { signup?: boolean }) {
  const { isSignedIn } = useUser();
  const { language, t } = useLanguage();
  useEffect(() => { document.title = signup ? `${t('Join Swatch')} · Swatch` : `${t('Log in')} · Swatch`; }, [signup, language, t]);
  if (isSignedIn) return <Redirect to="/feed" />;
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-ivory px-4 py-10">
    <Link href="/" className="mb-6 text-sm font-semibold text-cocoa hover:underline">← {t('Back to Swatch')}</Link>
    {signup
      ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
      : <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />}
    <p className="mt-6 max-w-sm text-center text-xs leading-5 text-cocoa">{t('Your member reviews sync across devices. Personal shelves, boards, and looks remain saved in this browser.')}</p>
  </div>;
}

export function AccountMenu() {
  const { user, isSignedIn } = useUser();
  const { t } = useLanguage();
  const { signOut } = useClerk();
  const [location] = useLocation();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackPath, setFeedbackPath] = useState('/');
  const access = useGetAppAccess({ query: { queryKey: getGetAppAccessQueryKey(), enabled: !!isSignedIn, staleTime: 30_000 } });
  useEffect(() => { if (detailsRef.current) detailsRef.current.open = false; }, [location]);
  if (!isSignedIn || !user) return <Link href="/sign-in" data-testid="link-login" className="rounded-full bg-espresso px-5 py-2 text-sm font-semibold text-ivory">{t('Log in')}</Link>;
  const closeMenu = () => { if (detailsRef.current) detailsRef.current.open = false; };
  const item = 'flex min-h-11 items-center text-sm font-semibold md:min-h-9';
  return <>
    <details ref={detailsRef} className="relative">
      <summary className="cursor-pointer list-none rounded-full border border-espresso/15 bg-cream px-4 py-2 text-sm font-semibold" data-testid="button-account">
        {user.firstName || user.fullName || t('My account')} <span aria-hidden>⌄</span>
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-2xl border border-espresso/10 bg-ivory p-4 shadow-lg">
        <p className="font-semibold" data-testid="account-name">{user.fullName || t('My account')}</p>
        <p className="mt-1 break-all text-xs text-cocoa" data-testid="account-email">{user.primaryEmailAddress?.emailAddress}</p>
        <div className="mt-3 flex flex-col">
          <Link href="/profile" onClick={closeMenu} data-testid="link-my-profile" className={item}>{t('My profile')}</Link>
          <Link href="/profile/edit" onClick={closeMenu} data-testid="link-settings" className={item}>{t('Settings')}</Link>
          <button type="button" data-testid="button-feedback-help" className={`${item} text-left`} onClick={() => { setFeedbackPath(location); closeMenu(); setFeedbackOpen(true); }}>{t('Feedback & help')}</button>
          {access.data?.canAdmin && <Link href="/admin" onClick={closeMenu} data-testid="link-admin" className={item}>{t('Admin dashboard')}</Link>}
          {access.data?.canReview && <Link href="/product-reports" onClick={closeMenu} data-testid="link-product-reports" className={item}>{t('Product reports')}</Link>}
          {access.data?.canReview && <Link href="/review-reports" onClick={closeMenu} data-testid="link-review-reports" className={item}>{t('Spam review reports')}</Link>}
          {access.data?.canReview && <Link href="/purchase-link-reviews" onClick={closeMenu} data-testid="link-purchase-link-reviews" className={item}>{t('Purchase link reviews')}</Link>}
          <button type="button" data-testid="button-logout" onClick={() => void signOut({ redirectUrl: basePath || '/' })} className={`${item} mt-1 text-left text-[#864552]`}>{t('Log out')}</button>
        </div>
      </div>
    </details>
    <FeedbackHelpSheet key={user.id} open={feedbackOpen} onClose={() => setFeedbackOpen(false)} pagePath={feedbackPath} />
  </>;
}
