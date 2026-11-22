---
name: Clerk member-list cursors
description: Clerk's user-list cursor constraints for stable member-directory pagination.
---

Use Clerk `startingAfter` with a fixed `created_at` sort for member-directory pagination. Do not send `offset` with a cursor. Keep search filters and page size unchanged across pages. The SDK supports combining `query` and `startingAfter`. If the cursor user is deleted, Clerk rejects the request; users created after the first page are not included in that traversal and require restarting the listing.

**Why:** Offset pages can shift when newest-first accounts are inserted, while Clerk cursor pagination is tied to creation-date ordering and is not a point-in-time snapshot.

**How to apply:** For any future Clerk user-list pagination, use the last provider result ID as the next cursor, and provide a recovery path for invalid/deleted cursors.
