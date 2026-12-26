# Phase 2.1 — local Supabase and authentication preparation

Status (26 December 2026): local CLI initialized, schema and security test draft prepared, database runtime blocked by missing Docker. Authentication is NOT implemented and the public sign-in stays unavailable. No hosted Supabase project is linked and no Google credentials have been configured. Do not proceed to functional authentication or workspaces until the local database gate passes.

## Reproducible local infrastructure

- Use portable Node 24.24.0/npm 11.21.3 from README. `supabase@3.8.0` is pinned as a project dev dependency; use `npx --no-install supabase` (not a floating downloaded version). Installed with `--ignore-scripts`; the registry metadata identifies platform-specific optional CLI packages. `supabase init` generated the committed JSONC config. Retain standard Docker stack, not the experimental stack.
- Install Docker Desktop from https://docs.docker.com/desktop/setup/install/windows-install/ with WSL 2 Linux containers. Educational/personal use is eligible for the free license (https://docs.docker.com/subscription-billing/desktop-license/); no purchase required. On the user terminal verify `wsl --status`, `docker version`, `docker info` (do not send unrelated diagnostic data). Agent WSL query was denied, so actual WSL/virtualization status is unverified. Start Docker Desktop first. No account setup is needed for this task.
- Only on the local machine, not public networks: create a dedicated Docker bridge with loopback-only host port binding, then start Supabase. Before reset, verify status explicitly says no linked project and local paths/ports 54321 API, 54322 PostgreSQL, 54323 Studio. `db reset --local` deletes only the local synthetic DB; never run it against real or linked data. First image pull requires network/disk/RAM.

```powershell
$env:SUPABASE_TELEMETRY_DISABLED = '1'
npx.cmd --no-install supabase --version
docker version
docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' kinspace-local
npx.cmd --no-install supabase start --network-id kinspace-local
# Do not paste status output into chat; it may print local credentials.
npx.cmd --no-install supabase status
# Only after confirming the local-only target and permission to reset synthetic data:
npx.cmd --no-install supabase db reset --local
npx.cmd --no-install supabase test db --local
```

If the network already exists, first verify its host-binding setting, rather than recreating/deleting it. Stop the local stack when finished (`npx.cmd --no-install supabase stop`); no linked project, no `db push`. Config uses Postgres 17 from generated local defaults, app URL `http://127.0.0.1:5173`, exact callback URL `http://127.0.0.1:5173/auth/callback`, email and SMS providers off, anonymous sign-ins and manual linking off. Google remains unconfigured/disabled. Refresh token rotation enabled. Explicit API grants are required; no seed dataset. Do not expose the local database or Studio publicly. Local development guide: https://supabase.com/docs/guides/local-development and CLI setup https://supabase.com/docs/guides/local-development/cli/getting-started.

## Planned OAuth PKCE flow (not implemented)

1. React uses one Supabase browser client with the publishable key, `flowType: 'pkce'`, SDK-managed session persistence/refresh, explicit code exchange (`detectSessionInUrl: false`). No custom token storage or copies in Zustand. A sign-in action calls `signInWithOAuth({provider:'google', options:{redirectTo: fixed callback}})` only when configured. OAuth credentials live in Supabase Auth configuration, never React or the application's ordinary Worker.
2. Supabase redirects to Google and back to its provider callback; Supabase redirects the browser to the exact app `/auth/callback`. Exchange the short-lived single-use code with `exchangeCodeForSession`; SDK holds the verifier. Handle error/cancel/missing/expired/duplicate code, clear callback query from browser history, no code logging or arbitrary external redirect. Do not permit wildcard redirect URLs; validate any future invite continuation against same-origin internal destinations. Google console callback differs from app callback; confirm exact local callback when provider setup is approved.
3. React AuthProvider tracks initializing/unconfigured/signed-out/authenticated/error states. Single auth listener with cleanup, protected route UX, explicit sign-out, clear user-specific data/cache/subscriptions on session changes or logout. Browser SDK persistence has XSS risk: avoid injecting HTML, CSP and dependencies review, keep access token within SDK, no service role key. Session presence is never treated as server authorization. No Google access/refresh token storage or unnecessary Google scopes.
4. For protected `/api/me`, send the current access token in Bearer header. Hono validates via Supabase `auth.getUser(token)` over trusted configured URL (auth server validation), not decoding JWT or trusting caller IDs. Require valid authenticated non-anonymous user; create request-specific Supabase client with public/publishable key plus that bearer token; DB executes RLS as user. Auth-service failure fails closed and is distinguished from invalid credentials. Never use a service/secret key for ordinary queries. No-store private responses, redact tokens/URLs/errors, safe status codes. Sign-out invalidates client state; access tokens can remain valid until expiry depending on provider behavior; do not promise instant revocation without testing.
5. UI: preserve `design-system/kinspace/MASTER.md` and reuse existing buttons, forms, loading and feedback patterns. Google unavailable state stays honest until config and real provider flow verified. No working login visual simulated.

