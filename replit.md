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
- Login is real Clerk authentication. Account content is isolated by Clerk user ID in this browser; it is not synchronized between devices. Legacy guest demo data is preserved separately and never silently assigned to a new account.
- Do not add AI makeup application or migrate personal collections to a backend unless requested.
- Fictional reviews must be clearly labeled as sample content.
- Product reports are private. Only the exact Clerk server-owned `publicMetadata.role = "catalog_reviewer"` grants review access; ordinary accounts and even unrelated admin roles do not. Browser inputs and unsafe metadata cannot grant permissions.
- Reviewer access is an explicit operator action, never a signup/startup default. After verifying the intended account owner, run `node artifacts/api-server/scripts/catalog-reviewer.mjs grant <verified-email>` in the target environment; use `revoke` to remove it. It only changes an existing verified account and refuses to overwrite another role. Development and production require separate grants against their respective Clerk instances.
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

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
