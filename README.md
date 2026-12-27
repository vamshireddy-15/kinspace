# Kinspace
**Current status:** Phase 1–2.2 accepted. Phases 2.3 (`52061657398`), 3 (`52066765731`), 3.5 (`52069462272`), 4 (`52071110107`, `52073710550`), and 5 (`52079177695`, 128 pgTAP) passed CI & live `kinspace-dev` RLS checks. Phase 3.6 + 6/7 integration (unified dashboard pulse, Activity & reminders center, workspace `?tab=` deep links, secure guest account claiming, Account page polish & partial DB indexes) is implemented locally and pending CI + `kinspace-dev` verification. Manual multi-user browser testing remains pending. `kinspace-preview` stays isolated on Phase 2.2 only; see `docs/DEPLOYMENT.md` and `docs/TASKS.md`.

Kinspace is Vamshi's full-stack portfolio project: a collaborative web/PWA for Shared Living, Group Travel and private peer-to-peer IOUs. The repository includes the initial React/Hono scaffold and approved planning documents. The scaffold runs locally; product features and deployment are not yet implemented.

## How to use the repository
1. Read `docs/DECISIONS.md` and `docs/PRD.md`. The original consolidated specification and approved planning decisions are reconciled here.
2. Read architecture, database, API, design and security requirements. The schema and endpoints are conceptual; implementation must validate them before creating migrations.
3. Use `AGENTS.md` and `.github/copilot-instructions.md` as shared agent guidance. These files are already present; do not overwrite them from the original planning archive.
4. Follow `docs/TASKS.md` in dependency order. Report evidence for every acceptance gate; do not advance automatically.
5. Install project-scoped skills only after reviewing trusted upstream sources and obtaining the developer's approval. See `docs/AI_WORKFLOW.md`.

## Document ownership
- PRD: product scope and screen inventory.
- DECISIONS: approved decisions and open assumptions.
- ARCHITECTURE / DATABASE / API: engineering design and contracts.
- SECURITY: privacy, authorization, threat model and tests.
- DESIGN_SYSTEM: approved visual requirements; reference for the UI/UX Pro Max master.
- TASKS: actual progress, phase gates and verification.
- AI_WORKFLOW: skill verification, assistant roles, prompts and review.
- AGENTS: standing repository rules for every coding session.

The planning conversation is for decisions/prompts; the separate development conversation and local IDE are for implementation. The current repository documents are the authoritative source of truth for development progress. No claims in these files imply deployed functionality, installed skills or passing tests.

## Local development scaffold (Phase 1.1)

The app has passed installation, static checks, build and local development E2E tests on the developer's Windows PowerShell. Use the existing portable Node.js v24.24.0 and npm 11.21.3; the global Node 26 installation is unchanged. The portable runtime remains at its original location after the repository was moved to Desktop. Run the following in ordinary Windows PowerShell (the agent terminal cannot resolve the npm registry):

```powershell
Set-Location 'C:\Users\shriy\Desktop\kinspace'
$runtime = 'C:\Users\shriy\Documents\Codex\2026-12-25\new-chat-3\work\runtime\node-v24.24.0-win-x64'
if (-not (Test-Path (Join-Path $runtime 'node.exe'))) { throw 'Portable Node runtime not found' }
$env:Path = "$runtime;$env:Path"
node --version
npm.cmd --version
npm.cmd ping
npm.cmd ci --ignore-scripts --prefer-offline --fetch-retries=5 --fetch-timeout=300000
npm.cmd run format
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build
$env:PLAYWRIGHT_BROWSERS_PATH = '0'
npx.cmd --no-install playwright install chromium
npm.cmd run test:e2e
```

Stop on any failure and inspect the error before running the next command. The browser path setting keeps Chromium project-local and must also be set when running E2E in a new PowerShell session. Once dependency resolution is verified, keep `package-lock.json` in Git; subsequent reproducible installation is `npm ci`. Don't commit `node_modules`, local secrets, reports, or build artifacts. No cloud login is needed.

Run `npm run dev` for the same-origin local frontend and Worker at `http://127.0.0.1:5173`. `/` is the public landing experience; `/foundation` and `/foundation/status` preserve engineering diagnostics; `/foundation/ui` provides the responsive component reference; `/api/health` is the Worker health endpoint. `/sign-in` is explicitly unavailable pending real authentication. Production deployment has not occurred.

`APP_ENV` is a non-secret Worker binding defined in `wrangler.jsonc`. Supabase development URL and publishable key are configured locally; Google provider setup and live verification are pending. Phase 1.2 introduces Tailwind 4, a customized shadcn-style/Radix Slot button, Lucide, Motion and self-hosted approved variable fonts with licenses. Theme preference stores only light/dark UI preference locally, with system default. No account or workspace data is stored locally.

### Git remote

The initial foundation commit `e6458ba` is pushed to `origin/main`; the developer configured the approved `origin`. For reference, on a fresh local repository, configure the remote from ordinary PowerShell (no push or network access required):

```powershell
git remote -v
git remote add origin https://github.com/vamshireddy-15/kinspace.git
git remote -v
```

Run the add command only if `origin` does not already exist. The agent workspace grants read-only access to `.git`; no remote was written by the agent.

### Reproducible Windows E2E (separate server terminal)

If the Playwright-owned Vite/Worker process hangs during teardown on Windows, use two ordinary PowerShell terminals in this repository with the portable Node PATH above in **both**. Stop any previous dev server occupying port 5173 first (do not stop unrelated services).

Terminal A: `npm.cmd run dev` (keep it running). Confirm `http://127.0.0.1:5173/api/health` returns Kinspace JSON.

Terminal B:

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = '0'
npm.cmd run test:e2e:local
```

This runs exactly the same 16 cases and two browser projects as `npm run test:e2e`, but uses the separately running real dev/Worker server and does not own its lifecycle. Stop Terminal A with Ctrl+C only after tests complete. CI retains the normal automatic server command on Linux. See `docs/TASKS.md` for actual evidence. No cloud service is needed for foundation tests.

Approved visual baseline: `design-system/kinspace/MASTER.md`. Phase 2.1 setup and authentication design: `docs/AUTH_PREPARATION.md`. Public early-access preview deployment runbook: `docs/DEPLOYMENT.md`.
