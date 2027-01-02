# Roadmap & acceptance gates
Status: Phase 1.1/1.2 and Phase 2.1 accepted by Vamshi on 26 December 2026. Phase 2.2 Google OAuth implementation in progress; real OAuth and remaining hosted security settings pending.

| Phase | Lead | Scope | Gate (all relevant checks pass) |
| --- | --- | --- | --- |
| 0.7 | Planning chat | Master docs, skills, agent rules, updated IOU scope | User approval and consistent docs |
| 0.8 | Planning chat | Development chat kickoff prompt, repo/location and install permissions | User approves exact initial task; no deployed or external actions |
| 1 Foundation | Codex + Antigravity review | Check installed tools, initialize repository React/Hono Cloudflare, lockfile, env validation, lint/typecheck/test/CI, /api/health, SPA fallback, approved design tokens/UI kit and basic landing shell | Clean build/typecheck/lint/tests; local health JSON; nested SPA route; mobile UI smoke; no credentials |
| 2 Auth and workspaces | Codex | Supabase migrations and isolated CI tests, Google PKCE, session/profiles, hub/shell, workspace create/join/link+code, ownership/roles/archive, RLS/security, invite notifications | CI migration reset + pgTAP; two accounts join both modes; cross-tenant denied; keyboard/mobile |
| 3 Money + private IOUs | Codex | Expense split types/multiple payers, immutable revisions/approvals/disputes, balances/suggestions, receipt/settlements; private IOU request/accept/repayment/confirmation/rejection/history, privacy and shared math | Exact sum/rounding; simultaneous retries idempotent; only recipient confirm; corrections audited; third-party IOU forbidden incl workspace admin; no data leakage |
| 4 Shared Living | Codex + Antigravity | Recurring bills/chores, rotation, grocery purchase and maintenance source conversion, rules and living dashboard | End-to-end household scenario; partial provider payments exact; no duplicate job/expense; synchronized changes |
| 5 Group Travel | Codex + Antigravity | Places/discover/votes/date availability, itinerary and reorder, verified Geoapify+MapLibre POC/manual fallback, budgets/private expenses, bookings/checklists/tasks/summary | Group can plan multi-city trip and settle; authorized decisions; timezone conflicts; provider attribution/quota safe; private expenses inaccessible to admin |
| 6 Collaboration | Codex | Chat/replies, announcements/polls, in-app notices, private realtime revisions/invalidation, audit, reconnect | Two independent devices sync; retries/reconnect safe; removed members receive no future sensitive data; IOU notifications private |
| 7 Product polish | Antigravity + Codex | Analytics/export, UI polish/light-dark, WCAG and keyboard, PWA/install/offline read-only itinerary/clean cache | Representative viewport checks, no inaccessible interactions, export scoped and correct, no sensitive offline data |
| 8 Production | Codex + Vamshi | Review security, backup and restore, quota/cost checks, E2E, CI/CD, production Google config, deploy only explicitly approved, portfolio README/demo | Two real accounts tested (no credentials captured), verified production health/auth/critical flows, correct finance/IOUs, private attachments, no cross-tenant access, shareable showcase |

## Per-task checklist template
- [ ] Scope, responsible assistant, acceptance criteria and branch approved.
- [ ] Read relevant others/docs/skills and official current API docs.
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

## Phase 1.1 acceptance (25 December 2026)

- User approved; commit `e6458ba4a88a8611f79b4a08e9d5f9343ceaadd4` pushed to origin/main. GitHub Foundation CI run 51819643195 job 160203353999 completed successfully (all steps including script-free locked Linux install, native tools, lint, Vitest, build, Chromium E2E). Local 15 tests passed and built preview was verified. Full product accessibility remains later work. This closes Phase 1.1 only.

## Phase 1.2 - UI foundation first implementation (25 December 2026)

- User approved starting Phase 1.2. Clean tracked main/origin at entry; no branch changes, push, deployment or backend feature work. Existing React/Vite/Hono stack retained. Re-reviewed UI/UX Pro Max local skill and design-system query; rejected suggested blue/orange and alternate font pair to preserve accepted Kinspace identity.
- Verified npm registry versions, peers, and OFL font license; exact additions Tailwind + @tailwindcss/vite 4.3.5, Motion 15.0.3 (optional remix peer not installed), Lucide React 1.96.0, Radix Slot 1.5.4, CVA 0.7.1, clsx 2.1.1, tailwind-merge 3.7.3, Fontsource variable Inter and Plus Jakarta Sans 6.0.0. `npm.cmd install --ignore-scripts --prefer-offline --fetch-retries=1 --fetch-timeout=30000` succeeded; 29 packages added, audit 262 packages/0 vulnerabilities. Exact lock retained. No unreviewed lifecycle execution. Added bundled font notices in frontend/public/licenses.
- Added semantic Tailwind tokens and alias, local shadcn-style Radix Slot/CVA Button, brand/theme control and provider (system/light/dark; only UI preference stored), lazy-loaded public landing `/`, interactive illustrative living/travel/IOU preview, planned feature cards, FAQ, honest `/sign-in` unavailable state. `/foundation` and `/foundation/status` preserve real diagnostic flow; no fake accounts, expenses, backend records or credentials. Marketing visual is an original interface illustration in HTML, not a stock photo; final art direction and additional components remain for review. No design-system master persisted pending review.
- `npm.cmd run format`, `format:check`, `lint`, `build` (includes all strict TS configs), `test` (7/7) succeeded. Split marketing bundle; final build main client ~378.51 kB, landing ~144.54 kB; initial >500 kB warning resolved. `npm.cmd run test:e2e` could not start Worker in agent shell due WebSocket ECONNRESET (same sandbox limitation as 1.1). Added E2E tests for landing/FAQ/theme; preserved 8 existing diagnostic cases by changing home path to `/foundation`. Expected total now 12 E2E tests; not yet verified against live Worker.
- Independent built-client Chromium smoke using temporary loopback static server (no API): caught and fixed wildcard route conflict; tested 1280, 390 and 320px, both themes, screenshot capture, preview selection, persisted theme after reload, sign-in route, no horizontal overflow or JS page errors. Reviewed desktop/light and 390 dark/320 light screenshots; no clipping apparent in inspected captures. Static preview is not full Worker E2E or WCAG certification. Screenshots under ignored test-results/phase-1-2-static. New UI draft is reviewable; run developer-side `npm.cmd run test:e2e` with project-local Chromium path, then review design and scope. Phase 1.2 remains open; no push.

### Phase 1.2 continuation (25 December 2026)

- Independently confirmed previous expanded Playwright run passed (`test-results/.last-run.json`, all 12 screenshots present: 8 diagnostic + 4 marketing). Developer proceeded to the next UI foundation batch. No prior approval of final design master assumed.
- Added `@radix-ui/react-dialog@1.3.6` after registry peer review (React 19 compatible); `npm.cmd install --save-exact --ignore-scripts @radix-ui/react-dialog@1.3.6 --prefer-offline --fetch-retries=1 --fetch-timeout=30000` succeeded, 20 added/1 removed, 281 audited/0 vulnerabilities. Reviewed official Radix Dialog docs: https://www.radix-ui.com/primitives/docs/components/dialog . No scripted installer or privileged access.
- Reusable Card/Heading, Field/Input/Select/Textarea, Dialog/Close/Trigger, Feedback/StatusLabel and responsive AppShell. Added routed component lab `/foundation/ui`, forms and feedback subroutes; development-only local previews, no fake saved backend data. Added 4 browser cases across mobile and desktop for dialog focus/escape/return, navigational feedback, labelled validation, local form preview and theme. Expected E2E total 16. No account, workspace, database or financial implementation. No commit or push.
- Agent ran formatting, formatting check, lint, strict typecheck + production build and Vitest (7/7) successfully. Independent Chromium built-client smoke passed at 1280, 390 and 320px: dialog focus containment and Escape/focus restoration, field validation, local preview, theme and navigation, no horizontal overflow or page errors. Screenshots saved under ignored test-results/phase-1-2-kit. Static smoke does not exercise the Worker. Full 16-case Playwright run and user visual acceptance remain pending; no commit, push, deployment or next phase.

