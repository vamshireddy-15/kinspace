# Kinspace Antigravity handoff

Date: 26 December 2026
Owner: Vamshi

## Open the existing workspace

Open C:\Users\shriy\Desktop\kinspace in the Antigravity IDE (local workspace, not a new repository or cloud clone). The existing AGENTS.md is the project-wide instruction file. Antigravity discovers it and project-local skills under .agents/skills. Read the approved docs and design system before changes.

Select the portable Node runtime in each new PowerShell terminal:

```powershell
Set-Location "$HOME\Desktop\kinspace"
$runtime = 'C:\Users\shriy\Documents\Codex\2026-12-25\new-chat-3\work\runtime\node-v24.24.0-win-x64'
$env:Path = "$runtime;$env:Path"
node --version
npm.cmd --version
git status -sb
```

Expected Node v24.24.0, npm 11.21.3. Dependencies and Chromium were installed already. Check installed versions first. If node_modules is missing, use npm.cmd ci --ignore-scripts and reinstall Playwright Chromium per README. Do not install Docker or upgrade dependencies without need.

## Current state and limits

- Phase 1.1, 1.2 and 2.1 approved. Preserve the accepted brand, typography, lifestyle imagery, responsive layout, light/dark theme and component kit in others/design-system/kinspace/MASTER.md.
- Local Phase 2.2 Google OAuth code exists, but has not been accepted or pushed. The user is considering built-in Supabase email/password auth instead; ask them to decide before changing the provider or implementation. Google remains disabled as of last verification. Do not enable email, configure SMTP, create OAuth clients or alter hosted settings without owner approval.
- Hosted free development project kinspace-dev is linked; known profile migration 20261226000000 applied and migration history matched. Supabase uses the existing ignored .env.local and .dev.vars. Never print their contents, request secret keys in chat, use service-role bypass, share session tokens, or commit credentials.
- Current local Git HEAD 457bae6; prior approved documentation/CI pushes occurred via GitHub connector through 99b7c0f on main. Local worktree contains existing edits and untracked Phase 2.2 files; do not clone over, reset, restore, stash, force-push, auto-merge or discard them. Reconcile Git metadata carefully once owner consents. No commit, push, deployment or unrelated feature work without approval.
- Last actual local checks: format/lint/typecheck/build passed; Vitest 18/18; Playwright 24/24 (desktop/mobile, plus 320/768/1024 viewport, both themes, keyboard and contrast); previous unchanged profile pgTAP CI 12/12. Synthetic upstream tests are not genuine OAuth. Actual local Worker rejected unauthenticated requests (401), but returned 503 from token verification against hosted Auth in the agent-run runtime; direct Node SDK returned 403 bad_jwt for a deliberate invalid token. Diagnose in ordinary developer terminal without weakening validation. Real login, session restore, logout, two-account RLS and direct dashboard settings still need verification.
- No workspace administration or financial workflows should be started.

## Skills in Antigravity

UI/UX Pro Max already exists at .agents/skills/ui-ux-pro-max/SKILL.md. Use the Customizations panel to confirm discovery and read it before UI work. The project read-only skill folder prevented installing separate vendor skills in the previous agent. Inspect these official source repositories and review the exact skills before installing, project scope only. These are optional installation commands to run in an owner-controlled terminal after review, not requirements to download every skill. Do not install MCP servers or configure credentials merely for the skill.

```powershell
npx.cmd skills add supabase/agent-skills --list
npx.cmd skills add cloudflare/skills --list
npx.cmd skills add vercel-labs/agent-skills --list
# After reviewing names and contents:
npx.cmd skills add supabase/agent-skills --skill supabase --skill supabase-postgres-best-practices --agent antigravity
npx.cmd skills add cloudflare/skills --skill workers-best-practices --agent antigravity
npx.cmd skills add vercel-labs/agent-skills --skill react-best-practices --agent antigravity
```

Check current CLI help and the list from each upstream before installation, because names can change. Review the security prompts. Use existing skill if already installed; do not reinstall UI/UX Pro Max. Restart or refresh Antigravity if needed and confirm discovery in the agent Customizations menu. For additional web design guidance, select the relevant published Vercel skill if present. Playwright is already a project dependency.

Official Antigravity references: https://antigravity.google/docs/skills/ and https://antigravity.google/docs/rules/. Project skill list: others/docs/agents/AI_WORKFLOW.md.

## Reproduce checks

Ordinary PowerShell (portable Node selected above):

```powershell
npm.cmd run format:check
npm.cmd run lint
npm.cmd run test
npm.cmd run build
npm.cmd run dev
```

Use a separate terminal at this same project root for npm.cmd run test:e2e:local. First terminal must remain open. Local app URL http://127.0.0.1:5173/sign-in. Use exact local host and port for callback. Stop the dev server with Ctrl+C. The CI database job runs disposable Supabase on GitHub Actions; no local Docker requirement. Never use a hosted reset or run synthetic SQL fixtures on hosted data.

## Prompt to continue in Antigravity

Read AGENTS.md, README.md, others/docs/TASKS.md, others/docs/DECISIONS.md, others/docs/AUTH_PREPARATION.md, others/docs/ARCHITECTURE.md, others/docs/SECURITY.md, others/docs/API.md, others/docs/agents/AI_WORKFLOW.md, others/docs/PRD.md, others/docs/DATABASE.md, others/docs/DESIGN_SYSTEM.md, others/design-system/kinspace/MASTER.md and this handoff first. Inspect Git status and existing code. Do not overwrite the dirty worktree. Confirm the correct local runtime and installed skills.

I am continuing Kinspace Phase 2.2. First confirm whether I want Supabase native email/password or Google OAuth. Review the existing locally implemented auth module and reuse its safe profile bootstrap, verified bearer API, session handling, protected routes and skippable onboarding. If email/password is selected, update the provider-specific gating and server verification to match the approved provider, provide signup with email verification, login, password reset, safe callback, logout and user-friendly errors; use Supabase Auth instead of custom password storage. Confirm current SMTP limitations and ask before configuring a provider, changing hosted settings or handling credentials. Preserve RLS, platform-managed password handling, no secrets in code, approved UI and free-tier strategy. Use the installed UI/UX Pro Max and reviewed vendor skills. Run actual tests, distinguish mock tests from real login, capture responsive screenshots, document evidence and remaining limitations. No workspace implementation, commit, push or deployment without my approval. Stop at the Phase 2.2 acceptance gate.
