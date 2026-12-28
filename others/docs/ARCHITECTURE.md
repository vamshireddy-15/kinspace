# Architecture
## Deployment and technology
- Single repository, modular monolith. React 19 + TypeScript strict + Vite 8 (compatible patch set verified at setup), Tailwind CSS 4, customized shadcn/ui/Radix, Motion, Lucide, React Router, TanStack Query, limited Zustand (ephemeral UI only), React Hook Form, Zod, Recharts. Candidate dnd-kit/PWA tooling; validate compatibility before installing.
- Cloudflare Workers Static Assets + Hono REST API with OpenAPI. Cloudflare Vite plugin and Wrangler configuration; explicitly route /api and /api/* to Worker and other nested SPA navigation to index. API errors are JSON, never HTML fallback. Node.js 24 LTS local runtime/tooling, npm lockfile, supported Windows 11 environment; Python 3 for design skill; pinned Supabase CLI for disposable CI databases.
- PostgreSQL/Auth/Storage/Realtime via Supabase. Browser Supabase Auth PKCE, approved private uploads and authorized Realtime; Hono handles business operations with validated Supabase access token and request-specific user-scoped client. Postgres constraints and atomic RPC functions enforce invariants even when users call Supabase directly. Privileged secret only for narrow server jobs.
- Production candidate Mumbai region, one hosted development project separate from future production. Use synthetic data and disposable databases in GitHub Actions for migration and RLS tests. Monitor quotas/pauses (Supabase, Cloudflare, maps), budget and backup procedure; free pilot, no paid upgrade without approval. Never claim unlimited live operation.
- Cron in Cloudflare invokes small idempotent database procedures with UTC scheduler, workspace timezone/DST recurrence logic, unique occurrence keys. No heavyweight processing on edge free CPU allowance.
- Realtime: source of truth is DB; authorized private channels, minimal invalidations, query refetch, no sensitive payloads, unsubscribe on switch/logout, reconnect fetch, membership version rotation to prevent future exposure on stale channels. Private per-user IOU events, no group feed.
- Geoapify/MapLibre candidate behind provider interface; user-provided places remain functional on quota/network failures. Verify attribution, key exposure restrictions, caching/privacy rules, and legitimate provider terms before travel phase.
- Vitest core/Worker tests with compatible official Worker runtime integration, pgTAP migration/RLS tests, Playwright browser E2E. GitHub Actions check PRs; deployment gated and secrets protected. Cloudflare and Supabase logs with redaction. No extra Express/Spring, Redis, Firebase, Socket.IO, K8s or production Docker server.

## Repository layout

| Location | Purpose |
| --- | --- |
| `frontend/` | React entry, screens, layout, browser state, styles and `public/` static assets. |
| `backend/` | Hono Worker, middleware, API routes and server utilities. |
| `others/shared/` | Runtime-neutral schemas and financial calculations. |
| `others/tests/` | Unit, Worker integration and E2E tests. |
| `others/docs/` | Product, engineering, planning and agent guides. |
| `others/design-system/` | Approved master design and original artwork. |
| `supabase/` | CLI configuration, migrations and `tests/database/`. Kept at root for CLI compatibility. |
| Root tools | Build, deployment, config, CI and editor settings; hidden in the IDE Explorer. |

For example, a household payment starts in `frontend/features/living/LivingPanel.tsx`. The browser calls the API through `frontend/features/living/api.ts`. The Worker handles the request in `backend/routes/living.ts`, using `others/shared/schemas/living.ts` for validation. PostgreSQL enforces access and records the payment through the functions in `supabase/migrations/`.

Browser code cannot import Worker-only modules. Shared package stays runtime-neutral; no credentials or privileged clients. Secrets in Cloudflare secret store/approved local ignored files, only explicitly public Supabase URL/publishable key in Vite env. Validate env at startup without dumping secrets.

## Data flows and consistency
- Load workspace through authorized endpoint; query keys include workspace/member identity, clear or invalidate on switch/logout. Private IOU query keys include user identity. No query cache shared across accounts.
- Mutation path: client form -> shared validation -> Hono auth/authorization -> transaction/RPC -> constraints/audit -> commit -> invalidation -> client refetch. Do not report success before commit. Use idempotency key and request fingerprint for money and source conversion; version conflict and stale UI recovery.
- Do not maintain balances manually. Read derived current revisions and confirmed settlements; private IOUs share pure integer-safe helpers, not access scopes.
- Scheduled jobs: occurrence uniqueness, bounded batch, retry after failure, no duplicated bill/chore/notifications. Avoid broad service-key endpoints.
- File operations: verify entity/participant access, validate metadata/type/size, private storage path & RLS, restricted signed URLs or authenticated downloads; remove orphaned files through safe bounded jobs.

## Integration verification gate
Before exact package versions are frozen: inspect local software versions, peer constraints, supported Worker build and run a local SPA deep-link plus JSON /api/health smoke, typecheck/lint/test. Don't install beta or deprecated packages simply because they are new. Pin tested versions and commit lockfile.