### Phase 1.2 creative refinement (26 December 2026)

- User requested a less plain, clean Gen Z direction and additional components. Re-read local UI/UX Pro Max skill; ran design-system search `editorial gen z social group living travel lifestyle photo bento` and targeted UX search. Adopted vibrant block-based hierarchy, optimized imagery and visual/touch/accessibility principles, while retaining approved brand palette/fonts and rejecting suggested pink/orange palette and testimonials (no verified testimonials exist).
- Added two original generated editorial lifestyle images (illustrative, not real Kinspace users): apartment friends cooking and a Pondicherry-inspired group walk. Self-hosted 1440x960 WebP, ~140 KB and ~209 KB, no external image calls. Header/hero, feature cards, and product preview restyled with photographic covers, editorial typography, asymmetric blocks, and intentional visual contrast. Kept sign-in unavailable and workspace preview honest.
- Added reusable WorkspaceCover, AvatarStack, ProgressMeter and controlled Checklist in `frontend/components/ui/workspace.tsx`. Local-only fixture checklist updates both progress meters and preserves accessible native checkbox controls. Extended existing landing and kit E2E tests with image decode and progress assertions; total remains 16. No new dependencies or live product features.
- Format/check, lint, strict TypeScript + production build and Vitest (7/7) passed; Wrangler sandbox log EPERM was non-fatal. Static built-client Chromium smoke passed at 1280/390/320px with theme switching, image decoding, checklist state, no horizontal overflow or page errors. Reviewed desktop light hero and mobile dark workspace cards; made small hero highlight spacing adjustment afterward. Screenshots in ignored `test-results/phase-1-2-editorial`. Full Worker E2E and final design review still pending; no commit/push/deployment.
- Rebuilt after the hero spacing adjustment; formatting check, build and the same 3-width static Chromium smoke passed again.

## Phase 1.2 final quality audit (26 December 2026)

