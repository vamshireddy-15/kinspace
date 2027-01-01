# Phase 2.1 - hosted Supabase and authentication preparation

> **Historical record (26 December 2026).** This page preserves the original Google-only preparation plan. The current source implements Google and verified email/password sign-in. For current local configuration, see the [local setup guide](LOCAL_SETUP.md), [security design](SECURITY.md) and [deployment notes](DEPLOYMENT.md).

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
4. For protected `/api/me`, send the current access token in Bearer header. Hono validates via Supabase `auth.getUser(token)` over trusted configured URL (auth server validation), not decoding JWT or trusting caller IDs. Require valid authenticated non-anonymous user; create request-specific Supabase client with frontend/public/publishable key plus that bearer token; DB executes RLS as user. Auth-service failure fails closed and is distinguished from invalid credentials. Never use a service/secret key for ordinary queries. No-store private responses, redact tokens/URLs/errors, safe status codes. Sign-out invalidates client state; access tokens can remain valid until expiry depending on provider behavior; do not promise instant revocation without testing.
5. UI: preserve `others/design-system/kinspace/MASTER.md` and reuse existing buttons, forms, loading and feedback patterns. Google unavailable state stays honest until config and real provider flow verified. No working login visual simulated.

SDK metadata check: current registry reports `@supabase/supabase-js@2.121.0` requires Node >=22; not installed yet, reverify compatibility before implementation. Official references: https://supabase.com/docs/guides/auth/sessions/pkce-flow ; https://supabase.com/docs/reference/javascript/auth-getuser ; https://supabase.com/docs/guides/auth/social-login/auth-google ; https://developers.cloudflare.com/workers/configuration/environment-variables/ .

## Profile and RLS draft

`supabase/migrations/20261226000000_identity_profiles.sql`: one `profiles.id` FK to `auth.users.id`, nullable user-editable display label (trimmed, 1–60 chars if present), immutable creation timestamp. No email, OAuth provider data, roles, money or workspace records. Profile creation is an explicit authenticated bootstrap (id from verified user; idempotent insert then read, not a mutation through GET). No trusted metadata trigger or elevated RPC. On deleting an auth account, only this identity profile row cascades; future financial history deletion/anonymization remains separately reviewed. No user-accessible DELETE. Restrict column grants to insert id/label and update label only; own-row RLS for select/insert/update, no public profile search. A user cannot change another account's rows or their own identity/timestamp. Later workspace member labels must have separately scoped access, not broaden profile RLS.

`supabase/tests/database/profiles.test.sql` has 12 pgTAP assertions (synthetic auth.users fixtures and local role/claim emulation ONLY, not a real authentication flow). Covers RLS flag, anonymous grants, own create/read/update, other account rejection, immutable identity, blank label, denied deletion, cross-account visibility and mutation. Check the database job for execution evidence. Actual HTTP direct-user RLS attempts, token invalid/expired/wrong-project, Google callback and sign-out tests are next gates. See https://supabase.com/docs/guides/database/postgres/row-level-security and https://supabase.com/docs/guides/local-development/testing/overview.

## Environment contract (no values populated)

`others/config/.env.example` lists names only, no real credentials. Future `.env.local` contains browser-safe URL and publishable key only; `backend/.dev.vars` contains Worker URL and publishable key (Wrangler local bindings); no `VITE_*` secrets ever. Validate required pair and local/production origin at startup, fail closed on missing config in auth routes while health remains available. Google client ID/secret configured only in hosted Supabase Auth after approval. Never commit service role/secret key, OAuth secret, signing keys, local CLI state, or token dumps. `.env`, `.env.local`, `.dev.vars`, signing_keys.json and supabase .temp ignored. No cloud login, linked project, provider credentials, paid infrastructure, deployment.

## Acceptance gate

Require a green database job, verified development connection and migration history, reviewed hosted Auth settings and confirmed anonymous denial. Record evidence without credentials. Stop for approval before Google configuration or functional sign-in.

## Phase 2.2 implementation and manual verification

Development project: kinspace-dev. Approved Phase 2.1 on 26 December 2026 with hosted migration and initial authorization evidence. Google OAuth is implemented locally, but must remain unavailable until the provider is configured. Follow the current documentation at https://supabase.com/docs/guides/auth/social-sign-in/auth-google and https://developers.google.com/workspace/guides/configure-oauth-consent.

