# Swatch

A mobile-first beauty social prototype for rating makeup, skincare, and haircare, curating a personal shelf, and sharing beauty moodboards.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

- Built-in social content is demo data. Personal shelves, reviews, boards, and looks use account-scoped browser persistence. Newly imported product metadata uses a shared PostgreSQL catalog.
- Login uses Better Auth email/password accounts with verified email, PostgreSQL-backed sessions, and Resend verification/recovery emails. Imported accounts retain their original subject IDs, so account-local browser keys remain unchanged. Content is not synchronized between devices; guest demo data is never silently assigned to an account. See `docs/better-auth.md` for cutover and sender setup.
- Do not add AI makeup application or migrate personal collections to a backend unless requested.
- Fictional reviews must be clearly labeled as sample content.
- Product reports are private. Roles come from the server-only `auth_access` table: catalog reviewers, admins, and developers can review; ordinary accounts cannot. Browser inputs and profile metadata cannot grant permissions.
- Reviewer access is an explicit operator action, never a signup/startup default. After verifying the intended account owner, run `node artifacts/api-server/scripts/catalog-reviewer.mjs grant <verified-email>` in the target environment; use `revoke` to remove it. It only changes an existing verified account and preserves other permissions. Development and production require separate grants against their respective databases. The configured-owner bootstrap uses the preserved one-time ledger and never re-grants a revoked initial grant.
- Reports cover bundled and shared imported products, not unpublished legacy imports. Corrections keep product IDs, ratings and personal references intact; accidental matches are corrected by detaching wrong links, never automatic merging or transferring collections. The review queue is at `/product-reports`.
- Retailer catalog imports are dated snapshots, not live inventory or prices. Keep retailer source links, region/size details, and Swatch sample ratings distinct from retailer reviews.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

- Prioritize a functional, visually polished frontend over backend complexity.
- Make product ratings quick, profiles creatively customizable, and friends' collections enjoyable to explore.
- Use an ivory, blush, dusty rose, butter yellow, sage, and espresso palette with editorial serif headings and clean sans-serif body text.
- Support iPhone-sized screens first, with fixed bottom navigation and thumb-friendly controls; also support desktop.
- Profile tags must be structured fields: skin undertone, skin tone, skin type, hair type, and Kibbe body type—not random aesthetic tags. Leave unselected details unspecified rather than assigning them.
- Include skincare throughout the experience alongside makeup. Source product information from YesStyle, Olive Young, and Sephora, with retailer purchase links where verified.
- Include haircare alongside makeup and skincare throughout browsing, imports, shelves, reviews, and product pickers.
- Users can paste or drop retailer links to preview product metadata and review/edit fields before saving. Respect retailer blocks; leave unavailable facts unspecified and offer manual entry, never fabricate extracted details.
- Link imports are available inline in product pickers for reviews, shelves, moodboards/eras, profile pins, Top Shelf, and looks. Keep unfinished parent forms intact and return the product to the initiating picker.
- New product metadata is public and shared across users; personal collections remain account-local. Existing private imports are not automatically published or destructively merged. Match canonical retailer IDs/URLs and conservative exact identities; require confirmation for similar-name variants.

## Gotchas

- Finish the one-time identity import separately per environment before opening Better Auth registration. Preserve original IDs; never attach local collections based on a typed email or a client-chosen legacy ID.
- Resend's default test sender only supports the connected account email and provider simulation recipients. A verified sending domain is required for general-user verification/recovery. Never bypass email verification to work around delivery restrictions.
- Keep `kysely` aligned in the database package while using the Better Auth Drizzle adapter: different optional peer resolutions create incompatible copies of Drizzle's nominal types.

## Catalog listing enrichment

- Public listing attributes and per-field source URLs/check dates live separately from product identity, ratings, reviews, and personal shelves. Unknown attributes are not evidence of incompatibility.
- Run `pnpm --filter @workspace/api-server run catalog:enrich fragrances` to idempotently register the curated perfume collection and extract its public brand listings.
- Run `pnpm --filter @workspace/api-server run catalog:enrich all` to check bundled and database products, respecting reviewed corrections and excluded links. Recent attempts are skipped for 24 hours; `--force`, `--limit=N`, and `--only=id,id` are available.
- Run `pnpm --filter @workspace/api-server run catalog:enrich snapshots` to apply dated, reviewed factual excerpts from public brand pages. This supplements brands that block the runtime client. Do not update a snapshot's check date without actually fetching and verifying its source again.
- The fetcher honors robots rules, spaces requests per host, checks redirects/DNS against private addresses, and records blocked, unavailable, missing-source, and mismatched-identity results explicitly. It does not infer skin/hair compatibility from ingredients or collect customer reviews as listing claims.
- Failed refreshes retain previous source-backed tags with their original evidence dates. Successful extraction replaces superseded claims from the same source. Product identity/source corrections invalidate derived tags.
- Perfume entries without a selected size show no price: brand pages may default to sample/travel-size offers. Do not publish that price as a full-size price.
- `pnpm --filter @workspace/api-server run test:catalog` covers identity, metadata correction, safe URLs, listing parsing, and refresh persistence.
- Verified catalog reviewers, admins, and developers can bulk-register 1–100 products via `POST /api/products/catalog/bulk`. See `docs/catalog-bulk-import.md` for format, limits, per-item results, and examples. Imports are additive, reuse exact identities, and do not enrich sources or overwrite existing metadata.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
