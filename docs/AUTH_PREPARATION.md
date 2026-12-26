# Phase 2.1 - hosted Supabase and authentication preparation

Hosted development approved on 26 December 2026. The database connection is pending. Sign-in stays unavailable.

## Development setup

1. Confirm an isolated free development project with the owner before provisioning or configuring credentials. Suggested name `kinspace-dev`, Mumbai if available. Keep production separate. Use synthetic data only.
2. Confirm the project URL and PostgreSQL version. Compare hosted settings with `supabase/config.jsonc`, which applies only to the CLI stack. Require explicit grants, disable automatic exposure of new tables, disable email, SMS, anonymous sign-ins and manual linking, and verify refresh token rotation. Keep Google disabled pending separate approval.
3. Set the site URL to `http://127.0.0.1:5173` and allow the exact app redirect `http://127.0.0.1:5173/auth/callback`. Google's authorized redirect uses the hosted Supabase provider callback shown in the dashboard.
4. After approval, put the same development URL and publishable key in each ignored file using the names below. Keep the database password, account tokens and Google secret out of chat and the repository.
5. Wait for a passing database job. Confirm the development target and review pending migrations before authorizing a hosted change. Verify migration history, RLS, grants and anonymous read denial on the development project. Never reset hosted data or run synthetic SQL fixtures there.

## Database verification in GitHub Actions

Foundation CI installs the locked Supabase CLI (3.8.0) and starts a disposable database on the Linux runner. The CLI defaults to local for reset and test. No project link, deployment, cloud credentials or laptop Docker installation is needed. The job reapplies migrations from scratch and runs pgTAP. See the database job on the commit under Actions. A passing SQL suite alone does not verify hosted connectivity or Google sign-in.

## Planned OAuth PKCE flow (not implemented)

1. React uses one Supabase browser client with the publishable key, `flowType: 'pkce'`, SDK-managed session persistence/refresh, explicit code exchange (`detectSessionInUrl: false`). No custom token storage or copies in Zustand. A sign-in action calls `signInWithOAuth({provider:'google', options:{redirectTo: fixed callback}})` only when configured. OAuth credentials live in Supabase Auth configuration, never React or the application's ordinary Worker.
2. Supabase redirects to Google and back to its provider callback; Supabase redirects the browser to the exact app `/auth/callback`. Exchange the short-lived single-use code with `exchangeCodeForSession`; SDK holds the verifier. Handle error/cancel/missing/expired/duplicate code, clear callback query from browser history, no code logging or arbitrary external redirect. Do not permit wildcard redirect URLs; validate any future invite continuation against same-origin internal destinations. Google console callback differs from app callback; confirm the hosted provider callback when provider setup is approved.
3. React AuthProvider tracks initializing/unconfigured/signed-out/authenticated/error states. Single auth listener with cleanup, protected route UX, explicit sign-out, clear user-specific data/cache/subscriptions on session changes or logout. Browser SDK persistence has XSS risk: avoid injecting HTML, CSP and dependencies review, keep access token within SDK, no service role key. Session presence is never treated as server authorization. No Google access/refresh token storage or unnecessary Google scopes.
4. For protected `/api/me`, send the current access token in Bearer header. Hono validates via Supabase `auth.getUser(token)` over trusted configured URL (auth server validation), not decoding JWT or trusting caller IDs. Require valid authenticated non-anonymous user; create request-specific Supabase client with public/publishable key plus that bearer token; DB executes RLS as user. Auth-service failure fails closed and is distinguished from invalid credentials. Never use a service/secret key for ordinary queries. No-store private responses, redact tokens/URLs/errors, safe status codes. Sign-out invalidates client state; access tokens can remain valid until expiry depending on provider behavior; do not promise instant revocation without testing.
5. UI: preserve `design-system/kinspace/MASTER.md` and reuse existing buttons, forms, loading and feedback patterns. Google unavailable state stays honest until config and real provider flow verified. No working login visual simulated.

SDK metadata check: current registry reports `@supabase/supabase-js@2.121.0` requires Node >=22; not installed yet, reverify compatibility before implementation. Official references: https://supabase.com/docs/guides/auth/sessions/pkce-flow ; https://supabase.com/docs/reference/javascript/auth-getuser ; https://supabase.com/docs/guides/auth/social-login/auth-google ; https://developers.cloudflare.com/workers/configuration/environment-variables/ .

## Profile and RLS draft

`supabase/migrations/20261226000000_identity_profiles.sql`: one `profiles.id` FK to `auth.users.id`, nullable user-editable display label (trimmed, 1–60 chars if present), immutable creation timestamp. No email, OAuth provider data, roles, money or workspace records. Profile creation is an explicit authenticated bootstrap (id from verified user; idempotent insert then read, not a mutation through GET). No trusted metadata trigger or elevated RPC. On deleting an auth account, only this identity profile row cascades; future financial history deletion/anonymization remains separately reviewed. No user-accessible DELETE. Restrict column grants to insert id/label and update label only; own-row RLS for select/insert/update, no public profile search. A user cannot change another account's rows or their own identity/timestamp. Later workspace member labels must have separately scoped access, not broaden profile RLS.

`supabase/tests/database/profiles.test.sql` has 12 pgTAP assertions (synthetic auth.users fixtures and local role/claim emulation ONLY, not a real authentication flow). Covers RLS flag, anonymous grants, own create/read/update, other account rejection, immutable identity, blank label, denied deletion, cross-account visibility and mutation. Check the database job for execution evidence. Actual HTTP direct-user RLS attempts, token invalid/expired/wrong-project, Google callback and sign-out tests are next gates. See https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/local-development/testing/overview.

## Environment contract (no values populated)

`.env.example` lists names only, no real credentials. Future `.env.local` contains browser-safe URL and publishable key only; `.dev.vars` contains Worker URL and publishable key (Wrangler local bindings); no `VITE_*` secrets ever. Validate required pair and local/production origin at startup, fail closed on missing config in auth routes while health remains available. Google client ID/secret configured only in hosted Supabase Auth after approval. Never commit service role/secret key, OAuth secret, signing keys, local CLI state, or token dumps. `.env`, `.env.local`, `.dev.vars`, signing_keys.json and supabase .temp ignored. No cloud login, linked project, provider credentials, paid infrastructure, deployment.

## Acceptance gate

Require a green database job, verified development connection and migration history, reviewed hosted Auth settings and confirmed anonymous denial. Record evidence without credentials. Stop for approval before Google configuration or functional sign-in.
