# Kinspace Early-Access Preview Deployment Guide

This guide documents how to deploy the **current verified** Kinspace application as a public HTTPS early-access preview on **Cloudflare Workers Static Assets + Hono** (free tier), while keeping development (`kinspace-dev`) strictly isolated from the preview database (`kinspace-preview`).

> **Important rule:** Never push unverified or uncommitted migrations (for example, in-progress Phase 2.3 workspace drafts) to `kinspace-preview`. Only deploy commits whose GitHub Actions `verify` and `database` jobs are green.

---

## 1. Environment Separation (Free Tier)

| Layer | Local Development | Public Early-Access Preview |
| --- | --- | --- |
| **Worker name** | `kinspace` (`workers_dev: false`) | `kinspace-preview` (`workers_dev: true`) |
| **Worker config** | `backend/wrangler.jsonc` top-level | `backend/wrangler.jsonc` → `env.preview` (`CLOUDFLARE_ENV=preview`) |
| **URL** | `http://127.0.0.1:5173` | `https://kinspace-preview.<your-subdomain>.workers.dev` |
| **Supabase project** | `kinspace-dev` | `kinspace-preview` (separate free project, Mumbai `ap-south-1` if available) |
| **Browser env file** | `.env.local` (ignored by Git) | `.env.preview.local` (ignored by Git; loaded by `vite build --mode preview`) |
| **Worker runtime secrets** | `backend/.dev.vars` (ignored by Git) | Cloudflare Worker secrets (`wrangler secret put ... --env preview`) |
| **Google OAuth** | Separate dev OAuth client (Testing) | Separate preview OAuth client (or explicit preview callback) |
| **Allowed callback** | `http://127.0.0.1:5173/auth/callback` | `https://kinspace-preview.<your-subdomain>.workers.dev/auth/callback` |

Supabase Free allows **2 active free projects per organization**, so `kinspace-dev` and `kinspace-preview` both fit on the free tier. Cloudflare Workers Free includes `workers.dev` HTTPS hosting, Static Assets, and generous daily request limits with no credit card required.

---

## 2. One-Time Setup Checklist

### A. Authenticate Cloudflare Wrangler

In ordinary Windows PowerShell (with portable Node 24 on `PATH`):

```powershell
Set-Location 'C:\Users\shriy\Desktop\kinspace'
$runtime = 'C:\Users\shriy\Documents\Codex\2026-12-25\new-chat-3\work\runtime\node-v24.24.0-win-x64'
$env:Path = "$runtime;$env:Path"
npx.cmd wrangler login
npx.cmd wrangler whoami
```

Verify your Cloudflare `workers.dev` subdomain in the Cloudflare Dashboard (Workers & Pages → Overview) if you have not claimed one yet. Do **not** enable any paid plan or add billing.

### B. Create Separate Free Supabase Preview Project (`kinspace-preview`)

1. In the Supabase Dashboard, create a **new Free project** named `kinspace-preview` (region: Mumbai `ap-south-1` if available). Keep `kinspace-dev` untouched.
2. Save the new project's **Project URL** (`https://<preview-ref>.supabase.co`) and **Publishable key** (`sb_publishable_...`). Never copy the `secret` / `service_role` key into React or ordinary Worker bindings.
3. Apply **only** the verified Phase 2.2 profile migration (`supabase/migrations/20261226000000_identity_profiles.sql`) in the `kinspace-preview` SQL Editor — do **not** run `supabase/migrations/20261226010000_workspaces.sql` until Phase 2.3 is verified and approved.
4. In **Project Settings → Data API**, confirm automatic exposure of new tables is disabled and explicit grants are required.
5. In **Authentication → Providers**, disable Email, Phone, Anonymous Sign-ins, and Manual Linking. Keep New User Signups enabled and Refresh Token Rotation enabled.

### C. Configure Google OAuth for Preview

1. In Google Cloud **Auth Platform**, create a separate Web Application OAuth client (or add a dedicated preview client so dev/preview remain isolated):
   - **Audience:** External, **Testing** mode (add your approved test user emails; do not publish consent screen or enable billing).
   - **Scopes:** Basic `openid`, `email`, `profile` only.
   - **Authorized redirect URI:** `https://<preview-ref>.supabase.co/auth/v1/callback` (exact value shown in `kinspace-preview` → Authentication → Sign In / Providers → Google).
   - **Authorized JavaScript origin:** `https://kinspace-preview.<your-subdomain>.workers.dev`
2. Paste the Client ID and Client Secret **only** into `kinspace-preview` → Authentication → Providers → Google, enable Google, and enable nonce checks.
3. In `kinspace-preview` → **Authentication → URL Configuration**:
   - **Site URL:** `https://kinspace-preview.<your-subdomain>.workers.dev`
   - **Redirect URLs:** `https://kinspace-preview.<your-subdomain>.workers.dev/auth/callback` (no wildcards).

