# Kinspace

**Life, better together.** Kinspace is a full-stack web application and installable PWA that helps roommates run a shared flat, friends plan group trips, and two people track a private one-to-one IOU — without spreadsheets, awkward group texts, or mixed balances.

**Live early-access preview:** [https://kinspace-preview.vamshireddy1512.workers.dev](https://kinspace-preview.vamshireddy1512.workers.dev)

> **Status:** Early-access preview (Phases 1–7 + pre-release security hardening deployed, 11/11 Supabase migrations, 34/34 RLS-enabled tables, 178 pgTAP assertions passing in CI). Not yet marked production-ready pending manual multi-account Google OAuth and physical-device PWA checks.

---

## Major Features

- **Google OAuth PKCE & account privacy:** No stored passwords, provider tokens stripped from local storage, JSON/CSV self-service data export (formula-safe CSV), obligation-checked account deactivation/anonymization, `/privacy` and `/terms`.
- **Unified Hub & Activity center:** Active/archived workspaces with instant search, upcoming bills, chores, trips, pending approvals/settlements, unread chats, and user-initiated Copy/WhatsApp reminders.
- **Shared Expenses & Settlements:** Exact integer-paise (`bigint`) arithmetic, equal/exact/percentage/weighted splits, multiple payers, immutable revision approvals, disputes, guest participants, consent-based guest claiming, and bilateral settlement confirmation.
- **Shared Living (`household` spaces):** Recurring bills with per-month paid/outstanding tracking, chore rotations, collaborative grocery lists, and atomic conversions into split expenses.
- **Group Travel (`trip` spaces):** Multi-city trip details, destination voting board, day-by-day reorderable itinerary, group vs. personal checklists, budget vs. actual spending, owner-only personal travel expenses, and **opt-in read-only offline itineraries**.
- **Workspace Communication:** Private versioned Realtime group chat (`workspace:<id>:v<ver>`), replies, unread counts, admin-only announcements, and interactive polls with closing decisions.
- **Private 1-to-1 IOUs:** Standalone module strictly restricted to two authenticated participants by PostgreSQL RLS — never visible to workspace owners or admins.
- **Installable PWA:** Web manifest, `no-cache` hardened static-shell service worker (never caches `/api/*`, Supabase, auth callbacks, tokens, chat, IOUs, or personal expenses), and live offline/reconnect banner.

---

## Tech Stack (and why)

| Layer | Technology | Why it is used |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript (strict), Vite 8, React Router 7 | Fast SPA bundling, strict type safety, lazy-loaded route chunks |
| **UI & Motion** | Tailwind CSS 4, Radix UI, Lucide icons, Motion 15 (`LazyMotion`) | Accessible primitives, light/dark semantic tokens, reduced-motion-safe animations |
| **Backend API** | Hono on Cloudflare Workers Static Assets | Same-origin edge API (`/api/*`) + SPA static hosting on the free tier |
| **Database & Auth** | Supabase PostgreSQL 17, Auth (Google PKCE), Private Realtime | Row-Level Security (RLS), transactional RPCs, private invalidation-only channels |
| **Shared Logic** | TypeScript + Zod 4 | Runtime-neutral validation schemas and exact `bigint` paise math shared by client & server |
| **Testing** | Vitest, pgTAP (Supabase CLI), Playwright (Desktop + Pixel 7) | Unit, Worker integration, PostgreSQL RLS, and real browser end-to-end checks |

No Redis, microservices, paid messaging APIs, payment gateways, or `service_role` keys in browser/Worker code.

---

## Where to find things

Open the repository in Antigravity or VS Code. The Explorer intentionally shows three main folders and this README, so you can start with the code instead of build settings.

| Folder | What is inside |
| --- | --- |
| [frontend/](frontend/README.md) | Pages, components, UI styles, browser logic, and [website assets](frontend/public/README.md). |
| [backend/](backend/README.md) | API routes, authentication, validation, and links to the database. |
| [others/](others/README.md) | Shared logic, tests, design files, documentation, agent guides, and a map of configuration files. |

**New to the project?** Start with the [codebase guide](others/docs/CODEBASE_GUIDE.md). It walks through a real electricity bill from the screen to the API and database.

Required root files (npm, Vite, GitHub Actions, Supabase CLI, environment files, and editor settings) remain in their standard locations and are hidden only in the IDE Explorer. GitHub and the terminal still show them; use the [configuration and database index](others/README.md#required-root-files) to find them.

---

## Local Setup

Install Node.js **24.24.0** and npm 11. From a terminal opened at the repository root, run:

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

On macOS or Linux, use `npm` instead of `npm.cmd`. On Vamshi's Windows machine, the existing portable Node runtime can be added to PATH using the [local setup notes](others/docs/LOCAL_SETUP.md).

Open `http://127.0.0.1:5173`. Both the React frontend and Hono Worker API (`/api/health`) run on the same origin. Local Supabase environment variables live in ignored `.env.local` and `.dev.vars` (see `.env.example` for names only).

---

## Testing & Verification

```powershell
npm.cmd run format:check
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test          # Vitest unit + Worker integration tests (17 files, 76 tests)
npm.cmd run build         # Typecheck + production Worker & client bundles
```

**Playwright E2E (Windows-reliable two-terminal setup):**
- Terminal A: `npm.cmd run dev`
- Terminal B:
  ```powershell
  $env:PLAYWRIGHT_BROWSERS_PATH = '0'
  npm.cmd run test:e2e:local   # 40 desktop + mobile tests
  ```

*(Why two terminals on Windows? Playwright's `webServer` teardown can hang waiting on Vite's `@cloudflare/vite-plugin` `workerd` child process on Windows. Linux CI runs `npm run test:e2e` directly.)*

**Database tests (pgTAP):** Run automatically on a disposable PostgreSQL container in GitHub Actions (`supabase test db supabase/tests/database`, 178 assertions).

---

## Deployment

See [`others/docs/DEPLOYMENT.md`](others/docs/DEPLOYMENT.md) for full environment separation (`kinspace-dev` vs. `kinspace-preview`), preview backup/rollback steps, and Cloudflare Worker deployment commands. **Always unset `CLOUDFLARE_ENV` before running `wrangler deploy --config dist/kinspace/wrangler.json`.**

---

## Current Limitations

- Kinspace **records** real external payments (UPI/cash/bank) — it does **not** move or hold money.
- Live multi-account Google OAuth acceptance checks and physical Android/iOS PWA install tests remain open before declaring full public production readiness.
- Erasing an underlying `auth.users` row after account deactivation requires owner-side Supabase Admin cleanup (because no `service_role` key is exposed to the app or Worker).
- Deferred outside V1: live interactive maps (Geoapify/MapLibre), receipt/booking file uploads, push/email notifications, typing/presence indicators, and multi-currency.
