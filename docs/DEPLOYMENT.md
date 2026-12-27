# Kinspace Early-Access Preview Deployment Guide

This guide documents how to deploy the **current verified** Kinspace application as a public HTTPS early-access preview on **Cloudflare Workers Static Assets + Hono** (free tier), while keeping development (`kinspace-dev`) strictly isolated from the preview database (`kinspace-preview`).

> **Important rule:** Never push unverified or uncommitted migrations (for example, in-progress Phase 2.3 workspace drafts) to `kinspace-preview`. Only deploy commits whose GitHub Actions `verify` and `database` jobs are green.

---

## 1. Environment Separation (Free Tier)

| Layer | Local Development | Public Early-Access Preview |
| --- | --- | --- |
| **Worker name** | `kinspace` (`workers_dev: false`) | `kinspace-preview` (`workers_dev: true`) |
| **Worker config** | `wrangler.jsonc` top-level | `wrangler.jsonc` → `env.preview` (`CLOUDFLARE_ENV=preview`) |
| **URL** | `http://127.0.0.1:5173` | `https://kinspace-preview.<your-subdomain>.workers.dev` |
| **Supabase project** | `kinspace-dev` | `kinspace-preview` (separate free project, Mumbai `ap-south-1` if available) |
| **Browser env file** | `.env.local` (ignored by Git) | `.env.preview.local` (ignored by Git; loaded by `vite build --mode preview`) |
| **Worker runtime secrets** | `.dev.vars` (ignored by Git) | Cloudflare Worker secrets (`wrangler secret put ... --env preview`) |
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
   > Why `VITE_APP_ORIGIN`? `src/features/auth/client.ts` refuses to enable Google sign-in unless `window.location.origin` exactly matches the configured HTTPS preview origin, preventing spoofed-origin redirects.

2. Upload the Worker's runtime bindings as encrypted secrets on the `kinspace-preview` Worker (do **not** paste secrets into `wrangler.jsonc` or chat):
   ```powershell
   npx.cmd wrangler secret put SUPABASE_URL --env preview
   npx.cmd wrangler secret put SUPABASE_PUBLISHABLE_KEY --env preview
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
   npx.cmd vite build --mode preview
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

> **Note:** `vite build --mode preview` copies any `.dev.vars` present in the project root into `dist/kinspace/.dev.vars` for local preview convenience, **but `wrangler deploy` never uploads `.dev.vars`**. Production runtime values always come from `wrangler secret put --env preview`.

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

- **View live logs:** `npx.cmd wrangler tail --env preview` (Ctrl+C to stop). Query strings are redacted automatically.
- **Rollback Worker code:** `npx.cmd wrangler rollback --env preview` (rolls back Worker code and static assets; database migrations are **not** rolled back automatically).
- **Secrets check:** `npx.cmd wrangler secret list --env preview` lists secret **names** only (never values).

---

## 6. Known Preview Scope & Free-Tier Caveats

- Supabase Free projects may pause after 7 days of inactivity — wake `kinspace-preview` from the dashboard before demos if paused.
- Only **identity** (`public.profiles`), Google OAuth, `/api/health`, `/api/me`, onboarding, account, UI kit, and the interactive marketing landing page are live. Shared living, group travel, expenses, and private IOUs are **illustrative demonstrations** only.

---

## 7. Live Early-Access Preview Record (27 December 2026)

- **Public URL:** `https://kinspace-preview.vamshireddy1512.workers.dev`
- **Cloudflare Worker:** `kinspace-preview` (Version ID: `54fedeec-0b3c-42f1-bc38-a08680a9a716`)
- **Isolated Preview DB:** `kinspace-preview` (`uverrrpbkxytibhkyusl`, `eu-west-1`, Postgres 17.12, `20261226000000` applied, `20261226010000` unapplied, `0` rows). `kinspace-dev` (`shrmhiyvmlifzfldlbnv`) untouched.
- **Worker Secrets (names only):** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (uploaded via UTF-8 no-BOM JSON `wrangler secret bulk` to avoid PowerShell CRLF issues).
- **Verified checks:**
  - `.env.preview.local` ignored by Git, points exclusively to `uverrrpbkxytibhkyusl` and `https://kinspace-preview.vamshireddy1512.workers.dev`, no secret/service-role keys.
  - Built bundle isolation check: `has_preview_ref=True`, `has_dev_ref=False`, `has_preview_origin=True`.
  - Anonymous REST `GET`/`POST`/`PATCH`/`DELETE /rest/v1/profiles`: all HTTP `401`.
  - Live HTTPS routes: `/`, `/sign-in`, `/foundation/status` → `200` (`Content-Security-Policy` with `font-src 'self' data:` and `script-src 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy`); `/auth/callback` → `200` with `Cache-Control: no-store`.
  - Live Worker API: `/api/health` → `200` JSON `{"status":"ok","service":"kinspace-api"}`; `/api/me` (missing token) → `401`; `/api/me` (invalid synthetic JWT) → `401` (`no-store`, `no-referrer`, `nosniff`); `/api/unknown` → `404` JSON.
  - Live Playwright (`1440x900` desktop & `390x844` mobile, light & dark): `0` browser console errors, `Inter Variable` + `Plus Jakarta Sans Variable` loaded, zero hero image failures, zero horizontal overflow, dark-mode logo swap clean.
- **Pending manual step before live Google sign-in enables:** Disable **Email** provider in `kinspace-preview` → Authentication → Providers (`google=True, email=True` detected in live `/auth/v1/settings`, so the app intentionally fails closed and shows `Google sign-in unavailable` until Google is the sole enabled provider), then complete the real Google login smoke check.
- **Harmless CSP note:** `zod` v4 runs a `try { new Function() } catch {}` feature-detection probe that emits a single `securitypolicyviolation` event (`script-src -> eval`) without throwing a console error or requiring `'unsafe-eval'`. Do **not** add `'unsafe-eval'`.

