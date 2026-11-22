---
name: Clerk route-test identity
description: Supplying authenticated identities in Express route integration tests that use Clerk
---

For route tests bundled with esbuild, replace the route's `getAuth` adapter with a test-only implementation that reads a test header. Do not fake `req.auth` directly.

**Why:** Clerk validates that its auth handler carries a private symbol brand and that its returned auth state has the expected token shape. An ordinary function or plain object either triggers the middleware-required error or is treated as anonymous.

**How to apply:** Keep production auth unchanged and intercept the middleware adapter only in the test bundle; exercise the real Express route handlers and database behavior behind that boundary.