- User requested final audit only; no authentication, deploy, push, dependency changes, or design-system master acceptance assumed. Re-read installed UI/UX Pro Max and ran `python .agents/skills/ui-ux-pro-max/scripts/search.py 'keyboard focus visible tap target reduced motion images layout shift responsive navigation' --domain ux -n 8`. Findings applied: keyboard order/focus, unobscured focus, native pressed controls, reserved media space, motion preference and font loading. Cross-checked W3C WCAG 2.2 Understanding 1.4.3 and 2.5.8 and web.dev Optimize CLS (https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum, https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum, https://web.dev/articles/optimize-cls).
- Baseline: ordinary `npm.cmd run test:e2e` reported all 16 individual cases OK on the actual Vite/Worker server; process remained open during Windows web-server teardown. Kept the already-started server for audit, then ran the complete same 16 cases with `.local/playwright-audit.config.ts` (same others/tests/projects/baseURL, no server lifecycle, 2 workers). Final run `npx.cmd --no-install playwright test --config=.local/playwright-audit.config.ts` exited 0: **16 passed (20.4s)**. Verified test-results/final-e2e/.last-run.json status passed, no failed tests. Stopped initial agent-started command after audit. No production system accessed.
- Baseline visual/accessibility findings: skip link could be offscreen after keyboard focus wraps; FAQ link width 27px (above WCAG minimum by dimensions but below 44px project target). Fixed fixed-position skip link and focusable main targets; enlarged FAQ nav target; added scroll-padding for fixed mobile nav; added E2E skip activation assertions. Removed redundant orbit, photo-caption slogan, repeated showcase lines, footer tagline and duplicate kit test action (primary/reset/accent samples still work). Changed preview heading hierarchy, clarified no live data, preserved informative cards and brand. Matched logo/image intrinsic dimensions. No redesign, dependency or API changes.
- Final static checks: `npm.cmd run format`, `format:check`, `lint`, `build` (strict TS app/Worker/tools + both bundles), `test` (7/7) passed, `git diff --check` no whitespace errors. Wrangler sandbox log EPERM was non-fatal. No test weakening; E2E total unchanged at 16 including strengthened skip link tests and existing assertions.
- Browser audit (Chromium, live dev server, isolated contexts) 24 cases: landing/components/forms/feedback at 390x844, 768x1024, 1280x900, both themes, delayed WebP loading ~300ms. No horizontal overflow, uncaught page errors, external requests, sampled solid-background text contrast violations or sampled target <44px (native checkbox uses larger clickable label). Keyboard tab traversal found no obscured focus after fixes. Additional actual emulated touch taps at 320px, both themes, verified preview, checklist/progress, dialog and mobile nav. Desktop CTA hover computed color changed in both themes; prefers-reduced-motion preview computed opacity 1, transform none, CSS transition 0.00001s. E2E also verifies dialog focus/Escape/restoration, theme persistence, form validation and real API routes.
- Images: self-hosted living.webp 139526 bytes and travel.webp 208514 bytes, 1440x960 decoded, explicit matching dimensions and reserved crop sizes, hero high priority and below-fold lazy. Sum 348040 bytes (~348 KB). Sample non-input layout-shift total max 0.01659, recorded sources BODY and #text; no image nodes identified. Not zero CLS; synthetic dev run, not field data or an attribution guarantee. No remote image traffic. Reviewed viewport comparison sheets across all 3 widths and both themes, full desktop landing/kit in both themes; full captures for all 24 contexts in ignored `.local/final-audit`, metrics.json evidence and screenshot archive. Image generation provenance documented previously.
- Limitations: Chromium emulation only, no physical devices/Safari/Firefox, full screen-reader, WCAG conformance, performance lab/field, or real auth/workspace/security audit. Existing product UI remains illustrative, component kit local-only, no persisted workspace state. Final approval required before proceeding. No Git push/deployment/authentication.

### Phase 1.2 user acceptance (26 December 2026)

- Vamshi explicitly accepted the current editorial design, original branding, imagery, typography, colours, responsive layouts and both themes. Persisted the reviewed master at `others/design-system/kinspace/MASTER.md`, with no redesign or unreviewed palette generation. The prior audit's 16/16 E2E, 7/7 unit/integration, 24 responsive cases and local screenshots are the visual/engineering acceptance evidence.
- Foundation CI configuration already present (`.github/workflows/ci.yml`), script-free lockfile install, native tool check, lint/format/test/build and browser test; original main commit CI verified previously. Current revision needs its own hosted CI run after push. No deployment authorization inferred from GitHub push approval.
- User approved meaningful Git commits/pushes and Phase 2.1 local Supabase/auth infrastructure preparation; not external account configuration or unrelated workspace/finance work.
- Reproduced Windows E2E using committed `playwright.local.config.ts` and `npm run test:e2e:local`, manually running real Vite/Worker in another terminal. Portable Node 24.24.0 and npm 11.21.3; formatting (initial formatting-only failure corrected), format check, lint, strict typecheck + production build, unit/integration 7/7, local E2E 16/16 (16.9s, exit 0). No test cases disabled and CI default unchanged. The separate-server command avoids Playwright's Windows-owned server teardown rather than claiming an upstream fix. Foundation engineering local gate complete, latest hosted CI pending push.

## Phase 2.1 — local Supabase / authentication preparation (26 December 2026)

- Reviewed architecture/security/database/PRD/API/AI workflow and current official Supabase CLI, PKCE, getUser, RLS/pgTAP and Cloudflare environment docs. Exact CLI 3.8.0 package registry metadata and platform optional deps reviewed; project-only `npm install --save-dev --save-exact --ignore-scripts supabase@3.8.0` succeeded (2 added; 283 audited, 0 vulnerabilities). `npx --no-install supabase --version` returned 3.8.0; `supabase init` succeeded with generated local JSONC; no linked project, experimental stack or provider config. Updated local redirect, disabled email provider, disabled seed and required explicit grants; JSONC parsed successfully. Google unavailable. No SDK dependency yet.
- Prepared initial profile migration and 12-case pgTAP draft, environment name placeholders and security/session architecture in `others/docs/AUTH_PREPARATION.md`. No app auth implementation, no workspace or financial features, no fake auth. `supabase status` exit 1 `StatusDbInspectError` (Docker/Podman not found, linked_project null). Docker Desktop absent from usual paths, WSL status denied in agent sandbox, loopback API/DB ports 54321/54322 unreachable. Local DB start/reset/connectivity, migrations, pgTAP and OAuth NOT verified. The initial laptop Docker plan was superseded by D14.
- Rechecked project/user skill paths: only UI/UX Pro Max found; Supabase/Cloudflare/React skills not installed, official vendor docs used, no new UI. No unreviewed tool scripts or cloud credentials. Git staging attempted after explicit approval but `.git/index.lock` permission denied; no commit or push. User needs ordinary PowerShell for Git. Latest remote CI remains pending until push.
- After pinned CLI/config/migration/test draft changes, reran format check, lint, strict typecheck + production build, Vitest 7/7, and real Worker-backed `npm run test:e2e:local` 16/16 in 16.9s (exit 0). CLI lock includes matching Linux 3.8.0 native package; CI YAML parsed with 11 steps and added CLI version smoke (telemetry disabled), latest run still pending Git push. Verified environment key presence only: six planned browser/Worker/Google names absent, no values displayed. Verified ignore patterns for .env.local, .dev.vars, signing keys and CLI .temp. No credential file staged. Database tests still written/unexecuted.

## Phase 2.1 - hosted development decision (26 December 2026)

- Foundation commit `457bae6` passed [Foundation CI](https://github.com/vamshireddy-15/kinspace/actions/runs/51921828326). This run checked the CLI version only for Supabase.
- D14 moves the migration reset and 12 pgTAP assertions to an isolated GitHub Actions job. On 26 December 2026 [run 51922392690](https://github.com/vamshireddy-15/kinspace/actions/runs/51922392690) for `10d6b74` passed both jobs. The runner applied the profile migration at startup and again after reset. pgTAP reported 12/12 passing despite transient registry pull limits. Vitest passed 7/7 and Playwright passed 16/16 in 11.0s. Formatting, lint, typecheck and build passed. See `AUTH_PREPARATION.md` for hosted checks. No laptop Docker setup required.
- Created a separate free hosted development project (owner action). Local ignored browser/Worker environment files populated with matching URL and publishable key; no credentials committed. User confirmed CLI link and migration application; `supabase migration list --remote` showed local and remote version `20261226000000` matching. Live Auth settings returned HTTP 200; anonymous REST profile read returned HTTP 401, PostgreSQL code 42501 (permission denied). Phone, Google and anonymous Auth disabled; signups enabled. After the owner disabled Email, a second live Auth settings request returned HTTP 200 and confirmed email, phone, Google and anonymous providers disabled, with signups enabled. The owner reports setting the local site URL and callback allowlist. Independent dashboard verification of redirects, manual linking, refresh rotation and hosted explicit grant settings remains outstanding. Google OAuth remains deferred until approval. No hosted synthetic accounts or privileged application key used.

## Phase 2.2 - Google OAuth authentication (26 December 2026)

- Owner explicitly approved Phase 2.1 and Phase 2.2 work; no GitHub push, deployment or workspace implementation authorized in Phase 2.2. Hosted project is kinspace-dev (free development project, separate from future production). Local and hosted migration versions match. No schema changes in this phase.
- Pinned `@supabase/supabase-js@2.121.0` (Node >=22) with lifecycle scripts disabled; npm reported 296 audited packages and zero vulnerabilities. Added route-lazy auth UI, browser PKCE client, callback code exchange with duplicate in-flight protection, SDK session lifecycle, provider-only gating, protected account and skippable display-name onboarding. Existing profile identity serves as the durable first-login marker, so a lost/abandoned onboarding is implicitly skipped on return; account can edit its display name later.
- Hono `GET/POST/PATCH /api/me` verify bearer via Auth getUser and require non-anonymous Google identity; user-scoped publishable client and existing RLS. POST inserts idempotently using verified identity, PATCH validates a trimmed 1–60 character label, GET has no mutation. No service key, no external provider passwords or secrets in code. Auth route callback fixed to development origin; provider tokens stripped from persisted SDK session; local sign-out requested. Actual refresh-token revocation and access-token expiry behavior not yet verified.
- Installed UI/UX Pro Max used via local SKILL.md and `search.py` UX and React queries; retained approved layout, photography, typography, theme tokens. Consulted official online Supabase agent skill (RLS ownership/column grants, current docs and changelog) and Vercel React skill (lazy bundle, deduplication, primitive effect deps, event handlers). These separate agent skills were not locally installed. Verified keyboard skip link, focus, touch sizing, no horizontal overflow, reduced motion, original brand and both color schemes.
- Evidence: `npm run format:check`, lint, strict typecheck and production build passed; `npm run test` 18/18 (7 prior; 11 new, including synthetic upstream authorization, duplicate insertion, provider config and label validation); `npm run test:e2e:local` 24/24 in 18.6s using local real Worker; includes canceled callback, signed-out account/onboarding redirect, light/dark keyboard/mobile checks, 320/768/1024px no-overflow, 44px touch controls and 4.5:1 text contrast. Screenshot paths in ignored `test-results/auth-authentication-layout-*/auth-*.png`. Previous unchanged migration has 12/12 pgTAP CI evidence. No new CI run or push. No successful sign-in simulated.
- Live checks: hosted Auth settings HTTP 200, Google/email/phone/other providers disabled at last check; anonymous REST profiles HTTP 401 / 42501. Actual local Worker missing-token GET returned 401/no-store; invalid-token request returned 503 AUTH_UNAVAILABLE (could not verify session), while direct Node SDK against the same hosted project got 403 bad_jwt. Agent runtime Worker outbound verification remains unresolved; test in ordinary PowerShell runtime without weakening validation or TLS. Local server discovery needed loopback NO_PROXY and writable XDG_CONFIG_HOME; no change to external network policy.
- Pending acceptance: user to finish Google Auth Platform testing client, configure provider credentials directly in Supabase, confirm redirect allowlist, manual linking off, token rotation on, explicit data API grants. Then real browser sign-in, profile create/return/refresh/logout, duplicate count, actual canceled provider flow and two-account access isolation. No real account credentials seen or stored by agent; no deployments or workspace features. Phase 2.2 gate not passed yet.

### Phase 2.2 visual baseline, optimization & live verification (26 December 2026)

- **Owner-approved visual baseline (`f2769c0`, `2cf291f`, `7ee1326`):** Redesigned landing page, art-directed hero collage (`HeroCollage.tsx`, `EditorialMarks.tsx`, `hero-flat.webp` + responsive `hero-flat-sm.webp`), 3 genuinely interactive illustrative walkthroughs (`ProductShowcase.tsx`), signature K-mark loader (`BrandLoader`, zero-CSP boot splash in `index.html`), 7 distinct local documentary/editorial WebP photos (`frontend/public/images/CREDITS.md`), terracotta accent + deep pine dark mode, and simplified 2-option Light/Dark theme selector defaulting to Light (migrating legacy `'system'` to `'light'`). `AppShell.tsx` pins the Sun/Moon toggle top-right on desktop and mobile via `.app-topbar-actions` for all future dashboard/workspace pages.
- **Bundle optimization (`7ee1326`):** Switched all 12 animated modules to `LazyMotion` (`strict` mode) with async `domMax` (`frontend/lib/motion-features.ts`). Eliminated Vite's 500 kB chunk warning: `index-*.js` dropped from `555.99 kB` (`178.99 kB` gzip) to `490.63 kB` (`155.01 kB` gzip); `motion-features-*.js` split async (`111.31 kB` / `38.44 kB` gzip). Zero remaining `<motion.*>` tags in `frontend/`.
- **Vendor skills installed locally (untracked in `.agents/`):** `supabase`, `supabase-postgres-best-practices`, `frameworks-on-cloudflare`, `workers-best-practices`, `wrangler`, `vercel-react-best-practices`, `web-design-guidelines` alongside retained `ui-ux-pro-max`. Pinned commits recorded in `skills-lock.json`.
- **Live Google OAuth & `kinspace-dev` checks:**
  - Live `/auth/v1/settings` confirmed `google=True`, `email=False`, `phone=False`, `anonymous=False`, `disable_signup=False`, `saml=False`, `passkeys=False`.
  - Local Worker `/api/me` returned HTTP `401` (`no-store`, `no-referrer`, `nosniff`) for both missing and invalid synthetic Bearer tokens (previous sandbox `503` resolved in ordinary Windows runtime).
  - Hosted anonymous REST `/rest/v1/profiles` denied all four verbs (`GET`, `POST`, `PATCH`, `DELETE` → HTTP `401`, PostgreSQL `42501`).
  - Owner executed and reported **all 9 manual Google OAuth checks passing**: cancelled login error recovery & URL cleanup, Account A first-time login & callback, profile creation & onboarding display-name save, refresh session persistence, logout & `/account`/`/onboarding` redirects, returning login skipping onboarding with `1` profile row for Account A, Account B login & onboarding skip (`2` total rows), browser-level cross-account isolation, and `390px` mobile light/dark check. No emails, user IDs, passwords, or tokens were collected or stored by the agent.
- **Cross-account RLS verification & honest limitation:**
  - GitHub Actions run `51966898617` on `7ee1326` passed both `verify` (`160672640946`) and `database` (`160672641322`), executing all 12 pgTAP assertions in `supabase/tests/database/profiles.test.sql` (including `A cannot create B profile`, `B cannot read A`, `B cannot update A`, immutable `id`, blank label denied, and `DELETE` denied) on a disposable Linux PostgreSQL runner.
  - Live hosted HTTP cross-account JWT read/update probes (using Account B's live access token against Account A's UUID) were **not** executed by the agent because real user session tokens and UUIDs are deliberately never requested in chat. Optional owner-side SQL verification can be run directly in Supabase Dashboard SQL Editor if desired.
- **Automated suite (latest local pass):** `format:check` EXIT 0, `lint` EXIT 0, `typecheck` & `build` EXIT 0 (zero warnings), Vitest `18/18`, Playwright `test:e2e:local` **`26/26`** in `36.5s` (incl. `AppShell` top-right Sun/Moon regression tests on desktop & mobile). Secret pattern scan clean.
- **Gate status:** Ready for owner sign-off at the **Phase 2.2 acceptance gate**. Do not start Phase 2.3 (workspace management), deploy, or touch production until approved.

## Phase 2.3 — Workspace Management (27 December 2026)

- **Approval:** Owner approved Phase 2.2 and authorized Phase 2.3 (workspace infrastructure, invitations, roles, first functional dashboard). Separate free preview deployment (`kinspace-preview`, `uverrrpbkxytibhkyusl`, `https://kinspace-preview.vamshireddy1512.workers.dev`) stays on verified Phase 2.2 only; see `others/docs/DEPLOYMENT.md`.
- **Database (`supabase/migrations/20261226010000_workspaces.sql`, `supabase/tests/database/workspaces.test.sql`):**
  - `private` schema helpers (`is_active_member`, `is_workspace_admin`, `is_workspace_owner`), `workspaces`, `workspace_members` (partial unique active owner index), `workspace_invitations` (SHA-256 `token_hash`/`code_hash` excluded from column `SELECT` grants).
  - RLS enabled on all 3 tables, zero `anon` grants, direct DML revoked; 10 narrow `SECURITY DEFINER` RPCs (`search_path = ''`, explicit `auth.uid()`, `FOR UPDATE` locking).
  - 32-assertion pgTAP suite covering anon denial, atomic creation, direct DML denial, hash exclusion, outsider isolation on real UUIDs, code/token join, duplicate membership rejection, role-escalation denial, sole-owner leave block, atomic ownership transfer, admin archive/remove denials, removed-member rejoin block, and invite revocation.
- **Worker API (`backend/middleware/auth.ts`, `others/shared/schemas/workspaces.ts`, `backend/routes/workspaces.ts`):**
  - Extracted shared `requireGoogleUser` middleware (no `service_role`). Implemented 13 REST endpoints with Web Crypto CSPRNG tokens/codes, unambiguous Crockford-style join codes, SHA-256 digests, strict Zod schemas, and safe error mapping (`no-store`, `no-referrer`, `nosniff`).
- **Frontend UI (`frontend/features/workspaces/`):**
  - `Hub.tsx` (`/hub`): personalized greeting, Active/Archived animated filter tabs, editorial workspace grid (`shared-living.webp` / `group-travel.webp`), real member counts, Create Workspace dialog (Shared Living vs Group Travel), Join Workspace dialog (link or short code), empty states, skeletons, error retry.
  - `JoinInvite.tsx` (`/join/:token`): privacy-safe confirmation card (hides workspace details until joined), preserves validated internal path in `sessionStorage` across Google OAuth login.
  - `WorkspaceView.tsx` (`/workspaces/:id`): `AppShell` with live workspace switcher sidebar slot, `Overview` (honest roadmap, zero fake stats), `Members` (roles, transfer, remove, leave), `Invitations` (one-time secret reveal + copy buttons, active/revoked/expired list, revoke), `Settings` (edit details, owner-only archive/restore).
  - `AuthPages.tsx`: routes signed-in users and onboarding completion to validated pending `/join/:token` or `/hub`; adds `Open my workspaces` primary CTA on `/account`.
- **Automated & CI verification (PASSED):**
  - `npm.cmd run format:check` EXIT 0, `npm.cmd run lint` EXIT 0, `npm.cmd run typecheck` EXIT 0.
  - Vitest `31/31` passed (6 files: `env`, `auth-config`, `workspaces` unit, `health`, `identity`, `workspaces` integration).
  - Production build EXIT 0 (`index-*.js` `497.17 kB` / `156.62 kB` gzip; route-split `Hub` `8.91 kB`, `WorkspaceView` `18.40 kB`, `JoinInvite` `2.70 kB`; zero Vite warnings).
  - Playwright `test:e2e:local`: **`30/30` passed** in `41.9s`.
  - Commit `fe93fc9` (`Button` `min-h-[45px]` fixing Linux sub-pixel `43.99997px` rounding) passed GitHub Actions run **`52061657398`**: `verify` (`160975864794`) `completed / success` (all 30 Playwright tests) and `database` (`160975864579`) `completed / success` (44 pgTAP assertions: 12 profile + 32 workspace).
  - `20261226010000_workspaces.sql` applied and verified on `kinspace-dev` (`shrmhiyvmlifzfldlbnv`): RLS enabled on all 3 tables, zero `anon` grants, `token_hash`/`code_hash` excluded from column `SELECT`, direct DML denied, anon REST `401` across all 3 tables, local Worker `/api/workspaces` `401` for missing and invalid synthetic JWTs. `kinspace-preview` (`uverrrpbkxytibhkyusl`) kept untouched on `20261226000000` only.
- **Manual verification status (NOT YET RUN — explicitly not marked passed):**
  - Live 2-account browser workspace flow on `http://127.0.0.1:5173` (create Household/Trip, generate/copy invite link & short code, Account B join both modes, duplicate rejection, role promotion, ownership transfer, revoke, leave, archive/restore, and cross-account browser navigation) has **not** yet been reported by the owner and remains pending manual testing alongside Phase 3.

## Phase 3 — Shared Money & Private 1-to-1 IOUs (27 December 2026)

- **Scope (per documented roadmap):** Integer-paise math engine (`others/shared/financial/money.ts`), workspace expenses (multi-payer, equal/exact/percentage/shares splits), immutable revisions & affected-member approvals, disputes, derived balances & settlement suggestions, external-payment settlements (recipient-only confirmation), and standalone strictly private 1-to-1 IOUs (no `workspace_id`, zero workspace-admin access, private link pairing without user enumeration). Recurring bills/chores/groceries/maintenance remain scheduled for **Phase 4 (Shared Living)**.
- **Implemented & locally verified:**
  - Shared exact integer-paise math (`others/shared/financial/money.ts` + `others/tests/unit/money.test.ts`).
  - Migration `20261227000000_money_and_ious.sql` + 24-assertion pgTAP suite `money_and_ious.test.sql`.
  - Worker API routes `backend/routes/money.ts` & `backend/routes/ious.ts` + synthetic upstream integration tests (`money.test.ts`, `ious.test.ts`).
  - Frontend UI: `Expenses` and `Balances` tabs in `WorkspaceView.tsx`, standalone `/ious` and `/ious/invite/:token` routes, `Private IOUs` navigation link in `AppShell`, and `others/tests/e2e/money-ious.spec.ts`.
  - Local checks: `format:check` EXIT 0, `lint` EXIT 0, `typecheck` EXIT 0, Vitest **`43/43`** (9 files), production `build` EXIT 0 (`index-*.js` `497.85 kB`), Playwright `test:e2e:local` **`34/34`**.
- **Pending gate checks:** Push & confirm GitHub Actions CI (`verify` + `database` 68 pgTAP assertions), apply `20261227000000_money_and_ious.sql` to `kinspace-dev` ONLY (never `kinspace-preview`), and complete manual multi-user testing for Phase 2.3 workspaces and Phase 3 money/IOUs.

## Phase 3.5 — Guest Participants, Guest Settlements & Payment Reminders (27 December 2026)

- **Prior Phase 3 CI evidence:** Commit `fb454ae` passed GitHub Actions run **`52066765731`** (`verify` `160992069456`: Vitest `43/43`, Playwright `34/34`; `database` `160992069074`: 68 pgTAP assertions). `20261227000000_money_and_ious.sql` applied and verified on `kinspace-dev` (`kinspace-preview` untouched).
- **Phase 3.5 scope & security:**
  - **Guests:** Extended `public.workspace_members` (`participant_kind`, nullable `user_id`, `role='guest'`, `status='archived'`, case-insensitive unique active guest name index). Guests have zero login/RLS/API access; private 1-to-1 IOUs remain strictly authenticated two-account.
  - **Reminders:** Optional `due_on` on `expense_revisions`; pure helper `others/shared/financial/reminders.ts` classifies `overdue` / `due_today` / `upcoming` / `settled`, builds personalized polite messages, and shares strictly via user-initiated Copy, native `navigator.share`, or `wa.me` click-to-chat (zero phone collection, zero paid APIs).
  - **Guest settlements:** `record_guest_settlement` records `entry_mode='guest_manual'`, `status='recorded_manual'`, immutable `created_by`, idempotent key; rejects registered↔registered bypass (`42501 USE_BILATERAL_SETTLEMENT`).
  - **Guest account claiming (Phase 3.6 follow-up):** Deliberately deferred rather than implemented with an unsafe `user_id` overwrite shortcut; full token/consent/ledger-merge design documented in `others/docs/DATABASE.md`.
- **Database verification:** `supabase/tests/database/guests_and_reminders.test.sql` (16 pgTAP assertions; CI total rises to **84 pgTAP assertions**).
- **Do not proceed to Phase 4 or redeploy `kinspace-preview` until accepted.**

## Phase 4 — Shared Living (27 December 2026)

- **Prior Phase 3.5 verification:** Commit `9bb658f` passed GitHub Actions run **`52069462272`** (`verify` `161000687188`: Vitest `49/49`, Playwright `34/34`; `database` `161000687422`: **84 pgTAP assertions**). `20261227010000_guests_and_reminders.sql` applied and verified on `kinspace-dev` (`has_participant_kind=true`, `has_due_on=true`, `has_entry_mode=true`, `has_unique_guest_idx=true`, `anon_add_guest=false`, `anon_guest_settle=false`). `kinspace-preview` untouched on `20261226000000` only.
- **Implemented:** Household-only recurring bills & partial provider payments (single linked expense, no pre-payment obligation double-counting), rotating chores with unique `(chore_template_id, due_on)` occurrences, shared grocery list with atomic single-use batch expense conversion, and maintenance requests with single-use repair-cost conversion.
- **Tests:** `supabase/tests/database/shared_living.test.sql` (20 pgTAP assertions → **104 total** in CI) + `others/tests/integration/living.test.ts` + `others/tests/unit/money.test.ts`.
- **Pre-acceptance enhancements (`20261227030000_living_custom_splits.sql`):** Billing-period-specific paid/outstanding/overpaid summary with month selector & per-period payment history; reusable `ExpenseSplitFields` (payer, Member/Guest participants, `equal`/`exact`/`percentage`/`shares` splits + live exact preview) wired into bill payments, grocery conversions, and maintenance conversions while preserving all historical records.
- **Note:** Manual live multi-account browser tests for Phases 2.3, 3, 3.5, and 4 remain pending owner execution on `http://127.0.0.1:5173` (`kinspace-dev`). Do not deploy `kinspace-preview` without approval.

## Phase 5 — Group Travel (27 December 2026)

- **Prior Phase 4 verification:** Commit `721f4d9` (CI `52071110107`, 100 pgTAP) and pre-acceptance custom-split/billing-period commit `1669426` (CI **`52073710550`**, **104 pgTAP assertions**) both passed CI and were applied & RLS-verified strictly on `kinspace-dev`. `kinspace-preview` remains untouched on `20261226000000`. Manual multi-account browser verification for Phases 2.3–4 remains pending.
- **Implemented:** Trip-only destination board with `http(s)` links, estimates & group voting (organizer finalizes status; no auto winner), route/lifecycle/budget banner (`Transport`, `Accommodation`, `Food`, `Activities`, `Shopping`, `Misc`), day-by-day itinerary timeline with atomic up/down reorder controls, group + owner-only personal packing checklists, planned vs actual budget breakdown (excluding settlements and personal totals), and **owner-only personal travel expenses** (zero owner/admin override in PostgreSQL RLS). Zero paid map/travel/messaging APIs.
- **Tests:** `supabase/tests/database/group_travel.test.sql` (24 pgTAP assertions → **128 total** in CI) + `others/tests/integration/travel.test.ts` + E2E signed-out denial.
- **Limitations:** No live map tiles/routing/place autocomplete (deferred until free-tier provider POC/terms review per D09); manual multi-user browser tests for Phases 2.3–5 remain pending owner execution on `kinspace-dev`. Do not modify or redeploy `kinspace-preview`.

## Phase 3.6 + 6/7 — Integration, Activity, Guest Claiming & Polish (27 December 2026)

- **Prior Phase 5 verification:** Commit `0a31c14` passed GitHub Actions run **`52079177695`** (`verify` `161031587216`, `database` `161031587597`, **128 pgTAP assertions**). `20261227040000_group_travel.sql` applied and RLS/anon-REST-401 verified strictly on `kinspace-dev`. `kinspace-preview` untouched on `20261226000000`.
- **Implemented:**
  - Unified dashboard pulse & per-workspace balance chips on `/hub` (`GET /api/dashboard` — real DB data only, zero blended balances or placeholder stats).
  - Dedicated **Activity & reminders** center (`/activity`) surfacing pending approvals, pending settlements, due bills, open chores, upcoming trips, active invitations, user-initiated reminder buttons (Copy / WhatsApp), and separate Private IOU counts.
  - Workspace **`?tab=`** deep-linking (`WorkspaceView.tsx`) so dashboard/activity links open the exact tab directly.
  - Secure consent-based **Guest Account Claiming** (`20261227050000_guest_claiming_and_indexes.sql`, `/claim-guest/:token`, one-time `Claim link` button on active guests in `Members`).
  - Partial indexes for pending approvals and settlements; fixed stale `Account` page copy and added direct navigation links (`Activity & reminders`, `Private IOUs`).
- **Remaining roadmap items / limitations:** Chat/announcements/polls/private Realtime channels (full Phase 6), automated data export & deletion requests, PWA offline read-only itinerary cache, and live manual multi-account browser checks across Phases 2.3–7 remain pending before final public production deployment. Keep `kinspace-preview` untouched.

## Phase 6 — Workspace Communication (27 December 2026)

- **Prior `e3e6efb` CI note:** Run `52091225657` passed `verify` (`161070268582`) and failed `database` (`161070268891`) on an unqualified `workspace_id` column reference inside `accept_guest_claim` (`42702`, fixed by aliasing `gci.workspace_id` in `20261227050000_guest_claiming_and_indexes.sql`). `20261227050000` was **not** applied to `kinspace-dev` pending green CI.
- **Implemented:** Private versioned Realtime chat (`workspace:<id>:v<ver>`, invalidation-only broadcasts, channel version rotation on member departure/removal), message replies, idempotent `client_nonce`, DB rate limit (10 msgs / 10s), cursor pagination, unread indicators, admin-only announcements, interactive polls with voting & closing controls, and Dashboard/Activity integration (`unread_messages_count`, `open_polls_count`).
- **Tests:** `supabase/tests/database/communication.test.sql` (18 pgTAP assertions → **158 total** in CI) + `others/tests/integration/communication.test.ts` + E2E signed-out `/api/workspaces/:id/chat` `401`.
- **Limitations:** Real-time multi-device verification requires two live authenticated accounts on `kinspace-dev` once CI passes and migrations `20261227050000` + `20261227060000` are applied. Self-service data export/deletion and offline read-only itinerary cache remain pending. Keep `kinspace-preview` untouched.

## Phase 7 — Privacy, Data Export, Account Deletion & Legal Pages (28 December 2026)

- **Prior deployment confirmed:** `kinspace-preview` Worker version `ab12ea06-5694-43ef-9312-5948e0de68cd` (`https://kinspace-preview.vamshireddy1512.workers.dev`, `/api/health` → `200`); prior feature commit `6b0ebc9` CI run `52096254585` green (**158 pgTAP assertions**).
- **Implemented:**
  - Comprehensive Account & Privacy settings page (`/account` inside `AppShell`): profile display name, preferred timezone, JSON/CSV self-service export, legal links, live obligation check, Google reauthentication trigger (`prompt: 'select_account'`), and typed-phrase deactivation/anonymization.
  - Migration `20261228000000_privacy_and_account_lifecycle.sql` + 12-assertion `privacy_lifecycle.test.sql` (**170 total** pgTAP assertions in CI). Preserves shared financial history while anonymizing PII and rotating Realtime channels.
  - Public, accurate `/privacy` and `/terms` pages linked from landing footer, `/sign-in`, and `/account`.
  - Updated stale closing copy on the landing page and checked deactivated `deleted_at` profiles inside `Protected`.
- **Honest limitations:** Final erasure of the underlying `auth.users` login row requires owner-side Supabase Admin cleanup (no `service_role` key is stored in the Worker or browser). Live authenticated multi-account checks across Phases 2.3–7 and preview redeploy await owner review.

## Phase 7.2 — Installable PWA & Opt-In Read-Only Offline Itineraries (28 December 2026)

- **Prior Phase 7 verification:** Commit `504708d` passed GitHub Actions run **`52262460911`** (`database` `161619454267`, `verify` `161619454676`, **170 pgTAP assertions**). `20261228000000_privacy_and_account_lifecycle.sql` applied and RPC grants verified (`anon_exec=false`, `auth_exec=true`) strictly on `kinspace-dev` (`shrmhiyvmlifzfldlbnv`); `kinspace-preview` (`uverrrpbkxytibhkyusl`) remains untouched on 9 migrations.
- **Implemented:**
  - Installable web app manifest (`frontend/public/manifest.webmanifest`, `512x512` `any`/`maskable` PNG icon + SVG favicon, `start_url: "/hub"`, `display: "standalone"`) and mobile meta tags in `index.html`.
  - Hardened static-shell service worker (`frontend/public/sw.js`, registered in production builds only, `no-cache` headers in `frontend/public/_headers` for `/sw.js` and `/manifest.webmanifest`): network-first HTML navigation, cache-first immutable assets, deletes outdated `kinspace-shell-*` caches, and refuses `/api/*`, cross-origin/Supabase, `/auth/callback`, non-GET, and `Authorization` requests.
  - Opt-in, user-scoped, read-only offline trip itinerary storage (`frontend/lib/offline-itinerary.ts`) with runtime field allowlisting (route, days, stops only — strips budgets, expenses, chat, personal items, IOUs, and tokens).
  - Save/Remove offline controls and read-only fallback inside `TravelPanel.tsx` (auto-refreshes when online, deletes copy immediately on `401/403/404` server denial, auto-retries when back online).
  - `NetworkStatusBanner.tsx` inside `AppShell.tsx` for persistent offline notice and transient connection-restored confirmation.
  - Immediate `clearAllOfflineItineraries()` on logout, account switching (`AuthProvider.tsx`), and account deactivation (`AccountSettingsPage.tsx`); optional `Install Kinspace app` action shown when `beforeinstallprompt` fires.
- **Honest limitations:** Real mobile home-screen install testing (Android Chrome / iOS Safari) and two-account offline/revocation manual checks remain pending. Do not redeploy `kinspace-preview` until approved.

## Final Pre-Release Product Audit (28 December 2026)

- **Prior CI confirmed:** `b7578b9` passed GitHub Actions **Foundation CI** run [`52272615665`](https://github.com/vamshireddy-15/kinspace/actions/runs/52272615665) (`verify` `161653071559`, `database` `161653072060` — **170 pgTAP assertions**). `kinspace-dev` confirmed in sync on all 10/10 migrations; `kinspace-preview` verified live read-only on `https://kinspace-preview.vamshireddy1512.workers.dev` (9 migrations, `/api/health` `200`, `/api/me` `401`, `/api/unknown` `404`, `/auth/callback` `no-store`, `nosniff`/`DENY`/`no-referrer`).
- **Fixes & optimizations applied:**
  - Updated two outdated FAQ answers in `frontend/features/marketing/Landing.tsx` (and corresponding E2E assertion in `others/tests/e2e/landing.spec.ts`).
  - Removed unused legacy `Account` export (containing outdated export/deletion copy) and fixed unguarded `sessionStorage` catch fallback in `frontend/features/auth/AuthPages.tsx`.
  - Wrapped `sessionStorage.removeItem` safely after account deactivation in `frontend/features/account/AccountSettingsPage.tsx`.
  - Added `.is('deleted_at', null)` guard on `PATCH /api/me` in `backend/routes/identity.ts` (zero extra round-trips).
  - Updated `frontend/features/legal/LegalPages.tsx` (`/privacy`) to accurately document opt-in offline trip itineraries and service-worker exclusions, and updated stale Section 6 in `others/docs/DEPLOYMENT.md`.
  - Added `react-vendor` code-splitting group in `vite.config.ts`: eliminated Vite's 500 kB chunk warning (`index` `500.85 kB` → **`119.84 kB` / `36.09 kB` gzip**, `react-vendor` `310.33 kB` / `97.86 kB` gzip, built in `728ms`).
- **Verified checks:** `format:check`, `lint`, `typecheck`, Vitest **17/17 files (76/76 tests)**, `build` (zero warnings), Playwright `test:e2e:local` **40/40 passed**. Recursive scan found zero `service_role`, `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `console.log(`, or `grant ... to anon` entries.
- **Release status:** **Not yet marked public-production ready.** Live multi-account Google OAuth verification (workspace roles, financial flows, guest claiming, private Realtime chat + removal rotation, personal expense isolation, account reauth/deletion), physical mobile PWA install/offline tests, and approved `kinspace-preview` migration (`20261228000000`) + redeploy remain open acceptance items.

### Pre-Release Security Hardening & Hub Polish (28 December 2026)

- **Prior CI confirmed:** `7329d8f` passed GitHub Actions **Foundation CI** run [`52333285923`](https://github.com/vamshireddy-15/kinspace/actions/runs/52333285923) (`verify` `161857559873`, `database` `161857560491`).
- **Fixes applied:**
  - `supabase/migrations/20261228010000_audit_hardening.sql`: re-checks `confirmed + amount <= principal_minor` inside `respond_iou_repayment` under the `FOR UPDATE` lock on `public.ious` (fixes double-pending IOU overpayment bug), adds `private.assert_active_account(p_uid)` blocking deactivated profiles (`deleted_at is not null`) from `create_workspace`, `redeem_workspace_invitation`, `accept_guest_claim`, `create_iou_request`, and `claim_and_accept_iou`, and tightens `profiles_update_self` RLS with `deleted_at is null`.
  - `supabase/tests/database/audit_hardening.test.sql`: 8 new pgTAP assertions covering the double-pending overpayment rejection and deactivated-account DB guards (**178 total pgTAP assertions** once pushed to CI).
  - Dashboard usability: instant workspace search in `frontend/features/workspaces/Hub.tsx` (appears when 2+ spaces match the active/archived filter) and loading state on Refresh in `frontend/features/dashboard/ActivityPage.tsx`.
- **Verified locally:** `format:check`, `lint`, `typecheck`, Vitest **17/17 files (76/76 tests)**, `build` (**932ms**, zero warnings), Playwright `test:e2e:local` **40/40 passed (45.9s)**.
- **Preview deploy gate:** Push to `main`, confirm green CI (178 pgTAP), then apply `20261228000000` + `20261228010000` to `kinspace-dev` and (with owner approval) `kinspace-preview`, followed by Cloudflare preview deployment (`unset CLOUDFLARE_ENV` before `wrangler deploy --config dist/kinspace/wrangler.json`).

### Updated Preview Deployment Verified (28 December 2026)

- **CI confirmed:** `73e3c01` passed **Foundation CI** run [`52335662563`](https://github.com/vamshireddy-15/kinspace/actions/runs/52335662563) (`database` `161865697894`, `verify` `161865698629` — **178 pgTAP assertions**).
- **`kinspace-dev` & `kinspace-preview` synced:** Both projects now carry all **11/11 migrations** (`20261226000000` → `20261228010000`). Pre-migration backup & rollback SQL saved in ignored `.local/`. Preview data preserved (`profiles=4`, `workspaces=1`, `members=2`, `messages=1`), `34/34` RLS enabled, `0` anon-readable, Auth `google=True, email=False`.
- **Deployed Worker:** `https://kinspace-preview.vamshireddy1512.workers.dev` (Version ID **`1da0efda-1844-4bfd-9bc4-65c7774623ca`**; rollback `ab12ea06-5694-43ef-9312-5948e0de68cd`). All live HTTPS, API (`401`/`404`/`200`), anon REST (`401`), PWA manifest/SW (`no-cache`), desktop & mobile Playwright checks passed (see `others/docs/DEPLOYMENT.md` Section 8).
- **Release status:** **Not yet marked production-ready** pending owner-executed multi-account Google OAuth tests and physical Android/iOS PWA install & offline itinerary verification.

## Email/password sign-in (owner-requested extension)

- Local implementation: Google and email provider availability, password sign-in, signup confirmation, PKCE password reset, verified-email middleware, updated account and privacy copy.
- Local verification: strict typecheck, lint, Prettier, 78 unit/integration tests and production/preview builds passed. Static preview browser smoke with synthetic Auth responses passed at 1440px and 390px in light and dark themes (Google stays enabled, password visibility, rejected email login, registration password minimum and recovery request). Full Playwright suite was not rerun because local Worker startup failed. No live email was sent.
- Pending: hosted development provider/SMTP configuration, real confirmation/recovery/identity-linking acceptance and public rollout. Keep preview email disabled until the compatible Worker and frontend are deployed and SMTP is configured. Existing release evidence above is historical.

### Compact sign-in layout (30 December 2026)

- Moved Sign in and Create an account above the email form, placed Forgot password beside the password field, and reduced sign-in-only vertical spacing while retaining accessible control sizes.
- Targeted formatting/lint, typecheck and preview build passed. Static browser checks with synthetic auth responses passed at 1366×768, 390×844 and 320×568 in both themes. Account choices are visible without scrolling; very short screens may still scroll to the bottom of the form.
- Updated browser regression assertions. All 78 local Vitest tests passed. Deployed the verified preview build to `kinspace-preview` (version `b7b9e513-6172-4b57-acd9-eaecf161e4e3`); the custom domain `https://kinspace.vamshireddy.tech/sign-in` serves the new build (HTTP 200), `/api/health` returns 200 and signed-out `/api/me` returns 401. Live Chromium navigation was blocked by the execution environment; real email delivery and full Worker-backed E2E remain unverified for this change. No database changes. Commit pending because the execution environment cannot write `.git/index.lock`.

### UI interaction refinement (30 December 2026)

- Added native branded desktop cursors, direct feature-card demo links, current-section navigation indication, footer return-to-top, and an AppShell quick-navigation search dialog with a keyboard shortcut.
- Added landing and UI-kit E2E regression cases. Formatting, lint, typecheck, all 78 Vitest tests, and the preview build passed. Static Chromium smoke checks passed at 1366x768, 390x844, and 320x568: matching feature demos, section navigation, return-to-top, desktop/touch cursor behavior, quick navigation and keyboard focus, theme switching, and no horizontal overflow. Full Worker-backed E2E remains unverified because local Worker startup failed. Release target: the existing kinspace-preview Worker and custom domain. No database changes.

### Authenticated hub redesign

- Implemented the responsive live-data bento overview in `frontend/features/dashboard/HubOverview.tsx` and `hub-overview.css`, including caller-specific actions, per-space net balances, real current-month bill progress, private IOU counts, trip plans, group updates, and loading/unavailable states. Added refresh and a jump to space cards.
- Added an active-workspace quick-action selector and an expense-form deep link; archived workspaces remain read-only, and no writes occur simply by opening the form. Existing API contracts, database schema, split math and access policies remain unchanged. Centered mobile bottom-navigation labels.
- Verification: formatting, lint and strict typecheck passed; Vitest **80/80** tests across 18 files passed, including exact bounded integer-paise progress and caller action routing. Preview build passed. Static Chromium audit of the actual built application with isolated synthetic session/API responses passed at 1440x900, 390x844 and 320x568 in light and dark themes: separate balances, bill progress, quick actions, initial expense form/cancel URL cleanup, archived denial of form, refresh/unavailable/empty states, workspace jump and no overflow or page errors. No live accounts or server data were used.
- The local Worker-backed E2E environment was not available (prior startup failed); real authenticated two-account acceptance remains pending. Owner approved publishing and deployment on 31 December 2026. No database changes.

### Root repository organization

- Grouped HTML, Vite, and client TypeScript inside frontend; Worker and backend TypeScript inside backend; test, formatting, environment template and skill configuration inside others/config. Kept six tracked root files and preserved the Supabase CLI location and ignored local environment values. Root npm scripts explicitly select their configs. TypeScript, formatting and preview build passed; generated Worker targets kinspace-preview, and only the preview database reference is present in the client bundle. Playwright discovers all 46 browser tests with the relocated configuration. Vitest local run returned 25 passing tests across 7 files and 11 Cloudflare pool-startup timeouts; the complete suite is not verified. Full browser execution and CI remain pending. No deployment or database change.

### Default photography refresh (1 January 2027)

- Replaced the generated default photography with locally hosted, licensed Pexels photographs: candid kitchen and cafe scenes, real Goa and Puducherry locations, neutral household and travel cover photos, and a portrait-format sign-in image. The 11 optimized WebP assets total 1,043,576 bytes; attribution and original links are in `frontend/public/images/CREDITS.md`. The preceding assets, credits and README landing screenshots are preserved in `.local/photo-stock/previous-generated/` (Git-ignored).
- Centralized default workspace cover selection, adjusted accessible image descriptions and collage captions, refreshed README landing screenshots, and advanced the static shell cache version so old generated photos do not persist after update. No auth, database, financial logic, or user-provided content changed.
- Targeted formatting/lint, strict typecheck and preview build passed. Isolated Chromium smoke verified the actual built frontend at 1440x900 and 390x844, with light/dark landing, sign-in photo, UI-kit covers, hub cards and both workspace banners using synthetic API fixtures. All photos decoded; no horizontal overflow, external photo requests or page errors were observed. Full Worker-backed E2E and deployment remain pending.
- Proposed next feature (requires approval): profile photo and profile customization, role-authorized custom workspace covers, and a members-only trip photo gallery with validated uploads, private object storage, deletion, quota limits and access revocation tests. Defaults remain available as fallbacks.

### Profile customization (local review, not deployed)

- Account settings supports an optional private photo, a 160-character private bio,
  and five fallback avatar colors. Photos are centre-cropped to a 512px square
  and compressed to WebP in the browser; only one image is stored per user.
- `GET /api/me/avatar`, `PUT /api/me/avatar`, and `DELETE /api/me/avatar` require
  a verified active profile. PUT accepts binary WebP, maximum 350,000 bytes;
  GET returns an image or 404. The browser never uses public or signed URLs.
- `profile-avatars` is a private Supabase Storage bucket. RLS restricts operations
  to the active caller's exact `<user-id>/avatar.webp` path. No service-role key.
- JSON export includes bio and color; download the image from Account settings.
  Account deactivation requires removing the image first and clears bio/color.
- Manual checks: save, reload, replace, download and remove; verify two users
  cannot see or change each other's images; verify deactivation with photo present.
- Local verification: formatting, lint, strict TypeScript, 88 Vitest tests, and preview build passed. Build target and preview/dev database isolation verified.
- Pending: migration replay/pgTAP CI and real Storage API/browser tests on
  development before preview rollout. No shared member photos or travel gallery yet.

### Workspace appearance (local implementation, not deployed)

- Workspace Settings adds a custom cover preview, upload, replace, removal and five
  accent colors. Existing name and description controls and default photos remain.
  Covers are center-cropped to 1440 x 960 WebP in the browser (750,000-byte maximum).
- Active owners/admins of active spaces can make changes; current registered members
  can read covers, including in archived spaces. Guest labels have no access.
  The hub cards and workspace banner fall back to the default photo without a cover.
- The forward migration and 16 pgTAP assertions are prepared. Real Storage operations,
  cross-account permissions and revocation, and migration replay must pass before
  deployment. Other members refresh their page to see new covers; no photo gallery yet.

### Private trip photo gallery (locally implemented, not deployed)

- A `Photos` tab within Travel contains a private album, upload preview, full-image viewer,
  date labels, removal confirmation and refresh. Uploads preserve aspect ratio and are
  browser-compressed WebP, maximum 1600px on the longer side and 500,000 bytes.
- Up to 12 photos per trip (at most 6 MB of current photo objects). Fixed slots enforce
  capacity at the Storage path level; uploads never upsert. Current registered members
  can view and upload; only the uploader or an owner/admin can delete. Archived albums
  are read-only. Other members refresh to see changes.
- Local formatting, lint, strict TypeScript, preview build and all 100 Vitest tests (22 files)
  passed, including the workspace appearance and new gallery integration tests. Added
  19 pgTAP assertions. Isolated Chromium smoke of the built app using synthetic responses
  passed at 1440px light and 390px dark: upload, thumbnail and full-image preview, cancel
  removal, remove, archived read-only, no page errors or horizontal overflow. Hosted
  migration replay, direct Storage
  access/permission tests (including removal and signed-URL denial), real multi-account
  and responsive browser acceptance remain deployment prerequisites. Browser re-encoding
  strips image metadata; the Worker checks the bounded WebP container, not a full decoder.
  No caption/location fields, sharing links, external services or offline gallery storage.
- Added signed-out gallery endpoint assertions to Playwright; the targeted Worker-backed
  E2E run could not start because the Cloudflare dev server terminated with `ECONNRESET`.