1. Google Cloud: create separate development project, configure Branding (Kinspace), External audience in Testing, owner-approved test user(s), basic openid/email/profile scopes only. Create Web application OAuth client. Use the exact Supabase Auth callback displayed by the dashboard (https://<development-project-ref>.supabase.co/auth/v1/callback). Do not publish the consent screen or configure billing. Keep OAuth Client ID and Secret in Google/Supabase dashboards alone.
2. Supabase: enable Google with that client, keep all other auth providers/anonymous sign-in and manual linking disabled, new-user registration enabled, nonce checks enabled, refresh token rotation enabled. Site URL http://127.0.0.1:5173, exact redirect http://127.0.0.1:5173/auth/callback. No wildcard or preview URL. Disable automatic new-table exposure and use explicit grants. Confirm settings in the development dashboard before testing.
3. Local: `npm.cmd run dev` in your ordinary PowerShell terminal with Node 24 from README, visit http://127.0.0.1:5173/sign-in. Continue with Google (disabled unless live settings confirm Google-only and correct origin). Choose your approved test account. Verify redirect from Google to Supabase to app callback and URL cleanup. First verified user automatically receives one RLS-protected profile row. Optional display name or Skip then account. If first onboarding is interrupted, returning to the account is allowed because profile already exists. Edit name is available on /account.
4. Refresh /account and verify the session remains; sign out and verify /account and /onboarding redirect to sign-in. Sign in again and verify returning account shows saved name and skips first-time onboarding. Confirm the profile count for your test user is one in the dashboard without sharing identifiers or tokens. Try cancellation at Google, and second account access isolation with two controlled test users. Never put token values in chat, screenshots or test traces.
5. If Worker returns AUTH_UNAVAILABLE, verify local terminal network and actual Auth service response. A missing bearer returns 401. Do not relax token validation, use service keys or disable certificate checks. Access tokens can remain valid until expiry after logout; test session behavior rather than promising immediate revocation.

See TASKS.md for current evidence and pending acceptance. No further migration, GitHub push or deployment in this phase without explicit approval.

### Phase 2.2 live verification summary (26 December 2026)

- Live `kinspace-dev` `/auth/v1/settings` confirmed Google-only enabled (`google=True`, `email=False`, `phone=False`, `anonymous=False`, `disable_signup=False`, `saml=False`, `passkeys=False`).
- Live hosted anonymous REST `GET/POST/PATCH/DELETE /rest/v1/profiles` returned HTTP `401` (`42501` permission denied). Local Worker `GET /api/me` returned HTTP `401` (`no-store`, `no-referrer`, `nosniff`) for both missing and invalid synthetic Bearer tokens.
- Owner completed and confirmed **all 9 manual Google OAuth checks passing** (cancelled flow recovery, Account A first login, automatic profile bootstrap, onboarding save, refresh persistence, logout redirects, returning login skipping onboarding with 1 profile row, Account B skip with 2 total rows, browser isolation, and `390px` mobile light/dark).
- Authenticated cross-account read/update RLS isolation is verified in CI by the green `database` pgTAP job (`51966898617` / `160672641322`, 12 assertions in `supabase/tests/database/profiles.test.sql`). Direct live hosted HTTP cross-account JWT probes were not run by the agent because real user session tokens and UUIDs are never requested in chat.
- Phase 2.2 is ready for owner acceptance gate review; no Phase 2.3 workspace code or production deployment authorized.

## Email and password extension — 29 December 2026

Owner approved adding email/password alongside Google. The previous Google-only settings and test results above are historical. The browser checks enabled providers and exposes email sign-in, account creation (when signup is enabled), confirmation links, and password recovery through Supabase Auth; the shared PKCE callback branches on the SDK recovery result. Passwords are transmitted directly to Supabase Auth, never to the Kinspace Worker, and are not stored in app tables or logged. Existing Google users retain their IDs; do not recreate accounts or manually merge identities.

Before enabling email on either project:

- Confirm that the updated Worker and browser bundle are deployed to that environment (old code rejects email and disables Google when email is enabled). Test in development first.
- Supabase Auth > Sign In / Providers > Email: enable Email provider, keep **Confirm email** enabled, minimum password length at least 10, secure email change enabled. Keep phone/anonymous/other providers and manual linking disabled. Do not disable email confirmation to work around email delivery.
- Configure custom SMTP for public addresses. Supabase's built-in SMTP is limited to project team addresses and is not intended for public production delivery. See https://supabase.com/docs/guides/auth/auth-smtp. Use verified sender domain and store SMTP credentials only in Supabase dashboard. No paid service or account configuration is implied.
- Site URL and exact /auth/callback redirect must match current canonical app origin. With default PKCE confirmation/recovery links users must open the email in the browser that requested it. Do not add wildcard redirects.
- Test confirmed registration, unconfirmed login denial, wrong password, duplicate signup privacy, recovery link expiry/reuse, new-password login, Google sign-in with email provider enabled, same-email automatic linking, invite continuation and RLS across two verified email/Google accounts. Test account deactivation after fresh sign-in; original database freshness check is based on token age, not proof of a password challenge.

This extension is local only until reviewed; no hosted Auth settings or migrations were changed.
