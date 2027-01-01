# Kinspace Codebase Guide

A plain-English walkthrough of how Kinspace actually works — written so you can open any folder, trace any feature, and explain the architecture confidently in an interview.

---

## 1. Where the application starts

1. **`frontend/index.html`** — The single HTML shell served by Vite / Cloudflare Static Assets. It mounts `<div id="root">`, renders a zero-JS animated K-mark boot splash, links `manifest.webmanifest`, and loads `/main.tsx`.
2. **`frontend/main.tsx`** — Initializes global PWA listeners (`initPwaInstallListener()`, `registerServiceWorker()`), loads fonts and CSS (`tokens.css` → `global.css` → `landing.css` → `ui-kit.css`), wraps the app in `LazyMotion` (`strict` mode so motion features load asynchronously), `MotionConfig` (`reducedMotion="user"`), `ThemeProvider` (Light default / Dark toggle), `ToastProvider`, and `RouterProvider`.
3. **`frontend/app/router.tsx`** — Defines every route using `createBrowserRouter`. Almost every page is `lazy`-loaded so visitors only download the code they actually open.

---

## 2. How frontend routing & layouts work

Routes are grouped under three shells:

- **Public pages** (`/` landing, `/privacy`, `/terms`, `/foundation/*`): No auth required.
- **`AuthLayout`** ([`frontend/features/auth/AuthPages.tsx`](../../frontend/features/auth/AuthPages.tsx)): Wraps `/sign-in`, `/auth/callback`, `/join/:token`, `/ious/invite/:token`, `/claim-guest/:token`, and `/onboarding`.
- **`WorkspaceAuthLayout` + `Protected`**: Wraps `/hub`, `/activity`, `/workspaces/:id`, `/ious`, and `/account`. If there is no session, `Protected` redirects to `/sign-in`. If `profile.deleted_at` is set, it shows a deactivated-account screen with only **Sign out**.
- **`AppShell`** ([`frontend/components/layout/AppShell.tsx`](../../frontend/components/layout/AppShell.tsx)): Provides the desktop sidebar, mobile bottom nav, top-right Light/Dark theme switch, optional workspace switcher, and [`NetworkStatusBanner.tsx`](../../frontend/components/layout/NetworkStatusBanner.tsx).

---

## 3. How frontend requests reach the backend

Both local dev (`frontend/vite.config.ts`) and production (`backend/wrangler.jsonc`) run on the **same origin** — no CORS headaches!

