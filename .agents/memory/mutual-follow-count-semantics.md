---
name: Mutual-follow count semantics
description: Defines what the member-directory mutual-follow count measures and what it may reveal.
---

The count is the number of accounts that both the signed-in viewer and the directory member follow. Return only the viewer-scoped aggregate, never the identities of those shared accounts.

**Why:** The request described friends in common without specifying follow direction; shared outgoing follows provide that signal while avoiding disclosure of private relationship details.

**How to apply:** Keep future mutual-follow displays based on the same intersection and scoped to the current viewer. Do not expose the shared account list unless explicitly requested.