### D. Configure Preview Environment Variables & Secrets

1. Create ignored file `.env.preview.local` (never commit it) containing **only browser-safe values**:
   ```dotenv
   VITE_SUPABASE_URL=https://<preview-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<preview-key>
   VITE_APP_ORIGIN=https://kinspace-preview.<your-subdomain>.workers.dev
   ```
   > Why `VITE_APP_ORIGIN`? `frontend/features/auth/client.ts` refuses to enable Google sign-in unless `window.location.origin` exactly matches the configured HTTPS preview origin, preventing spoofed-origin redirects.

2. Upload the Worker's runtime bindings as encrypted secrets on the `kinspace-preview` Worker (do **not** paste secrets into `backend/wrangler.jsonc` or chat):
   ```powershell
   npx.cmd wrangler secret put SUPABASE_URL --config backend/wrangler.jsonc --env preview
   npx.cmd wrangler secret put SUPABASE_PUBLISHABLE_KEY --config backend/wrangler.jsonc --env preview
   ```
   Note: Neither is a `service_role` key; storing them as Worker secrets keeps environment configuration out of Git and prevents accidental overwrites during deploys.

---

## 3. Repeatable Release Procedure

Every subsequent release must follow these exact steps:

1. **Confirm CI is green** on the release commit (`verify` + `database` jobs in GitHub Actions).
2. **Run local checks:**
   ```powershell
   npm.cmd run format:check
   npm.cmd run lint
   npm.cmd run test
   npm.cmd run typecheck
   ```
3. **Build specifically for `preview`:**
   ```powershell
   $env:CLOUDFLARE_ENV = 'preview'
   npm.cmd run build -- --mode preview
   ```
   Confirm `dist/kinspace/wrangler.json` targets `"name": "kinspace-preview"` and `"workers_dev": true`, and verify the built `dist/client/assets/` bundle references your `kinspace-preview` Supabase ref and `workers.dev` origin — **never** `kinspace-dev` (`shrmhiyvmlifzfldlbnv`).
4. **Dry-run package check:**
   ```powershell
   npx.cmd wrangler deploy --dry-run --config dist/kinspace/wrangler.json
   ```
5. **Deploy:**
   ```powershell
   npx.cmd wrangler deploy --config dist/kinspace/wrangler.json
   ```
6. **Clean up environment variable in your shell:**
   ```powershell
   Remove-Item Env:CLOUDFLARE_ENV -ErrorAction SilentlyContinue
   ```

> **Note:** `vite build --mode preview` copies local Worker bindings from `backend/.dev.vars` into `dist/kinspace/.dev.vars` for local preview convenience, **but `wrangler deploy` never uploads `.dev.vars`**. Production runtime values always come from `wrangler secret put --env preview`.

---

## 4. Post-Deployment Verification Checklist

Run against `https://kinspace-preview.<your-subdomain>.workers.dev` (replace `<URL>`):

1. **HTTPS & Security Headers:**
   - `GET <URL>/` → HTTP `200`, valid TLS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Content-Security-Policy` present.
2. **Worker API & SPA Routing:**
   - `GET <URL>/api/health` → HTTP `200`, JSON `{"status":"ok","service":"kinspace-api"}`, `Cache-Control: no-store`.
   - `GET <URL>/api/me` (no token) → HTTP `401`, JSON `UNAUTHORIZED`, `Cache-Control: no-store`.
   - `GET <URL>/api/unknown` → HTTP `404`, JSON `NOT_FOUND` (not HTML).
   - `GET <URL>/foundation/status` → HTTP `200` HTML (SPA fallback works on refresh).
   - `GET <URL>/auth/callback` → HTTP `200` HTML with `Cache-Control: no-store`.
3. **Database RLS (on `kinspace-preview`):**
   - `GET/POST/PATCH/DELETE https://<preview-ref>.supabase.co/rest/v1/profiles` with only `apikey` (no user JWT) → HTTP `401`, PostgreSQL `42501`.
4. **Live Google OAuth Flow (manual, test accounts only):**
   - Open `<URL>/sign-in` on desktop and `390px` mobile.
   - Verify button enables only when `kinspace-preview` confirms Google-only.
   - Sign in, confirm URL query cleanup on `/auth/callback`, profile creation, onboarding save/skip, refresh persistence, logout redirect, and returning login skipping onboarding.
   - Confirm zero emails, tokens, or UUIDs appear in logs (query string redaction is enabled via `observability.redact_query_string: true`).
5. **UX & Accessibility:**
   - Verify light mode default, dark mode toggle persistence, keyboard focus, brand loader splash/route transitions, and clear labeling of illustrative previews vs live features.

---

## 5. Rollback & Observability

