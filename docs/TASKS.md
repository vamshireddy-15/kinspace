# Roadmap & acceptance gates
Status: planning phases 0.1-0.8 approved; Phase 1.1 scaffold installs and passes development E2E tests. Final acceptance review remains open. No deadline. Progress is evidence-based, not a percentage of generated code.

| Phase | Lead | Scope | Gate (all relevant checks pass) |
| --- | --- | --- | --- |
| 0.7 | Planning chat | Master docs, skills, agent rules, updated IOU scope | User approval and consistent docs |
| 0.8 | Planning chat | Development chat kickoff prompt, repo/location and install permissions | User approves exact initial task; no deployed or external actions |
| 1 Foundation | Codex + Antigravity review | Check installed tools, initialize repository React/Hono Cloudflare, lockfile, env validation, lint/typecheck/test/CI, /api/health, SPA fallback, approved design tokens/UI kit and basic landing shell | Clean build/typecheck/lint/tests; local health JSON; nested SPA route; mobile UI smoke; no credentials |
| 2 Auth and workspaces | Codex | Supabase local migrations/tests, Google PKCE, session/profiles, hub/shell, workspace create/join/link+code, ownership/roles/archive, RLS/security, invite notifications | Local migration reset + pgTAP; two accounts join both modes; cross-tenant denied; keyboard/mobile |
| 3 Money + private IOUs | Codex | Expense split types/multiple payers, immutable revisions/approvals/disputes, balances/suggestions, receipt/settlements; private IOU request/accept/repayment/confirmation/rejection/history, privacy and shared math | Exact sum/rounding; simultaneous retries idempotent; only recipient confirm; corrections audited; third-party IOU forbidden incl workspace admin; no data leakage |
| 4 Shared Living | Codex + Antigravity | Recurring bills/chores, rotation, grocery purchase and maintenance source conversion, rules and living dashboard | End-to-end household scenario; partial provider payments exact; no duplicate job/expense; synchronized changes |
| 5 Group Travel | Codex + Antigravity | Places/discover/votes/date availability, itinerary and reorder, verified Geoapify+MapLibre POC/manual fallback, budgets/private expenses, bookings/checklists/tasks/summary | Group can plan multi-city trip and settle; authorized decisions; timezone conflicts; provider attribution/quota safe; private expenses inaccessible to admin |
| 6 Collaboration | Codex | Chat/replies, announcements/polls, in-app notices, private realtime revisions/invalidation, audit, reconnect | Two independent devices sync; retries/reconnect safe; removed members receive no future sensitive data; IOU notifications private |
| 7 Product polish | Antigravity + Codex | Analytics/export, UI polish/light-dark, WCAG and keyboard, PWA/install/offline read-only itinerary/clean cache | Representative viewport checks, no inaccessible interactions, export scoped and correct, no sensitive offline data |
| 8 Production | Codex + Vamshi | Review security, backup and restore, quota/cost checks, E2E, CI/CD, production Google config, deploy only explicitly approved, portfolio README/demo | Two real accounts tested (no credentials captured), verified production health/auth/critical flows, correct finance/IOUs, private attachments, no cross-tenant access, shareable showcase |

## Per-task checklist template
- [ ] Scope, responsible assistant, acceptance criteria and branch approved.
- [ ] Read relevant docs/skills and official current API docs.
- [ ] Identify dependencies, affected files and test scenarios.
- [ ] Implement only this task (no fabricated features).
- [ ] Run relevant build, typecheck, lint, unit/integration/RLS/E2E checks; record exact commands/results.
- [ ] Review Git diff, security, errors, responsive/accessibility and regressions.
- [ ] Explain how it works in student-friendly language; list limitations/blocked tests.
- [ ] Update decisions/docs/progress. Stop and wait for review before merge/next phase/deploy.

## Phase 1.1 — Local foundation (25 December 2026)

**Status: scaffold created; dependency installation and runtime acceptance pending.**

