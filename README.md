<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/kinspace-logo-dark.svg">
  <img alt="Kinspace" src="frontend/public/kinspace-logo.svg" width="240">
</picture>

# Life, better together.

**Shared homes. Better trips. Fairer expenses.**

One space for roommates and friend groups to manage money, share everyday responsibilities, and plan trips together.

[**Explore Kinspace**](https://kinspace.vamshireddy.tech) · [Try the interactive demo](https://kinspace.vamshireddy.tech/#preview) · [Developer guide](others/docs/CODEBASE_GUIDE.md)

[![Build and tests](https://github.com/vamshireddy-15/kinspace/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vamshireddy-15/kinspace/actions/workflows/ci.yml)

**React · TypeScript · Hono · Supabase · Cloudflare Workers**

<a href="https://kinspace.vamshireddy.tech">
  <img src="others/docs/screenshots/landing-desktop.jpg" alt="Kinspace homepage" width="100%">
</a>

</div>

> **Early access.** Explore the public walkthrough without signing in. The latest source includes the dashboard shown below; the deployed version may lag behind. Real multi-account and physical-device PWA acceptance tests are still pending.

## Why Kinspace?

Bills in spreadsheets, chores in group chats, trip plans in notes, and repayments in your head. Kinspace brings them together without mixing private financial records with shared group activity.

## A look inside

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="others/docs/screenshots/dashboard-desktop-dark.jpg">
  <img src="others/docs/screenshots/dashboard-desktop-light.jpg" alt="Kinspace dashboard with pending actions, workspace balances, bill progress and trip plans" width="100%">
</picture>

_Dashboard from the built application, using synthetic workspace and account data._

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="others/docs/screenshots/interactive-preview.jpg" alt="Shared living interactive demo" width="100%">
      <h3>Shared living</h3>
      Track bills by month, rotate chores, share grocery lists and record repair costs.
    </td>
    <td width="50%" valign="top">
      <img src="others/docs/screenshots/travel-preview.jpg" alt="Group travel interactive demo" width="100%">
      <h3>Group travel</h3>
      Vote on destinations, plan itineraries, pack together and track budgets.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="others/docs/screenshots/iou-preview.jpg" alt="Private IOU interactive demo" width="100%">
      <h3>Private IOUs</h3>
      Manage one-to-one obligations and repayments that are hidden from workspace administrators.
    </td>
    <td valign="top" align="center">
      <img src="others/docs/screenshots/dashboard-mobile-dark.jpg" alt="Kinspace mobile dashboard in dark mode" width="180">
      <h3>Made for mobile</h3>
      Responsive layouts, light and dark modes, and installable PWA support.
    </td>
  </tr>
</table>

_The public walkthroughs also use illustrative sample data. [More screenshots](others/docs/screenshots/)._

## Features

| Area          | What you can do                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Workspaces    | Invite friends by link or code, manage roles, add guests without requiring an account and claim guest records securely.            |
| Shared money  | Split equally, exactly, by percentage or weighted shares; manage due dates, revisions, disputes, approvals and settlements.        |
| Household     | Track recurring bills and partial payments by billing month, chores, groceries and maintenance costs.                              |
| Travel        | Plan places and itineraries, run destination votes, manage checklists and keep personal expenses separate from shared budgets.     |
| Communication | Use private workspace chat, announcements, polls, activity and user-initiated reminders.                                           |
| Account       | Sign in with Google or verified email/password where configured, manage account preferences, export data and request deactivation. |

Kinspace records external payments such as UPI, cash or bank transfers. It does not process or hold money.

## Engineering highlights

- **Exact money arithmetic:** Integer paise and deterministic remainder allocation avoid floating-point rounding errors. Financial revisions preserve history, and registered-member settlements require recipient confirmation.
- **Privacy boundaries:** PostgreSQL row-level security keeps unrelated workspaces, two-person IOUs and personal travel spending separate.
- **Consistent writes:** Database transactions, constraints and idempotency keys protect against duplicate financial operations.
- **Private Realtime:** Versioned channels broadcast invalidation signals rather than message text or financial data.
- **Accessible PWA:** Responsive layouts, keyboard controls, reduced motion and opt-in read-only offline itineraries. Private financial data and authenticated API responses are not cached.

## Architecture

```mermaid
flowchart TD
    UI["React PWA"]
    API["Cloudflare Worker · Hono"]
    Auth["Supabase Auth"]
    DB["PostgreSQL · RLS and RPCs"]
    UI -->|Same-origin API| API
    UI <-->|Google PKCE / email| Auth
    API -->|Verify identity| Auth
    API -->|User-scoped access| DB
```

| Layer           | Technologies                                   |
| --------------- | ---------------------------------------------- |
| Frontend        | React, TypeScript, Vite, React Router          |
| UI              | Tailwind CSS, Radix UI, Motion, Lucide         |
| Backend         | Hono, Cloudflare Workers                       |
| Data & identity | Supabase PostgreSQL, Auth, private Realtime    |
| Quality         | Zod, Vitest, Playwright, pgTAP, GitHub Actions |

[Architecture](others/docs/ARCHITECTURE.md) · [API contracts](others/docs/API.md) · [Database](others/docs/DATABASE.md) · [Security design](others/docs/SECURITY.md)

## Where to find things

```text
kinspace/
├── frontend/      React components, features, styles, public assets
├── backend/       Hono API routes, authentication, Worker utilities
├── others/
│   ├── config/    Testing, formatting and environment templates
│   ├── shared/    Validation schemas and financial calculations
│   ├── tests/     Unit, integration and browser tests
│   ├── docs/      Developer guides and product documentation
│   └── design-system/
├── supabase/      SQL migrations, RLS policies and database tests
└── .github/       CI workflows and contribution guidance
```

| Start here                                      | Purpose                                             |
| ----------------------------------------------- | --------------------------------------------------- |
| [Frontend](frontend/README.md)                  | UI and feature modules                              |
| [Backend](backend/README.md)                    | API entry points and route handlers                 |
| [Supabase](supabase/README.md)                  | Database migrations and security policies           |
| [Codebase guide](others/docs/CODEBASE_GUIDE.md) | Trace an electricity bill from the UI to PostgreSQL |
| [Documentation index](others/docs/README.md)    | Architecture, setup, decisions and project history  |

Only core npm, Git and project guidance files remain at the repository root. [Configuration index](others/README.md#required-root-files).

## Getting started

**Requirements:** Node.js 24.24.0 (24.x) and npm 11. Repository access is required.

```bash
git clone https://github.com/vamshireddy-15/kinspace.git
cd kinspace
npm ci --ignore-scripts
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Public screens and the product walkthrough work without credentials. For authenticated features, configure an isolated development Supabase project and the ignored environment files described in the [local setup guide](others/docs/LOCAL_SETUP.md). Never use production credentials or real user data in development.

## Tests and CI

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
npx --no-install playwright install chromium
npm run test:e2e
```

GitHub Actions runs these checks and replays database migrations against a disposable PostgreSQL instance with pgTAP. See the [latest CI results](https://github.com/vamshireddy-15/kinspace/actions) and [testing guide](others/tests/README.md).

For Windows, use `npm.cmd` if PowerShell blocks npm scripts. Run the dev server and `npm.cmd run test:e2e:local` in separate terminals if Worker teardown causes problems.

## Deployment and project status

- Live early-access app: [kinspace.vamshireddy.tech](https://kinspace.vamshireddy.tech).
- Development and public-preview databases are isolated. Deployment and migration changes require owner approval.
- Real multi-account flows, confirmation/recovery email delivery and physical Android/iOS PWA checks are still pending verification.
- Account deactivation preserves shared ledger history. Erasure of the underlying Auth login row currently requires owner-side administration.
- Live maps, receipt uploads and automatic reminders are outside the current release.

[Deployment and rollback](others/docs/DEPLOYMENT.md) · [Roadmap and verification record](others/docs/TASKS.md) · [Contributing](.github/CONTRIBUTING.md) · [Reporting security issues](.github/SECURITY.md)

---

<div align="center">

**Built by [Vamshi Reddy](https://github.com/vamshireddy-15)** · CSE student and full-stack developer

[Visit Kinspace](https://kinspace.vamshireddy.tech) · [LinkedIn](https://www.linkedin.com/in/vamshi15/) · [Documentation](others/docs/README.md)

</div>
