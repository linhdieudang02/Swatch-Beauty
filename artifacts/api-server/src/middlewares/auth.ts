import { eq } from 'drizzle-orm';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request, RequestHandler } from 'express';
import { authMigration, db } from '@workspace/db';
import { auth, authOrigins } from '../lib/auth';

type VerifiedSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;
const sessions = new WeakMap<Request, VerifiedSession>();
export const migrationKey = 'clerk-to-better-auth';

export async function authMigrationReady() {
  const [row] = await db.select({ key: authMigration.key }).from(authMigration).where(eq(authMigration.key, migrationKey)).limit(1);
  return !!row;
}

export const requireAuthMigration: RequestHandler = async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!(await authMigrationReady())) {
      res.status(503).json({ code: 'AUTH_MIGRATION_PENDING', message: 'Account migration is being prepared. Please try again shortly.' });
      return;
    }
    next();
  } catch {
    req.log.error('Account migration readiness unavailable');
    res.status(503).json({ code: 'AUTH_UNAVAILABLE', message: 'Account service is temporarily unavailable.' });
  }
};

export const sessionMiddleware: RequestHandler = async (req, res, next) => {
  if (!req.headers.cookie?.includes('swatch.')) { next(); return; }
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      query: { disableCookieCache: true },
    });
    if (session?.user.emailVerified) {
      // SameSite=None supports preview frames; an explicit origin check also
      // protects mutations on the app's non-Better-Auth endpoints against CSRF.
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && (!req.headers.origin || !authOrigins.includes(req.headers.origin))) {
        res.status(403).json({ error: 'This request did not come from Swatch.' }); return;
      }
      sessions.set(req, session);
    }
    next();
  } catch {
    req.log.error('Account session could not be verified');
    res.status(503).json({ error: 'Your session could not be verified. Please retry.' });
  }
};

export function getAuth(req: Request) {
  return { userId: sessions.get(req)?.user.id ?? null };
}
export function getSessionUser(req: Request) {
  return sessions.get(req)?.user ?? null;
}