- Approved scope: dedicated workspace repository, Node 24 LTS, Wrangler/Vite plugin v1, project-scoped skills; no global installs or deployment.
- Planning ZIP integrity verified; all 12 documents matched the master reference. Imported original logo variants, favicon and icon. Independent Git root initialized on `main`; nothing staged or committed.
- Portable Node v24.24.0 and npm 11.21.3 ran successfully; OpenJS Foundation executable signature verified. User's regular PowerShell registry ping returned PONG; agent terminal still returns ENOTFOUND. User supplied registry versions, engines and peer dependencies confirming the selected core package versions. Full dependency resolution remains pending.
- Created foundation source, strict TS configurations, Vite/Wrangler, health and JSON errors, React Router, token CSS, Vitest and Playwright tests. No product features or integrations.
- UI/UX Pro Max 2.15.0 bundled template/assets copied to `.agents/skills/ui-ux-pro-max`; executed `collaborative lifestyle app expressive bento` design-system search and `semantic tokens accessible responsive layout` React stack search. Retained approved brand colors/fonts instead of suggested blue/orange and Outfit/Work Sans. No new master design persisted. Agent discovery and remaining skills still need verification.
- `git check-ignore --no-index` confirmed `.env`, `.env.local`, `.dev.vars`, `.dev.vars.production`, `sample.pem` and `node_modules/example` are ignored; `.env.example` and `package-lock.json` are not ignored. No real credentials created.
- Next: install project dependencies and exact React/Node type packages from ordinary PowerShell using portable Node, generate lockfile, run formatting and all acceptance tests. No test/build/lint success claimed. Phase 1.1 remains open; no next phase authorized.

## Phase 1.1 continuation audit (25 December 2026)

**Status: BLOCKED — installation failed; Phase 1.1 is not accepted.**

- Working directory confirmed `C:\Users\shriy\Desktop\kinspace`; Git `main` has no commits, all existing project files are untracked, and `git remote -v` is empty. `.git` is read-only in the agent sandbox. Configure the approved origin manually as documented in README; no push/commit/deploy performed.
- Planning ZIP integrity checked again and all 12 entries match their master reference sections. Current local README and TASKS contain progress updates and take precedence over the original planning text. All five public assets that have corresponding root originals are byte-identical (SHA-256). Preserved duplicate original logo files rather than assuming they can be removed.
- Portable Node 24.24.0, npm 11.21.3, global Node 26.7.0 (unchanged), Git 2.55.0.windows.5, Python 3.13.7 and UI/UX Pro Max CLI 2.15.0 confirmed. Docker, Wrangler and Supabase CLI were not found on PATH; local Wrangler/Playwright dependencies are declared but not installed. No `node_modules` or `package-lock.json` exists.
- `npm.cmd ping --fetch-retries=0 --fetch-timeout=10000` -> exit 1, ENOTFOUND registry.npmjs.org. `npm.cmd install --save-dev --save-exact @types/node@24 @types/react@19 @types/react-dom@19 --fetch-retries=0 --fetch-timeout=10000` -> exit 1, ENOTFOUND for @cloudflare/vite-plugin. Dependency compatibility and exact resolved type package versions remain unverified. No dependency versions changed.
- Read project-local UI/UX Pro Max SKILL.md and ran `python .agents/skills/ui-ux-pro-max/scripts/search.py "keyboard focus responsive dark theme" --domain ux -n 3`; reviewed visible focus and unobscured controls. No design-token changes. Other requested skills not found in checked project/user skill directories; see AI_WORKFLOW for upstream references. Agent-native automatic discovery not verified.
- Static review: strict app/Worker/tools TypeScript configs; relative imports (no aliases configured); React Router nested route and not-found page; original logo and favicon; media-query theme tokens; basic accessible status/retry controls; same-origin Worker API, JSON error handler, no-store/nosniff headers, Zod env and response validation. No Tailwind/shadcn/theme toggle yet (README defers wider UI tooling), feature modules, database or auth. Existing tests cover health/error/env, SPA refresh and mobile/desktop; actual behavior remains untested. No GitHub Actions workflow yet.
- `git check-ignore --no-index` reconfirmed secret and generated-file patterns; `.env.example` and `package-lock.json` remain eligible for Git. Selected credential-pattern scan of source/config files returned no matches; this is not a full secret scan. Seven JSON configs parsed. No credentials or cloud services added.

