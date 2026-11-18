---
name: Subagent session authority
description: When older named subagents cannot be resumed after session permissions change.
---

An older named subagent may reject a follow-up with “different connector authority.” Start a fresh named subagent for that request rather than retrying the old conversation.

**Why:** A subagent keeps the connector authority it was created with. Awaiting the rejected follow-up rethrows the same error and prevents later callbacks in that block from running.

**How to apply:** Reuse existing helpers normally, but if this exact authority error occurs, create a new helper and pass only the context it needs. The rejected follow-up did not perform a new test run.
