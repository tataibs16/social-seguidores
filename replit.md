# Social Seguidores

This application helps users manage and track social media followers, handling order processing, event tracking, and automatic follower delivery.

## Run & Operate

- `pnpm run typecheck` — Full typecheck across all packages.
- `pnpm run build` — Typecheck and build all packages.
- `pnpm --filter @workspace/api-spec run codegen` — Regenerate API hooks and Zod schemas from OpenAPI spec.
- `pnpm --filter @workspace/db run push` — Push DB schema changes (development only).
- `pnpm --filter @workspace/api-server run dev` — Run API server locally.

**Required Environment Variables:**
- `ADMIN_PASSWORD`: For accessing protected admin routes and features.
- `PEAKERR_API_KEY`: API key for Peakerr integration.
- `PEAKERR_SERVICE_PRIMARY`: Primary Peakerr service ID (default: `30772`).
- `PEAKERR_SERVICE_FALLBACK`: Fallback Peakerr service ID (default: `22042`).
- `PEAKERR_DISPATCH_DELAY_MINUTES`: Delay for Peakerr order dispatch (default: `15`).
- `PEAKERR_LOW_BALANCE_THRESHOLD`: Threshold for Peakerr low balance alerts (default: `$50`).

## Stack

- **Monorepo**: pnpm workspaces
- **Runtime**: Node.js 24
- **Language**: TypeScript 5.9
- **API**: Express 5
- **Database**: PostgreSQL
- **ORM**: Drizzle ORM
- **Validation**: Zod, `drizzle-zod`
- **API Codegen**: Orval (from OpenAPI spec)
- **Build Tool**: esbuild (CJS bundle)

## Where things live

- **DB Schema**: `lib/db/src/schema/` (e.g., `orders.ts`, `emails.ts`, `events.ts`)
- **API Contracts**: Generated from OpenAPI spec (location via `codegen` command)
- **API Routes**: `artifacts/api-server/src/routes/`
- **Frontend Pages**: `artifacts/social-seguidores/src/pages/`
- **Frontend Components**: `artifacts/social-seguidores/src/components/`
- **Global Styles**: `artifacts/social-seguidores/src/index.css`
- **Core Libraries**: `lib/` (e.g., `lib/db`, `lib/peakerr.ts`, `lib/orders-store.ts`)

## Architecture decisions

- **Postgres for persistence**: Migrated from JSON files to PostgreSQL via Drizzle ORM to ensure data durability on Replit Deploy, which resets filesystem on release.
- **Atomic order updates**: Critical order status transitions (e.g., `markOrderPaid`) use atomic SQL updates with `WHERE` clauses to prevent race conditions and ensure data integrity.
- **Decoupled internal stores**: Public API of stores (`orders-store.ts`, `email-store.ts`, `events-store.ts`) remain unchanged despite internal migration to Drizzle, minimizing impact on dependent modules.
- **Duplicate order prevention**: Implemented a comprehensive duplicate order prevention mechanism based on `(lowercased email, lowercased @-stripped handle, planSlug)` to block new orders if an active one exists.
- **Robust event tracking**: Fire-and-forget client-side event tracking with `keepalive` ensures events are sent without blocking user interaction, and a dedicated backend store with admin access allows for analytics.

## Product

- **Order Management**: Users can purchase follower packages. The system handles pre-orders, awaiting payment states, and marks orders as paid.
- **Automated Follower Delivery**: Integrates with Peakerr API for automatic dispatch and status synchronization of follower orders.
- **Event Tracking**: Captures user interactions and page views, making them accessible via an admin dashboard.
- **Upsell Flows**: Implements multi-step upsell/downsell funnels (e.g., Account Shield) with dynamic pricing and persuasive UI elements.
- **Admin Dashboard**: Provides tools for managing orders, tracking events, checking Peakerr balances, and manually triggering/retrying Peakerr dispatches.

## User preferences

- **Language policy**: The entire funnel and product (UI copy, customer emails, admin alert emails, transactional content) MUST be in English. The only place Portuguese is allowed is this chat between the user and the agent. Never write PT-BR strings into the codebase.

## Gotchas

- **DB Schema Changes**: Always use `pnpm --filter @workspace/db push` to apply schema changes; never write SQL migrations manually.
- **Admin Password**: Admin login is validated at runtime against `ADMIN_PASSWORD` on the server. The password is retained only in the browser session and is never embedded in the frontend build.
- **Modal Scroll Architecture**: Body scroll lock is handled at the `App.tsx` level, not within the `<Modal>` component itself, to prevent initial load locking and ensure proper lifecycle management.
- **Legacy Data Import**: The `scripts/import-legacy-data.ts` script should be run once after a DB schema push for development to import old JSON data; old event JSON files are not imported.
- **Duplicate Order Prevention Logic**: The `addPreOrder` reuse path (within 60s) now updates `planSlug`, `quantity`, `planName`, and `price` — all fields are kept in sync on rapid re-clicks.

## Pointers

- **pnpm workspaces**: [https://pnpm.io/workspaces](https://pnpm.io/workspaces)
- **TypeScript**: [https://www.typescriptlang.org/docs/](https://www.typescriptlang.org/docs/)
- **Express.js**: [https://expressjs.com/](https://expressjs.com/)
- **PostgreSQL**: [https://www.postgresql.org/docs/](https://www.postgresql.org/docs/)
- **Drizzle ORM**: [https://orm.drizzle.team/docs/overview](https://orm.drizzle.team/docs/overview)
- **Zod**: [https://zod.dev/](https://zod.dev/)
- **Orval**: [https://orval.dev/docs/](https://orval.dev/docs/)
- **esbuild**: [https://esbuild.github.io/](https://esbuild.github.io/)