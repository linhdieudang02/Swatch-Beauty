import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useGetAuthConfig } from '@workspace/api-client-react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2, Mail, RotateCw } from 'lucide-react';
import { authClient, basePath } from '@/lib/auth-client';

type Mode = 'sign-in' | 'sign-up' | 'forgot-password' | 'reset-password' | 'verify-email';
type Notice = { tone: 'error' | 'success' | 'info'; text: string } | null;
type AuthErr = { code?: string; message?: string; status?: number } | null | undefined;

const MIN = 10;
const MAX = 128;
const origin = () => window.location.origin + basePath;
const verifyURL = () => `${origin()}/verify-email?verified=1`;
const NETWORK = 'We could not reach Swatch. Check your connection and try again.';

function friendly(err: AuthErr, fallback: string) {
  if (!err) return fallback;
  const code = err.code ?? '';
  if (code === 'INVALID_EMAIL_OR_PASSWORD') return 'That email and password do not match an account.';
  if (code === 'USER_ALREADY_EXISTS' || code.includes('ALREADY_EXISTS')) return 'An account with this email already exists. Log in or reset your password.';
  if (code === 'PASSWORD_TOO_SHORT') return `Use at least ${MIN} characters.`;
  if (code === 'PASSWORD_TOO_LONG') return `Use no more than ${MAX} characters.`;
  if (code === 'INVALID_TOKEN' || code.includes('TOKEN')) return 'This link is invalid or has expired.';
  if (err.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  return err.message || fallback;
}

/* ---------- small pieces ---------- */

function Banner({ notice, testId = 'status-auth' }: { notice: Notice; testId?: string }) {
  if (!notice) return null;
  const s = {
    error: 'border-destructive/30 bg-blush/60 text-[#8a2f3c]',
    success: 'border-sage/60 bg-sage/20 text-espresso',
    info: 'border-butter bg-butter/50 text-espresso',
  }[notice.tone];
  const Icon = notice.tone === 'error' ? AlertCircle : notice.tone === 'success' ? CheckCircle2 : Info;
  return (
    <div role={notice.tone === 'error' ? 'alert' : 'status'} aria-live="polite" data-testid={testId}
      className={`flex gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-5 animate-in fade-in slide-in-from-top-1 duration-300 ${s}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>{notice.text}</p>
    </div>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="eyebrow block text-cocoa">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-cocoa">{hint}</p>}
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-espresso/15 bg-ivory px-4 py-3 text-[15px] text-espresso placeholder:text-cocoa/50 transition-colors focus:border-rose focus:outline-none focus:ring-2 focus:ring-rose/30 disabled:opacity-60';

function PasswordInput({ id, value, onChange, autoComplete, disabled, testId, describe }: {
  id: string; value: string; onChange: (v: string) => void; autoComplete: string; disabled?: boolean; testId: string; describe?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete} required minLength={autoComplete === 'new-password' ? MIN : undefined} maxLength={MAX}
        disabled={disabled} aria-describedby={describe ? `${id}-hint` : undefined}
        className={`${inputCls} pr-12`} data-testid={testId} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show} className="absolute inset-y-0 right-1 my-auto flex h-10 w-10 items-center justify-center rounded-lg text-cocoa hover:text-espresso"
        data-testid={`button-toggle-${testId}`}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function Submit({ busy, disabled, children, testId }: { busy: boolean; disabled?: boolean; children: ReactNode; testId: string }) {
  return (
    <button type="submit" disabled={busy || disabled} aria-busy={busy} data-testid={testId}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-espresso px-5 text-sm font-semibold text-ivory transition-[transform,opacity] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55">
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

function Header({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <header className="mb-6">
      <div className="mb-4 flex gap-1.5" aria-hidden>
        {['bg-blush', 'bg-rose', 'bg-butter', 'bg-sage'].map((c) => <span key={c} className={`h-2.5 w-6 rounded-full ${c}`} />)}
      </div>
      <p className="eyebrow text-rosedeep">{eyebrow}</p>
      <h1 className="mt-2 text-[34px] font-light leading-[1.05] text-espresso">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-cocoa">{sub}</p>
    </header>
  );
}

function Foot({ children }: { children: ReactNode }) {
  return <div className="mt-6 space-y-2 border-t border-espresso/10 pt-5 text-sm text-cocoa">{children}</div>;
}
const linkCls = 'font-semibold text-rosedeep underline-offset-4 hover:underline';

function Migration() {
  return (
    <aside className="mt-5 rounded-xl border border-espresso/10 bg-cream px-4 py-3.5 text-xs leading-5 text-cocoa" data-testid="text-migration">
      <p className="serif text-sm italic text-espresso">Already used Swatch?</p>
      <p className="mt-1">
        Set a new password using your previous account email. Your saved shelf stays in this browser. Passwords from the previous login system do not transfer.{' '}
        <Link href="/forgot-password" className={linkCls} data-testid="link-migration-reset">Set a new password</Link>
      </p>
    </aside>
  );
}

/* ---------- config gate ---------- */

function useAuthGate() {
  const q = useGetAuthConfig({ query: { staleTime: 30000, retry: 1 } });
  const ok = !!q.data?.ready && !q.isError && !q.isPending;
  return { q, ok, testEmailMode: !!q.data?.testEmailMode };
}

function ConfigStatus({ gate }: { gate: ReturnType<typeof useAuthGate> }) {
  const { q, ok, testEmailMode } = gate;
  if (q.isLoading) {
    return (
      <div className="mb-5 space-y-2" role="status" aria-label="Checking account service" data-testid="status-config-loading">
        <div className="shimmer h-3 w-2/3 rounded-full" />
        <div className="shimmer h-3 w-1/2 rounded-full" />
      </div>
    );
  }
  if (q.isError || !ok) {
    return (
      <div role="alert" className="mb-5 rounded-xl border border-destructive/30 bg-blush/60 px-4 py-3 text-sm text-[#8a2f3c]" data-testid="status-config-error">
        <p className="flex items-center gap-2 font-semibold"><AlertCircle className="h-4 w-4" aria-hidden />
          {q.isError ? 'Account service unreachable' : 'Accounts are not available yet'}</p>
        <p className="mt-1 text-[13px] leading-5">
          {q.isError ? 'We could not load account settings, so sign in is paused.' : 'Account email is still being set up. Sign in is paused until it is ready.'}
        </p>
        <button type="button" onClick={() => q.refetch()} disabled={q.isFetching} data-testid="button-retry-config"
          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-espresso/15 bg-ivory px-3.5 py-1.5 text-xs font-semibold text-espresso disabled:opacity-60">
          <RotateCw className={`h-3.5 w-3.5 ${q.isFetching ? 'animate-spin' : ''}`} aria-hidden /> Try again
        </button>
      </div>
    );
  }
  if (testEmailMode) {
    return (
      <div role="note" className="mb-5 rounded-xl border-l-4 border-butter bg-butter/40 px-4 py-3 text-[13px] leading-5 text-espresso" data-testid="text-test-email-mode">
        <p className="eyebrow mb-1 text-espresso">Test email mode</p>
        Resend test emails can only go to the email address associated with the connected Resend account. Other users need a verified domain.
      </div>
    );
  }
  return null;
}

/* ---------- resend verification ---------- */

function ResendVerification({ email, disabled }: { email: string; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const send = async () => {
    if (!email) { setNotice({ tone: 'error', text: 'Enter your email address first.' }); return; }
    setBusy(true); setNotice(null);
    try {
      const { error } = await authClient.sendVerificationEmail({ email, callbackURL: verifyURL() });
      setNotice(error ? { tone: 'error', text: friendly(error, 'We could not send a new link. Try again shortly.') }
        : { tone: 'success', text: 'If this account needs verifying, a fresh link is on its way. Check your inbox and spam folder.' });
    } catch { setNotice({ tone: 'error', text: NETWORK }); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2.5">
      <button type="button" onClick={send} disabled={busy || disabled} data-testid="button-resend-verification"
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-espresso/20 bg-ivory px-4 text-sm font-semibold text-espresso transition-opacity disabled:opacity-55">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Mail className="h-4 w-4" aria-hidden />}
        {busy ? 'Sending link' : 'Resend verification email'}
      </button>
      <Banner notice={notice} testId="status-resend" />
    </div>
  );
}

/* ---------- forms ---------- */

function SignIn() {
  const gate = useAuthGate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [unverified, setUnverified] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!gate.ok || busy) return;
    setBusy(true); setNotice(null); setUnverified(false);
    try {
      const { error } = await authClient.signIn.email({ email: email.trim(), password });
      if (error) {
        if (error.code === 'EMAIL_NOT_VERIFIED' || error.status === 403) {
          setUnverified(true);
          setNotice({ tone: 'info', text: 'Verify your email before logging in. Use the link we sent, or request a new one below.' });
        } else setNotice({ tone: 'error', text: friendly(error, 'We could not log you in. Try again.') });
        setPassword('');
      } else {
        setPassword('');
        setNotice({ tone: 'success', text: 'Welcome back. Opening your shelf.' });
        await authClient.getSession().catch(() => undefined);
      }
    } catch { setNotice({ tone: 'error', text: NETWORK }); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Header eyebrow="Your beauty diary" title="Welcome back" sub="Log in to your shelf, reviews, and boards." />
      <ConfigStatus gate={gate} />
      <form onSubmit={submit} className="space-y-4" noValidate={false}>
        <Field id="signin-email" label="Email">
          <input id="signin-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} className={inputCls} data-testid="input-email" />
        </Field>
        <Field id="signin-password" label="Password">
          <PasswordInput id="signin-password" value={password} onChange={setPassword} autoComplete="current-password" disabled={busy} testId="input-password" />
        </Field>
        <div className="flex justify-end -mt-1">
          <Link href="/forgot-password" className="text-xs font-semibold text-rosedeep hover:underline" data-testid="link-forgot-password">Forgot password?</Link>
        </div>
        <Banner notice={notice} />
        <Submit busy={busy} disabled={!gate.ok} testId="button-sign-in">{busy ? 'Logging in' : 'Log in'}</Submit>
      </form>
      {unverified && <div className="mt-3"><ResendVerification email={email.trim()} disabled={!gate.ok} /></div>}
      <Migration />
      <Foot>
        <p>New here? <Link href="/sign-up" className={linkCls} data-testid="link-sign-up">Create an account</Link></p>
      </Foot>
    </>
  );
}

function SignUp() {
  const gate = useAuthGate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!gate.ok || busy) return;
    if (password.length < MIN) { setNotice({ tone: 'error', text: `Use at least ${MIN} characters for your password.` }); return; }
    setBusy(true); setNotice(null);
    try {
      const addr = email.trim();
      const { error } = await authClient.signUp.email({ name: name.trim(), email: addr, password, callbackURL: verifyURL() });
      if (error) {
        setNotice({ tone: 'error', text: friendly(error, 'We could not create your account. Try again.') });
        if (error.code === 'EMAIL_DELIVERY_UNAVAILABLE') { setPassword(''); setSentTo(addr); }
      }
      else { setPassword(''); setSentTo(addr); }
    } catch { setNotice({ tone: 'error', text: NETWORK }); }
    finally { setBusy(false); }
  };

  if (sentTo) {
    return (
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <Header eyebrow="Almost there" title={notice ? 'Email could not be sent' : 'Check your inbox'}
          sub={notice ? 'Your account may already be saved. Retry verification below instead of creating another account.' : 'Verify your email before logging in. Existing accounts can use password recovery.'} />
        <ConfigStatus gate={gate} />
        <Banner testId={notice ? 'status-signup-email-error' : 'status-signup-success'} notice={notice || { tone: 'success', text: `If this account needs verification, check ${sentTo} for a link. If no email arrives, resend below.` }} />
        <div className="mt-4"><ResendVerification email={sentTo} disabled={!gate.ok} /></div>
        <Foot>
          <p>Verified already? <Link href="/sign-in" className={linkCls} data-testid="link-sign-in">Log in</Link></p>
        </Foot>
      </div>
    );
  }

  const short = password.length > 0 && password.length < MIN;
  return (
    <>
      <Header eyebrow="Join Swatch" title="Start your shelf" sub="Keep notes on what you love, what you skip, and what to try next." />
      <ConfigStatus gate={gate} />
      <form onSubmit={submit} className="space-y-4">
        <Field id="signup-name" label="Name">
          <input id="signup-name" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)}
            disabled={busy} className={inputCls} data-testid="input-name" />
        </Field>
        <Field id="signup-email" label="Email">
          <input id="signup-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} className={inputCls} data-testid="input-email" />
        </Field>
        <Field id="signup-password" label="Password"
          hint={<span className={short ? 'text-rosedeep' : ''}>{short ? `${MIN - password.length} more characters needed` : `${MIN} to ${MAX} characters`}</span>}>
          <PasswordInput id="signup-password" value={password} onChange={setPassword} autoComplete="new-password" disabled={busy} testId="input-password" describe />
        </Field>
        <Banner notice={notice} />
        <Submit busy={busy} disabled={!gate.ok} testId="button-sign-up">{busy ? 'Creating account' : 'Create account'}</Submit>
      </form>
      <Migration />
      <Foot>
        <p>Have an account? <Link href="/sign-in" className={linkCls} data-testid="link-sign-in">Log in</Link></p>
      </Foot>
    </>
  );
}

function ForgotPassword() {
  const gate = useAuthGate();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!gate.ok || busy) return;
    setBusy(true); setNotice(null);
    try {
      const { error } = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: `${origin()}/reset-password` });
      setNotice(error ? { tone: 'error', text: friendly(error, 'We could not request a reset link. Try again.') }
        : { tone: 'success', text: 'If an account uses this email, a reset link is on its way. Check your inbox. If no email arrives, request it again.' });
    } catch { setNotice({ tone: 'error', text: NETWORK }); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Header eyebrow="Password help" title="Set a new password" sub="Enter your account email and we will send a link to choose a new password." />
      <ConfigStatus gate={gate} />
      <form onSubmit={submit} className="space-y-4">
        <Field id="forgot-email" label="Email">
          <input id="forgot-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} className={inputCls} data-testid="input-email" />
        </Field>
        <Banner notice={notice} />
        <Submit busy={busy} disabled={!gate.ok} testId="button-send-reset">{busy ? 'Sending link' : notice?.tone === 'success' ? 'Send again' : 'Send reset link'}</Submit>
      </form>
      <p className="mt-5 rounded-xl bg-cream px-4 py-3 text-xs leading-5 text-cocoa">
        Coming from the previous Swatch login? Use the same email here. Your saved shelf stays in this browser. Passwords from the previous login system do not transfer.
      </p>
      <Foot>
        <p>Remembered it? <Link href="/sign-in" className={linkCls} data-testid="link-sign-in">Log in</Link></p>
        <p>New here? <Link href="/sign-up" className={linkCls} data-testid="link-sign-up">Create an account</Link></p>
      </Foot>
    </>
  );
}

function ResetPassword() {
  const gate = useAuthGate();
  const [{ token, linkError }] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return { token: p.get('token'), linkError: p.get('error') };
  });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [done, setDone] = useState(false);
  const [dead, setDead] = useState(!token || !!linkError);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!gate.ok || busy || !token) return;
    if (password.length < MIN) { setNotice({ tone: 'error', text: `Use at least ${MIN} characters.` }); return; }
    if (password !== confirm) { setNotice({ tone: 'error', text: 'The two passwords do not match.' }); return; }
    setBusy(true); setNotice(null);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (error) {
        if (error.code?.includes('TOKEN')) { setDead(true); setPassword(''); setConfirm(''); }
        else setNotice({ tone: 'error', text: friendly(error, 'We could not update your password. Try again.') });
      } else {
        setPassword(''); setConfirm(''); setDone(true);
        window.history.replaceState(null, '', `${basePath}/reset-password`);
      }
    } catch { setNotice({ tone: 'error', text: NETWORK }); }
    finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <Header eyebrow="All set" title="Password updated" sub="Your new password is ready to use." />
        <Banner testId="status-reset-success" notice={{ tone: 'success', text: 'Log in with your email and new password.' }} />
        <Link href="/sign-in" className="mt-5 flex min-h-12 items-center justify-center rounded-full bg-espresso text-sm font-semibold text-ivory" data-testid="link-sign-in">Log in</Link>
      </div>
    );
  }

  if (dead) {
    return (
      <>
        <Header eyebrow="Password help" title={token || linkError ? 'This link has expired' : 'Request a reset link'}
          sub="Reset links work once and expire after a while. Request a fresh one to continue." />
        <Banner testId="status-reset-invalid" notice={{ tone: 'error', text: linkError || token ? 'This reset link is invalid or has expired.' : 'This page needs a reset link from your email.' }} />
        <Link href="/forgot-password" className="mt-5 flex min-h-12 items-center justify-center rounded-full bg-espresso text-sm font-semibold text-ivory" data-testid="link-request-new-reset">Request a new link</Link>
        <Foot><p><Link href="/sign-in" className={linkCls} data-testid="link-sign-in">Back to log in</Link></p></Foot>
      </>
    );
  }

  return (
    <>
      <Header eyebrow="Password help" title="Choose a new password" sub={`Pick something memorable, ${MIN} to ${MAX} characters.`} />
      <ConfigStatus gate={gate} />
      <form onSubmit={submit} className="space-y-4">
        <input type="email" autoComplete="username" hidden readOnly aria-hidden tabIndex={-1} />
        <Field id="reset-password" label="New password" hint={`${MIN} to ${MAX} characters`}>
          <PasswordInput id="reset-password" value={password} onChange={setPassword} autoComplete="new-password" disabled={busy} testId="input-new-password" describe />
        </Field>
        <Field id="reset-confirm" label="Confirm password">
          <PasswordInput id="reset-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" disabled={busy} testId="input-confirm-password" />
        </Field>
        <Banner notice={notice} />
        <Submit busy={busy} disabled={!gate.ok} testId="button-reset-password">{busy ? 'Saving' : 'Save new password'}</Submit>
      </form>
      <Foot><p><Link href="/sign-in" className={linkCls} data-testid="link-sign-in">Back to log in</Link></p></Foot>
    </>
  );
}

function VerifyEmail() {
  const gate = useAuthGate();
  const [, setLocation] = useLocation();
  const [{ verified, linkError }] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return { verified: p.get('verified') === '1' && !p.get('error'), linkError: p.get('error') };
  });
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (verified) authClient.getSession().catch(() => undefined);
  }, [verified]);

  if (verified) {
    return (
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <Header eyebrow="Verified" title="Your email is confirmed" sub="Your account is ready. Log in to open your shelf." />
        <Banner testId="status-verified" notice={{ tone: 'success', text: 'Email verified.' }} />
        <button type="button" onClick={() => setLocation('/sign-in')} className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-espresso text-sm font-semibold text-ivory" data-testid="button-go-sign-in">Continue to log in</button>
      </div>
    );
  }

  return (
    <>
      <Header eyebrow="Verify your email" title={linkError ? 'That link did not work' : 'Check your inbox'}
        sub={linkError ? 'Verification links expire. Request a fresh one below.' : 'Open the link we sent to finish setting up. If no email arrives, resend the link.'} />
      <ConfigStatus gate={gate} />
      {linkError && <div className="mb-4"><Banner testId="status-verify-error" notice={{ tone: 'error', text: 'This verification link is invalid or has expired.' }} /></div>}
      <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <Field id="verify-email" label="Email">
          <input id="verify-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} data-testid="input-email" />
        </Field>
      </form>
      <div className="mt-4"><ResendVerification email={email.trim()} disabled={!gate.ok} /></div>
      <Foot>
        <p><Link href="/sign-in" className={linkCls} data-testid="link-sign-in">Back to log in</Link></p>
        <p>New here? <Link href="/sign-up" className={linkCls} data-testid="link-sign-up">Create an account</Link></p>
      </Foot>
    </>
  );
}

export function AuthForms({ mode }: { mode: Mode }) {
  return (
    <section key={mode} className="paper w-full max-w-[420px] rounded-[1.5rem] border border-espresso/10 bg-card px-5 py-7 animate-in fade-in slide-in-from-bottom-3 duration-500 sm:px-8 sm:py-9" data-testid={`form-${mode}`}>
      {mode === 'sign-in' && <SignIn />}
      {mode === 'sign-up' && <SignUp />}
      {mode === 'forgot-password' && <ForgotPassword />}
      {mode === 'reset-password' && <ResetPassword />}
      {mode === 'verify-email' && <VerifyEmail />}
    </section>
  );
}

export default AuthForms;