- **`backend/wrangler.jsonc`** configures `"run_worker_first": ["/api", "/api/*"]` and `"not_found_handling": "single-page-application"`.
- Any `/api/*` request goes straight to the Hono app in [`backend/index.ts`](../../backend/index.ts), which mounts feature routers (`/api/me`, `/api/dashboard`, `/api/workspaces`, `/api/ious`, `/api/health`) and attaches `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
- Unknown `/api/*` routes return JSON `404`, **never** HTML.

---

## 4. How the backend talks to Supabase (zero `service_role`)

Look at [`backend/middleware/auth.ts`](../../backend/middleware/auth.ts):

1. Extracts `Authorization: Bearer <jwt>`.
2. Builds a **request-scoped Supabase client** using only the **publishable key** (`SUPABASE_PUBLISHABLE_KEY`) plus the caller's own `Authorization` header.
3. Calls `client.auth.getUser(token)` to cryptographically verify the session, and confirms `!user.is_anonymous` and `user.app_metadata.provider === 'google'`.
4. Every subsequent database read, write, or RPC executes **as that authenticated user**, so PostgreSQL **Row-Level Security (RLS)** enforces every rule even if the Worker had a bug.

---

## 5. How Google OAuth PKCE works

1. [`frontend/features/auth/client.ts`](../../frontend/features/auth/client.ts) initializes Supabase Auth with `flowType: 'pkce'`, `detectSessionInUrl: false`, and a custom `storage` wrapper that **strips `provider_token` and `provider_refresh_token`** before writing to `localStorage` (Kinspace never calls Google APIs).
2. Clicking **Continue with Google** checks `/auth/v1/settings` to ensure Google is enabled and email/phone/anonymous are disabled, then redirects to Google with `redirectTo = <origin>/auth/callback`.
3. `AuthCallback` immediately wipes `?code=...` from the browser URL via `history.replaceState`, calls `exchangeOnce(code)` (deduplicated against React StrictMode double mounts), and navigates to `/sign-in` → `/onboarding` (if newly created) or `/hub` (or a saved pending invite link).
4. [`frontend/features/auth/AuthProvider.tsx`](../../frontend/features/auth/AuthProvider.tsx) calls `POST /api/me` (idempotent profile creation) and clears all offline cached itineraries on sign-out or account switch.

---

## 6. How expenses & settlements stay mathematically exact

All money lives as **integer paise** (`100 paise = ₹1`):

- **Database:** `bigint` columns (never `float` or `numeric` guesswork).
- **API boundary:** Serialized as decimal integer **strings** (e.g., `"125050"`) so large values never lose precision in JS `number`.
- **Shared engine:** [`others/shared/financial/money.ts`](../shared/financial/money.ts) uses `BigInt` for `parseInrToPaise`, `splitEqual`, exact/percentage/weighted splits (`distributeByWeights` assigns leftover paise deterministically by largest remainder, then `member_id`), net balances, and simplified settlement suggestions.
- **Immutability & bilateral confirmation:**
  - Editing money creates a new **expense revision** (`propose_expense_revision`); affected members must approve before the revision becomes `effective`.
  - Between two registered members, settlements start as `pending` and do **not** change balances until the **recipient** confirms (`respond_settlement`).
  - Guest repayments are explicitly labeled `recorded_manual` / `guest_manual` — never disguised as recipient-confirmed.
  - Double-pending IOU overpayments are blocked inside `respond_iou_repayment` under a `FOR UPDATE` row lock (`20261228010000_audit_hardening.sql`).

---

## 7. How workspace permissions, RLS & account deactivation work

- Every public table has **RLS enabled** and **zero `anon` privileges** (all access goes through explicit `authenticated` grants and narrow `SECURITY DEFINER` RPCs with `set search_path = ''`).
- `private` schema helpers (`is_active_member`, `is_workspace_admin`, `is_workspace_owner`, `assert_active_account`) centralize checks so they can't drift across policies.
- **Strict privacy boundaries:**
  - **Private IOUs** (`public.ious`): visible only where `auth.uid() IN (lender_id, borrower_id)`. Zero workspace IDs; admins cannot see them.
  - **Personal travel expenses** (`public.personal_trip_expenses`): visible only where `owner_user_id = auth.uid()`. Hidden from trip owners and admins.
- **Account deactivation** (`delete_my_account` in `20261228000000_privacy_and_account_lifecycle.sql` + hardening in `20261228010000_audit_hardening.sql`): requires fresh Google sign-in (`iat <= 15 min`), typed phrase `DELETE MY ACCOUNT`, and zero ownership/open-IOU/pending-settlement/pending-approval blockers; deletes personal rows, rotates Realtime versions by marking memberships `left`, anonymizes snapshots to `Former Member` / `Deleted User`, and blocks entry-point RPCs and profile updates if `deleted_at IS NOT NULL`.

---

## 8. How Realtime chat & offline itineraries work

- **Realtime chat** ([`frontend/features/communication/ChatPanel.tsx`](../../frontend/features/communication/ChatPanel.tsx), `20261227060000_workspace_communication.sql`):
  - Channels are named `workspace:<workspace_id>:v<realtime_version>`.
  - Only **invalidation pings** (`"refresh"`) travel over Broadcast — **never** message text, expenses, or IOUs. Clients refetch through normal RLS-protected APIs.
  - Whenever an active member leaves or is removed, `workspace_members_bump_rt_trg` increments `workspaces.realtime_version`, cutting off the removed socket's access to future topics immediately (`private.can_access_workspace_channel`).
- **Offline trip itineraries** ([`frontend/lib/offline-itinerary.ts`](../../frontend/lib/offline-itinerary.ts), [`frontend/public/sw.js`](../../frontend/public/sw.js)):
  - Strictly **opt-in** via **Save offline** in a trip's **Itinerary** tab.
  - Saves **only** allowlisted fields (`origin`, `destinations`, `start_date`, `end_date`, `days`, `items`) scoped by `user_id:workspace_id`. Never saves budgets, expenses, chat, personal items, IOUs, or tokens.
  - Automatically wiped on sign-out, account switch, account deletion, or a `401`/`403`/`404` server denial.
  - `frontend/public/sw.js` caches only static shell assets (network-first HTML so updates arrive immediately) and strictly refuses `/api/*`, cross-origin/Supabase requests, `/auth/callback`, non-GET, and `Authorization` headers.

---

## 9. Complete feature walkthrough: Recording & splitting an electricity bill

Follow one real user action from button click to PostgreSQL commit:

1. **User clicks "Record payment"** on the *Electricity* bill inside [`frontend/features/living/LivingPanel.tsx`](../../frontend/features/living/LivingPanel.tsx).
   - Selects billing month (e.g. `2026-12`), enters `₹1,500`, picks payer, selects participants + split mode (`equal` / `exact` / `percentage` / `shares`).
   - Browser generates a fresh UUID **idempotency key** (`payIdem`) so double-tapping **Save** cannot record the bill twice.
2. **Frontend converts INR → exact integer paise** using `parseInrToPaise("1500")` → `150000n` (`"150000"`) via [`others/shared/financial/money.ts`](../shared/financial/money.ts) and calls `recordBillPayment(...)` in [`frontend/features/living/api.ts`](../../frontend/features/living/api.ts).
3. **Request reaches the Worker** at `POST /api/workspaces/:id/living/bills/:billId/pay` in [`backend/routes/living.ts`](../../backend/routes/living.ts).
   - `requireGoogleUser(c)` verifies the JWT and creates a user-scoped Supabase client.
   - `recordBillPaymentSchema.safeParse(...)` ([`others/shared/schemas/living.ts`](../shared/schemas/living.ts)) validates shape and types.
   - `buildValidatedSplits(...)` recomputes exact paise splits server-side (never trusting client-calculated shares!).
4. **Database RPC executes atomically** via `public.record_bill_payment(...)` in [`supabase/migrations/20261227030000_living_custom_splits.sql`](../../supabase/migrations/20261227030000_living_custom_splits.sql):
   - Verifies caller is an active member of an active `household` workspace.
   - Checks `idempotency_key` so retries return the existing payment cleanly.
   - Inserts the `expenses` row, `expense_revisions` row, `expense_payers`, `expense_splits` (asserting `sum(owed) == sum(paid) == total`), and `bill_payments` row linking `linked_expense_id` — all in **one transaction**.
5. **UI updates honestly:** Only after HTTP `200/201` returns does `LivingPanel.tsx` close the modal, show a toast, and refetch `GET /api/workspaces/:id/living` so the billing-period badge switches from **Unpaid** / **Partial** to **Paid** and the linked expense immediately appears under **Expenses** and **Balances**.

---

## 10. Why Windows Playwright uses `test:e2e:local`

On Windows 11, Vite runs the Cloudflare Worker runtime (`workerd`) as a nested child process via `@cloudflare/vite-plugin`. When Playwright runs `webServer: { command: 'npm run dev' }` and finishes all tests, Playwright kills the parent `npm` process, which can leave `workerd` holding stdout/stderr handles open so the test runner hangs at teardown.

- **Windows workaround:** [`playwright.local.config.ts`](../config/playwright.local.config.ts) sets `webServer: []`, letting you run `npm.cmd run dev` in Terminal A and `npm.cmd run test:e2e:local` in Terminal B (same test suite, desktop + mobile projects).
- **Linux CI:** [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) runs `npm run test:e2e` cleanly with automatic server lifecycle.
