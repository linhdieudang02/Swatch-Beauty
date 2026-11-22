---
name: Admin grant history
description: Permission recovery after authentication changes without overriding revocations
---

Treat each explicit administrative permission grant as a distinct one-time operation. Preserve earlier grant history, even when the recorded authentication identity no longer exists. Never bypass the grant ledger on every sign-in merely because the role is missing.

**Why:** Switching authentication providers left an earlier completed grant pointing to a missing identity. Reusing that completed grant blocked an explicitly requested new admin assignment; ignoring all completed grants would instead undo future revocations.

**How to apply:** For a new explicitly authorized grant, configure a new grant identifier. Repeated starts or sign-ins under that identifier must not restore subsequently revoked roles. Verify the configured owner's primary email before binding a legacy non-Clerk account for authorization; do not merge other matching accounts or move their content automatically.
