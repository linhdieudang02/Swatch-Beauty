import { betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { db, authAccount, authSession, authUser, authVerification } from '@workspace/db';
import { emailDeliveryError, emailDeliveryScope, sendAuthEmail } from './auth-email';
import { logger } from './logger';

const secret = process.env.BETTER_AUTH_SECRET || process.env.SESSION_SECRET;
if (!secret || secret.length < 32) throw new Error('Set a stable SESSION_SECRET or BETTER_AUTH_SECRET with at least 32 characters.');

// Explicit runtime domains only: never trust a request-supplied Host/Origin.
const domains = [
  ...(process.env.REPLIT_DOMAINS ?? '').split(','),
  process.env.NODE_ENV !== 'production' ? process.env.REPLIT_DEV_DOMAIN : undefined,
  process.env.BETTER_AUTH_URL,
].filter((v): v is string => !!v?.trim()).map(value => new URL(value.includes('://') ? value.trim() : `https://${value.trim()}`));
export const authOrigins = [...new Set(domains.map(url => url.origin))];
if (!authOrigins.length) throw new Error('Set BETTER_AUTH_URL to the public origin for authentication.');

// Dependency injection keeps regression tests from sending real account emails.
export function createSwatchAuth(deliverEmail: typeof sendAuthEmail = sendAuthEmail) {
const deliver: typeof sendAuthEmail = async (...args) => {
  try { await deliverEmail(...args); }
  catch {
    const state = emailDeliveryScope.getStore();
    if (state) state.failed = true;
    throw emailDeliveryError();
  }
};
return betterAuth({
  appName: 'Swatch',
  secret,
  basePath: '/api/auth',
  baseURL: {
    allowedHosts: [...new Set(domains.map(url => url.host))],
    fallback: process.env.BETTER_AUTH_URL || authOrigins[0],
    protocol: 'https',
  },
  trustedOrigins: authOrigins,
  database: drizzleAdapter(db, {
    provider: 'pg',
    transaction: true,
    schema: { user: authUser, session: authSession, account: authAccount, verification: authVerification },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 3600,
    sendResetPassword: ({ user, url }) => deliver(user.email, url, 'reset'),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: false,
    expiresIn: 3600,
    sendVerificationEmail: ({ user, url }) => deliver(user.email, url, 'verify'),
  },
  hooks: {
    // Sign-up's post-commit email hook can swallow provider errors. Do not show
    // a successful "check inbox" screen when we know email delivery failed.
    after: createAuthMiddleware(async () => {
      if (emailDeliveryScope.getStore()?.failed) throw emailDeliveryError();
    }),
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false },
  },
  user: { changeEmail: { enabled: false }, deleteUser: { enabled: false } },
  account: { accountLinking: { enabled: false } },
  advanced: {
    cookiePrefix: 'swatch',
    useSecureCookies: true,
    trustedProxyHeaders: true,
    defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: 'none' },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 3 },
      '/request-password-reset': { window: 60, max: 3 },
      '/send-verification-email': { window: 60, max: 3 },
    },
  },
  // Better Auth errors can contain identity or token details. Keep logs generic.
  logger: {
    level: 'error',
    log(level) {
      if (level === 'error') logger.error('Authentication operation failed');
      else if (level === 'warn') logger.warn('Authentication operation warning');
    },
  },
});
}

export const auth = createSwatchAuth();
