# Historical Better Auth cutover reference

> Current sign-in uses Replit-managed Clerk. This document describes the prior
> Better Auth cutover and is retained for reference; do not treat its email,
> runtime, or migration instructions as the active sign-in setup.

The Better Auth account tables and historical cutover scripts remain in the
database and repository. Restoring Clerk sign-in did not delete or merge them.

## Email delivery

Account email uses the connected Resend account through the connectors SDK. No
Resend API key is embedded in the application or browser.

- `SWATCH_AUTH_EMAIL_FROM`: verified sender, for example `Swatch <accounts@your-domain.com>`.
- When unset, the app explicitly uses `Swatch <onboarding@resend.dev>`. This is
  **test email mode** and cannot send to ordinary users; only the email associated
  with the connected Resend account and supported Resend simulation addresses
  can receive test sends.
- `SWATCH_AUTH_EMAIL_REPLY_TO`: optional reply-to address. A Gmail address can
  be the reply-to, but cannot be the sender.
- Do not disable verification or redirect all users' account emails to a single
  test inbox to work around the sender restriction.

Provider failures produce an explicit error, including sign-ups where Better
Auth saved the account before attempting to send the verification email. The
user can retry verification; do not create another account as a workaround.
Email content, recipients, tokens, passwords, cookies, and provider responses
must not be logged.

## Runtime configuration

- Use a stable `BETTER_AUTH_SECRET`, or the existing stable `SESSION_SECRET`
  (minimum 32 characters). Do not change it on each server start.
- `BETTER_AUTH_URL` can specify an exact public HTTPS origin when required.
  Otherwise allowed origins are derived from runtime-managed domains. Production
  does not trust a development domain just because it was present during build.
- Sessions use secure, HTTP-only cookies with SameSite=None for preview-frame
  compatibility. Better Auth checks auth origins; the application separately
  checks the origin of cookie-authenticated mutations on other API endpoints.
  Arbitrary CORS origins are not allowed.
- No Clerk middleware, proxy, bearer-token fallback, or browser role claims are
  accepted at runtime.

## One-time identity cutover

Run the import against **each target environment separately**, using that
environment's original Clerk account store and its matching database.

1. Apply the new schema in development with
   `pnpm --filter @workspace/db run push`. For a Replit-managed production
   database, apply schema changes through Publish, not startup DDL or custom
   production migration SQL.
2. Keep the original `CLERK_SECRET_KEY` available securely until the one-time
   import has succeeded in every required environment.
3. Run `node artifacts/api-server/scripts/migrate-auth.mjs check` against the
   intended target. This validates the entire legacy account set without writing.
4. Run `node artifacts/api-server/scripts/migrate-auth.mjs apply`. This is
   parameterized, transactional **data import**, not schema migration.
5. The completed import opens authentication in that environment. Until then,
   `/api/auth/*` responds with a temporary-unavailable error and forms remain
   disabled. This prevents a new registration from claiming an existing
   account's email before the identity import.
6. Old users choose **Set a new password** and enter their previous **primary**
   account email. Their old password is not copied or assumed to work.
   Imported accounts whose primary email was not verified must verify it before
   they can log in.
7. Keep the old Clerk store available until the source counts, sign-in,
   permissions, and existing-account data continuity have been confirmed.
   The app no longer uses Clerk; only the explicit operator import reads it.

The import retains the **exact original subject ID**, primary email verification
state, name, image, and allowlisted server-owned roles. It does not merge accounts
by names, secondary emails, client-submitted IDs, or browser-local keys. Missing
primary emails or identity conflicts block the whole transaction for operator
review. A completed import is a no-op on rerun, so removed permissions are not
silently restored.

No personal data is moved: local profiles, shelves, reviews, boards, and looks
remain at `swatch:v1:account:<unchanged-id>` in the same browser and origin.
The guest demo key is never adopted. Another device, origin, or cleared browser
still will not have that local content.

The development import completed against the configured development source,
which contained no legacy accounts. This does **not** establish that a separate
production source is empty or migrated.

## Permissions

Roles live only in the server-managed `auth_access` table and are checked fresh
for privileged requests. Supported roles are `admin`, `developer`, and
`catalog_reviewer`; the first two retain the existing catalog-review access.
Better Auth profile/signup input cannot grant roles or verified email status.

`SWATCH_ADMIN_EMAIL` retains the existing one-time bootstrap behavior, but only
after a verified session. The existing grant ledger is preserved, so a revoked
owner grant does not reappear after the provider change.

Reviewer access remains an operator-only command:

```
node artifacts/api-server/scripts/catalog-reviewer.mjs grant <verified-email>
node artifacts/api-server/scripts/catalog-reviewer.mjs revoke <verified-email>
```

Only an existing verified account is eligible. Other account permissions are
preserved.

## Verification

```
pnpm run typecheck
pnpm --filter @workspace/api-server run test:auth
pnpm --filter @workspace/api-server run test:catalog
```

Authentication regression tests use a captured email-delivery boundary: real
verification/reset tokens are exercised without mailing people. They cover
registration, verification gating, forged sessions, safe origins, role spoofing,
revocation, single-use/expired tokens, legacy-ID recovery, throttling, and
explicit delivery errors.

Browser fixtures are development-only, contain synthetic identities, and must
be removed after a browser test. Never create test routes, expose verification
tokens, bypass verification in the running app, or change real accounts to make
a test pass.
