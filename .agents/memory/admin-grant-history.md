---
name: Admin grant history
description: Permission recovery after authentication changes without overriding revocations
---

Treat each explicitly configured bootstrap permission grant as a distinct one-time operation. Preserve earlier grant history, even when the recorded authentication identity no longer exists. Never bypass the grant ledger on every sign-in merely because the role is missing.

**Why:** Switching authentication providers left an earlier completed grant pointing to a missing identity. Reusing that completed grant blocked an explicitly requested new admin assignment; ignoring all completed grants would instead undo future revocations.

**How to apply:** For a new explicitly authorized grant, configure a new grant identifier. Repeated starts or sign-ins under that identifier must not restore subsequently revoked roles. Verify the configured owner's primary email before binding a legacy non-Clerk account for authorization; do not merge other matching accounts or move their content automatically.

Use the resolved Swatch account identity, not necessarily the Clerk identity, for permission changes, self-change checks, and their audit attribution.

**Why:** The verified configured owner can legitimately bind to a legacy account with a different ID. Treating those IDs as different people would bypass self-grant prevention and misattribute changes.

**How to apply:** Preserve this identity boundary whenever adding privileged operations; role-management grants and revocations must not clear or repurpose the bootstrap ledger.