- **View live logs:** `npx.cmd wrangler tail --config backend/wrangler.jsonc --env preview` (Ctrl+C to stop). Query strings are redacted automatically.
- **Rollback Worker code:** `npx.cmd wrangler rollback --config backend/wrangler.jsonc --env preview` (rolls back Worker code and static assets; database migrations are **not** rolled back automatically).
- **Secrets check:** `npx.cmd wrangler secret list --config backend/wrangler.jsonc --env preview` lists secret **names** only (never values).

---

## 6. Known Preview Scope & Free-Tier Caveats

- Supabase Free projects may pause after 7 days of inactivity — wake `kinspace-preview` from the dashboard before demos if paused.
- Live deployed scope on `kinspace-preview` covers **all V1 implemented modules** (Google OAuth, workspaces, shared expenses/settlements, guests/reminders/claiming, Shared Living, Group Travel, private Realtime chat/announcements/polls, Activity center, Private IOUs, account export/deactivation, `/privacy`, `/terms`, installable PWA, and opt-in read-only offline trip itineraries — 11/11 migrations).
- Interactive walkthroughs on `/` are always clearly labeled local sample demonstrations.

---

## 7. Live Early-Access Preview Record (27 December 2026)

- **Public URL:** `https://kinspace-preview.vamshireddy1512.workers.dev`
- **Cloudflare Worker:** `kinspace-preview` (Version ID: **`ab12ea06-5694-43ef-9312-5948e0de68cd`**; deployed from verified commit `6b0ebc9`, CI run [`52096254585`](https://github.com/vamshireddy-15/kinspace/actions/runs/52096254585) — **158 pgTAP assertions**).
- **Previous rollback version:** `54fedeec-0b3c-42f1-bc38-a08680a9a716` (`2026-12-26T18:35:17.760Z`).
- **Isolated Preview DB:** `kinspace-preview` (`uverrrpbkxytibhkyusl`, `eu-west-1`, Postgres 17.12). All **9** migrations (`20261226000000` → `20261227060000`) applied cleanly in order. Existing `public.profiles` data preserved (`profiles_count = 1`).
  - `total_tables = 34`, `rls_enabled = 34`, `anon_readable = 0`.
  - `realtime.messages` policies installed: `ws_realtime_insert`, `ws_realtime_select`.
  - Auth settings confirmed: `google=True, email=False, phone=False, anonymous=False, disable_signup=False`.
- **Note on backup / rollback:** Supabase CLI `db dump` requires Docker (not installed on this workstation), and Supabase Free does not include automated PITR. All 8 migrations applied after `20261226000000` are strictly additive (`profiles_count = 1` preserved before and after). Worker code rolls back via `wrangler rollback --name kinspace-preview`; DB schema changes are not rolled back automatically.
- **Note on Vite/Wrangler deploy gotcha:** Always unset `CLOUDFLARE_ENV` before running `wrangler deploy --config dist/kinspace/wrangler.json` because Vite already flattens `name: "kinspace-preview"` into `dist/kinspace/wrangler.json` (keeping `CLOUDFLARE_ENV=preview` caused a stray `kinspace-preview-preview` worker, which was deleted immediately).
- **Verified live checks:**
  - Worker secrets (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`) confirmed intact on `kinspace-preview` (names only).
  - Bundle isolation check: `has_preview_ref=True`, `has_dev_ref=False`, `has_preview_origin=True`.
  - HTTPS page headers: `/`, `/sign-in`, `/foundation/status` → `200` (`nosniff`, `DENY`, `no-referrer`, CSP present); `/auth/callback` → `200` with `Cache-Control: no-store`.
  - Live Worker API: `/api/health` → `200` JSON `no-store`; `/api/me` (missing & bad JWT), `/api/dashboard`, `/api/workspaces`, `/api/ious`, `/api/workspaces/:id/living`, `/api/workspaces/:id/travel`, `/api/workspaces/:id/chat` → all `401` JSON `no-store`; `/api/unknown` → `404` JSON `no-store`.
  - Live anonymous REST `GET` on `profiles`, `workspaces`, `expenses`, `ious`, `bill_templates`, `personal_trip_expenses`, `guest_claim_invitations`, `workspace_messages` → all HTTP `401`.
  - Live Playwright (`1440x900` desktop & `390x844` mobile): `overflowHome=false`, **`googleEnabled=true`**, `darkScheme=dark`, **`console_errors=0`**.
- **Not yet marked production-ready:** Live authenticated multi-account smoke tests (Google OAuth login, workspace creation, financial operations, guest claiming, household/travel tools, private Realtime chat across two devices, and removal channel rotation) remain pending owner verification on the deployed preview URL.
- **Harmless CSP note:** `zod` v4 runs a `try { new Function() } catch {}` feature-detection probe that emits a single `securitypolicyviolation` event (`script-src -> eval`) without throwing a console error or requiring `'unsafe-eval'`. Do **not** add `'unsafe-eval'`.

---

## 8. Updated Early-Access Preview Record (28 December 2026)

- **Public URL:** `https://kinspace-preview.vamshireddy1512.workers.dev`
- **Cloudflare Worker:** `kinspace-preview` (Version ID: **`1da0efda-1844-4bfd-9bc4-65c7774623ca`**; deployed from verified commit `73e3c01`, CI run [`52335662563`](https://github.com/vamshireddy-15/kinspace/actions/runs/52335662563) — **178 pgTAP assertions**).
- **Previous rollback version:** `ab12ea06-5694-43ef-9312-5948e0de68cd` (`2026-12-27`).
- **Pre-migration backup & rollback procedure (free tier, no Docker `db dump`):**
  - Logical JSON snapshot saved to ignored `.local/preview-backup-2026-12-28.json` (`19,423 bytes`), capturing pre-migration rows and `pg_get_functiondef(...)` for every replaced RPC.
  - Restorative rollback SQL generated at ignored `.local/preview-rollback-2026-12-28.sql` (`13,301 bytes`; restores previous RPC definitions and `profiles_update_self` policy without deleting user data).
  - Worker rollback command: `npx.cmd wrangler rollback --name kinspace-preview` (rolls back Worker + static assets; DB rollbacks use the saved SQL script if ever required).
- **Isolated Preview DB (`uverrrpbkxytibhkyusl`, `eu-west-1`):** Applied `20261228000000_privacy_and_account_lifecycle.sql` and `20261228010000_audit_hardening.sql` (`migrations_count = 11`).
  - **All existing data preserved verbatim:** `profiles = 4`, `workspaces = 1`, `members = 2`, `expenses = 0`, `settlements = 0`, `ious = 0`, `messages = 1`.
  - `total_tables = 34`, `rls_enabled = 34`, `anon_readable = 0`.
  - `realtime.messages` policies active: `ws_realtime_insert`, `ws_realtime_select`.
  - `profiles_update_self` enforces `(uid = id) AND (deleted_at IS NULL)` in both `USING` and `WITH CHECK`.
  - Grants verified: `private.assert_active_account` (`anon=false`, `authenticated=false`), `delete_my_account` / `get_account_deletion_check` / `respond_iou_repayment` (`anon=false`, `authenticated=true`).
  - Auth settings confirmed: `google=True, email=False, phone=False, anonymous=False, disable_signup=False`.
- **Previous `exit code 1` investigation:** Confirmed PowerShell 5.1 wrapped Supabase CLI stderr status banners as `NativeCommandError`; actual `LASTEXITCODE` was `0`.
- **Bundle isolation:** `worker_name=kinspace-preview`, `workers_dev=True`, `has_preview_ref=True`, `has_dev_ref=False`, `has_preview_origin=True`.
- **Live HTTPS, API & PWA checks:**
  - `/`, `/sign-in`, `/privacy`, `/terms`, `/foundation/status` → `200` (`nosniff`, `DENY`, `no-referrer`).
  - `/auth/callback` → `200` (`Cache-Control: no-store`).
  - `/manifest.webmanifest` → `200` (`application/manifest+json`, `Cache-Control: no-cache`).
  - `/sw.js` → `200` (`text/javascript`, `Cache-Control: no-cache`).
  - `/api/health` → `200` JSON `no-store`; `/api/unknown` → `404`; `/api/me`, `/api/me/export`, `/api/me/deletion-check`, `/api/dashboard`, `/api/workspaces`, `/api/ious` → all `401` `no-store`.
  - Anonymous Supabase REST on `profiles`, `workspaces`, `expenses`, `ious`, `personal_trip_expenses`, `workspace_messages` → all HTTP `401`.
  - Live Playwright desktop (`1440×900`): `overflowHome=false`, `overflowSignIn=false`, `hasManifestLink=true`, `swActive=true`, `privacyOk=true`, `termsOk=true`, `googleEnabled=true`, `darkScheme=dark`, `consoleErrors=0`.
  - Live Playwright mobile (`390×844`): `overflowHome=false`, `overflowSignIn=false`, `hasManifestLink=true`, `swActive=true`, `privacyOk=true`, `termsOk=true`, `googleEnabled=true`, **`apiOfflineFailed=true`** (confirms active SW does **not** intercept/cache `/api/health` offline). Mobile `/sign-in` theme buttons (`Light theme`, `Dark theme`) confirmed visible.
- **Not yet marked production-ready:** Live multi-account Google OAuth flows (workspace roles, financial approvals/settlements, guest claiming, personal expense & IOU privacy, Realtime chat & removal rotation, account reauth/deletion) and physical Android/iOS home-screen PWA install & offline itinerary tests remain pending owner verification.