SDK metadata check: current registry reports `@supabase/supabase-js@2.121.0` requires Node >=22; not installed yet, reverify compatibility before implementation. Official references: https://supabase.com/docs/guides/auth/sessions/pkce-flow ; https://supabase.com/docs/reference/javascript/auth-getuser ; https://supabase.com/docs/guides/auth/social-login/auth-google ; https://developers.cloudflare.com/workers/configuration/environment-variables/ .

## Profile and RLS draft

`supabase/migrations/20261226000000_identity_profiles.sql`: one `profiles.id` FK to `auth.users.id`, nullable user-editable display label (trimmed, 1–60 chars if present), immutable creation timestamp. No email, OAuth provider data, roles, money or workspace records. Profile creation is an explicit authenticated bootstrap (id from verified user; idempotent insert then read, not a mutation through GET). No trusted metadata trigger or elevated RPC. On deleting an auth account, only this identity profile row cascades; future financial history deletion/anonymization remains separately reviewed. No user-accessible DELETE. Restrict column grants to insert id/label and update label only; own-row RLS for select/insert/update, no public profile search. A user cannot change another account's rows or their own identity/timestamp. Later workspace member labels must have separately scoped access, not broaden profile RLS.

`supabase/tests/database/profiles.test.sql` has 12 pgTAP assertions (synthetic auth.users fixtures and local role/claim emulation ONLY, not a real authentication flow). Covers RLS flag, anonymous grants, own create/read/update, other account rejection, immutable identity, blank label, denied deletion, cross-account visibility and mutation. Tests are written but **not executed** until Docker. Run a full clean reset + pgTAP; actual HTTP direct-user RLS attempts, token invalid/expired/wrong-project, Google callback and sign-out tests are next gates. See https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/local-development/testing/overview.

## Environment contract (no values populated)

`.env.example` lists names only, no real credentials. Future `.env.local` contains browser-safe URL and publishable key only; `.dev.vars` contains Worker URL and publishable key (Wrangler local bindings); no `VITE_*` secrets ever. Validate required pair and local/production origin at startup, fail closed on missing config in auth routes while health remains available. Google client ID/secret configured only in local Supabase Auth using ignored environment values after approval. Never commit service role/secret key, OAuth secret, signing keys, local CLI state, or token dumps. `.env`, `.env.local`, `.dev.vars`, signing_keys.json and supabase .temp ignored. No cloud login, linked project, provider credentials, paid infrastructure, deployment.

## Gate / blockers

CLI 3.8.0 installed/initialized; config parsed; `supabase status` exited 1 `StatusDbInspectError`: Docker/Podman command not found, linked_project null. TCP probes 54321/54322 failed, no DB connectivity; migrations, pgTAP and real OAuth unverified. Supabase, Cloudflare and React agent skills not found in available project/user skill directories; consulted official current docs instead, no unreviewed skill installation. Only UI/UX Pro Max present and previously used; no new authentication screens in this task. User must install/start Docker, then local start, migration reset and pgTAP under agreed scope. Ask separately before external Google/Supabase accounts/credentials. Stop until local infra is verified.