| Acceptance check | Result |
| --- | --- |
| Repository/source/config audit, planning archive | PASS (static) |
| Portable runtime and core tools | PASS |
| Origin | FAIL (not configured) |
| Dependency install and lockfile | FAIL (registry DNS) |
| Strict TS, routing, tokens, API intent | PASS (static only) |
| Tailwind/UI kit and aliases | NOT TESTED / not configured; reconcile exact UI scope after install |
| Formatting, typecheck, lint, Vitest, build | NOT TESTED |
| Local dev health, API 404, nested reload | NOT TESTED |
| Playwright Chromium, mobile/desktop, dark/light, accessibility | NOT TESTED |
| Secret ignore patterns and env example | PASS (static) |
| CI workflow and runtime checks | NOT TESTED / absent |

Next: run the README install command in ordinary Windows PowerShell with the portable Node path, then return the output. Once lockfile and dependencies exist, execute all remaining acceptance checks, verify built Worker asset routing, review mobile/dark/light and address actual failures; do not advance to Phase 1.2. README, TASKS and AI_WORKFLOW updated only; source scaffold preserved.

### User-side installation retry (25 December 2026)

- Ordinary PowerShell reported Node 24.24.0, npm 11.21.3 and registry ping PONG (690 ms). The subsequent install failed with `ECONNRESET` during package unpack/download; npm also reported `EPERM` cleaning up partial directories. The local npm debug log confirmed exit -4077 and unfinished reify/unpack. The earlier sandbox DNS failure is distinct from this user-side connection reset.
- Independently checked workspace: `node_modules` partially exists, no `package-lock.json`, `package.json` unchanged and origin still absent. Runtime acceptance remains blocked. The deprecated transitive dependency warning alone is not the failure reason.
- Next: resolve dependencies with `npm install --package-lock-only --save-dev --save-exact @types/node@24 @types/react@19 @types/react-dom@19` using network retries, then run `npm ci --prefer-offline` with retries from ordinary PowerShell. Do not clear npm cache, change approved versions or bypass peer/engine checks. If EPERM recurs, close processes accessing the project and report the exact error. Tests remain NOT TESTED.

### Dependency and automated verification update (25 December 2026)

- Developer terminal: `npm.cmd install --package-lock-only --save-dev --save-exact @types/node@24 @types/react@19 @types/react-dom@19 --fetch-retries=5 --fetch-timeout=300000` succeeded; `npm.cmd ci --prefer-offline --fetch-retries=5 --fetch-timeout=300000` added 226 packages and reported zero audited vulnerabilities. Warnings remain for the esbuild and workerd install scripts; no approval issued. Agent independently confirmed installed binaries report esbuild 0.28.2 and workerd 2026-12-17, and typecheck exited 0.
- Developer terminal: `npm.cmd run format` and `npm.cmd run format:check` passed; `npm.cmd run lint` completed without errors; `npm.cmd run test` passed 7/7 (2 unit, 5 integration); `npm.cmd run build` passed both Worker and client builds including typecheck.
- Developer terminal: project-local `npx.cmd --no-install playwright install chromium` succeeded; `npm.cmd run test:e2e` passed 4/4 (desktop and mobile, 18.5 seconds). E2E covers development home, nested refresh, live Worker health, no horizontal overflow on status page and JSON API 404 behavior. It does not establish built Worker preview behavior or full visual/accessibility coverage.
- Agent independently confirmed generated Worker build configuration references client assets and routes `/api` and `/api/*` to the Worker first. Git origin remains absent; no commits/push/deployment. CI workflow is absent. Final acceptance still requires production-preview smoke, dark/light/manual accessibility review, resolving install-script policy and outstanding foundation scope, and user review. No Phase 1.2 started.

### Local production-preview smoke (25 December 2026)

- Developer ran `npm.cmd run preview` on `127.0.0.1:4173` and confirmed homepage, nested API status and health routes work in the browser.
- Agent independently requested built preview routes via `Invoke-WebRequest`: `/` -> 200 HTML; `/foundation/status` -> 200 HTML; `/api/health` -> 200 JSON `{"status":"ok","service":"kinspace-api"}`; `/api/unknown` -> 404 JSON `NOT_FOUND`. Built SPA and Worker API routing smoke passed. This is local preview, not deployment.
- Outstanding: visual dark/light and keyboard review, install-script policy, CI setup, Git origin, and reconciliation of remaining UI foundation scope. Phase 1.1 remains open pending these checks and user review.

### Phase 1.1 final-check work (25 December 2026)

