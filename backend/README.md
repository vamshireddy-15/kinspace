# backend/

Hono REST API running on Cloudflare Workers (mounted at `/api/*` via `wrangler.jsonc`).

- **`index.ts`** — App entry point, security headers (`no-store`, `nosniff`, `no-referrer`), route mounting, and JSON `404`/`500` handlers.
- **`middleware/auth.ts`** — `requireGoogleUser()` verifies the Supabase JWT Bearer token and returns a **user-scoped** client (never `service_role`).
- **`routes/`** — Feature routers matching `frontend/features/`: `health`, `identity`, `dashboard`, `workspaces`, `guest-claims`, `money`, `living`, `travel`, `communication`, `ious`.
- **`utils/env.ts`** — Non-secret Worker binding types and runtime config checks.

Every database mutation executes as the authenticated user under PostgreSQL RLS and transactional RPCs.

## Database

The [Supabase database guide](../supabase/README.md) links to SQL migrations, RLS policies and database tests. The `supabase/` directory remains at the repository root to preserve the existing CLI link and CI configuration. The Explorer hides it by default; open it from this link or change the [editor settings](../.vscode/settings.json).
