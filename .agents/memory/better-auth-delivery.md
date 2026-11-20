---
name: Better Auth email delivery failures
description: Better Auth post-commit signup hooks can report success even when the email callback fails.
---

Treat an account being created and a verification email being accepted as separate outcomes. Better Auth can swallow a failed post-commit signup email callback and return a successful signup.

**Why:** During the migration, the installed Better Auth release queued verification delivery after saving the user. A transport exception alone did not make signup fail, which could tell users to check an inbox that received nothing.

**How to apply:** Preserve explicit request-scoped delivery-failure handling when changing auth hooks or upgrading Better Auth. Keep a regression that simulates delivery failure after user creation. Never log mail links or tokens to work around delivery trouble.