- Reviewed project-local UI/UX Pro Max SKILL.md and UX search `keyboard focus responsive dark theme`; increased logo link tap height to 44px. Extended E2E with light/dark logo/color-scheme checks, keyboard focus/activation, retry, overflow and screenshot capture across the existing desktop/mobile projects. No product features or new dependencies.
- Reviewed installed esbuild 0.28.2/workerd 1.20261217.1 lifecycle scripts. Both resolve platform-specific optional native binaries, validate versions, and can fall back to npm install/direct registry downloads; esbuild verifies fallback binary hashes. Lockfile contains integrity-pinned Windows and Linux x64 native packages. No lifecycle approvals issued. Proposed CI uses `npm ci --ignore-scripts` with explicit native version smoke, retaining optional dependencies; this CI install path has not run on Linux. Local policy changes require separate review; do not approve all scripts.
- Added `.github/workflows/ci.yml`: read-only contents permission, no checkout credential persistence, exact Node 24.24.0, lockfile install without lifecycle scripts, version smoke, formatting/lint/Vitest/build/Chromium E2E. GitHub Actions checkout/setup-node v6 tags follow Playwright CI documentation; not immutable SHA pins. Parsed YAML locally with Python PyYAML BaseLoader, confirmed workflow events/11 steps. No hosted CI run or push. Reference: https://playwright.dev/docs/ci and https://docs.npmjs.com/cli/commands/npm-install-scripts/ .
- Agent ran `npm.cmd run format`, `npm.cmd run format:check`, `npm.cmd run lint`, `npm.cmd run test` (7/7), `npm.cmd run build` (typecheck, Worker/client) successfully. Build emitted sandbox Wrangler log EPERM but exited successfully. `npm.cmd run test:e2e` failed before running tests: local Worker websocket ECONNRESET, initial log EPERM; retry with process-local Wrangler log path and localhost NO_PROXY still failed at Worker startup. Expanded 8-test suite and screenshots remain UNVERIFIED, not a demonstrated regression. Developer should rerun from ordinary PowerShell with portable Node and PLAYWRIGHT_BROWSERS_PATH=0. No claim of complete accessibility audit.
- Git origin remains absent; `.git` is read-only for agent. UI tooling beyond the initial token scaffold remains scheduled for later foundation work as README states. Phase 1.1 acceptance still open; no deployment or Phase 1.2.
### Expanded browser verification (25 December 2026)

- Developer reported `npm.cmd run test:e2e`: 8 passed. Agent confirmed `test-results/.last-run.json` reports `passed` with no failed tests, and found all eight expected screenshot files. Reviewed desktop/mobile home and API status screenshots for light and dark; logos, text, layout, and home keyboard focus are visible; no clipping apparent in these captures. Retry activation passed; screenshot after retry does not show retained focus, so this is a limited keyboard/visual smoke, not full WCAG or screen-reader certification. Screenshots stay in ignored test-results.
- Local foundation automated acceptance now totals 15 passing tests (7 Vitest, 8 Playwright). CI not run on GitHub, origin still absent, local lifecycle policy decision and user acceptance still pending. No application source changes in this update.

### Repository connection (25 December 2026)

- `git remote -v` independently verified `origin` fetch/push URL `https://github.com/vamshireddy-15/kinspace.git`. No commit or push yet. `git check-ignore --no-index` reconfirmed local env, dependencies, build output and test results are ignored. No lifecycle scripts approved. CI workflow remains prepared but unexecuted; no deployment. Recommendation: keep local installed dependencies as-is; use explicit `npm ci --ignore-scripts` for a future clean install, verify native tools and test before confirming that install policy. Do not consume time reinstalling now solely to silence a warning.

### Initial staged review (25 December 2026)

- Origin connected; reviewed 123 staged files. Environment example contains comments only. Selected staged application/config credential-pattern scan returned no matches; this is not a full secret scan. Generated dependencies/build/test results were not staged. The project-local third-party UI/UX Pro Max installation was staged by `git add .`; recommend excluding the installed copy until its redistribution/attribution requirements are reviewed. Added narrowly scoped ignore entry, preserving the local skill and assets; user must unstage it because agent has read-only Git access. Trimmed trailing whitespace in design documentation. No source code or test behavior changed.
