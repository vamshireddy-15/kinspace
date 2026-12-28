# AI assistant workflow
## Responsibilities
Codex: architect and primary engineering partner. Repo foundation, schema, migrations, auth, API, financial/IOU logic, security, tests and deployment (only when approved).
Antigravity: original design, UI/UX Pro Max, component tokens, responsive UI, feature interaction, animations and accessibility, consuming agreed others/shared/API contracts. No inventing backend behavior or fake success. Use mocked fixtures only for explicit prototypes/tests and label them.
GitHub Copilot: focused autocomplete, targeted small fixes, review, docs and tests; not an independent architecture authority. Read AGENTS and relevant docs.
Vamshi: product decisions, review, learning, credentials and service configuration approval. This planning chat produces prompts and reviews; development session edits repo. Never let agents edit the same files simultaneously. Feature branches and one responsible editor; review diff and merge only after owner approval. To parallelize, agree nonoverlapping file scopes and common API/schema before editing.

## Skills and verified upstream references
UI/UX Pro Max is present project-locally; the remaining skill installations are pending. Check current trusted upstream README, published version/contents, supported agent, permissions and scope; never run unreviewed scripts or arbitrary repositories. User installs tools on their Windows machine when needed. Prefer project-scoped skill files and inspect diffs. Don't enable unnecessary third-party access or MCP credentials; avoid duplicated installs if agents share .agents/skills. Restart agent if required, confirm discovery, read SKILL.md / referenced rules before work. Verification basis: upstream documentation reviewed 25 Dec 2026; rerun version/peer checks at actual setup.

| Skill or test tool | When | Source |
| --- | --- | --- |
| UI/UX Pro Max | When new page/design system, responsive/accessibility/visual audit | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill |
| Supabase + Postgres best practices | Before schema/RLS/functions/queries/storage/auth | https://github.com/supabase/agent-skills |
| Cloudflare skills | Worker-compatible API, bindings, free tier, cron and deployment | https://github.com/cloudflare/skills |
| Vercel React best practices | React rendering/fetching/performance | https://github.com/vercel-labs/agent-skills |
| Web design guidelines | UI/accessibility before delivery | https://github.com/vercel-labs/agent-skills |
| Playwright | Browser and E2E testing, not necessarily an agent skill | https://playwright.dev/docs/intro |

Candidate commands for future user-approved setup (do not run blindly; inspect exact installed version, use relevant agents, avoid overwriting shared instructions):
```powershell
node --version
npm --version
git --version
python --version
docker --version
npm view ui-ux-pro-max-cli version
# After inspection, install the approved version from the documented npm package:
# npm install -g ui-ux-pro-max-cli@<verified-version>
# From actual repo root, preview if the installed CLI supports dry-run:
# uipro init --ai codex --dry-run
# uipro init --ai codex
# uipro init --ai antigravity
# uipro init --ai copilot
# Supabase, exact skill selections according to upstream:
# npx skills add supabase/agent-skills --skill supabase
# npx skills add supabase/agent-skills --skill supabase-postgres-best-practices
# Verify current Vercel names via upstream list before using:
# npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices
# npx skills add vercel-labs/agent-skills --skill web-design-guidelines
# Cloudflare documents a Codex marketplace/plugin approach (verify supported CLI):
# codex plugin marketplace add cloudflare/skills
# codex plugin add cloudflare@cloudflare
# Playwright setup after scaffold and approved compatible dependency choices:
# npm init playwright@latest
```
The older `react-best-practices` command in the initial specification is not assumed current: upstream lists `vercel-react-best-practices`. If installing via an agent-native mechanism, follow its official instructions instead; verify supported plugin and skill names. These are examples, not authorization.
UI/UX Pro Max search uses Python 3; after installed, run design system search for "collaborative lifestyle app expressive bento", compare with DESIGN_SYSTEM and current project stack. Use --persist only after reviewing output and absolute output-dir; no --force unless user allows. Keep one reviewed master and targeted page overrides. React stack/UX targeted searches per skill; never blindly apply suggestions (e.g. introducing Next.js/GSAP) in conflict with approved stack.

## Prompt template (use one task at a time)
```text
Project: Kinspace. Read AGENTS.md, others/docs/DECISIONS.md, TASKS and all task-relevant docs; inspect repository state and applicable installed skills.
Phase and objective: [exact approved phase/task]
Scope: [deliverables and relevant files / owned areas]
Out of scope: [unapproved work, deploy, unrelated refactor]
Requirements: [user stories, expected behavior, contracts, privacy]
Acceptance: [specific tests and visual/error/security states]
Constraints: approved stack; no secret exposure, fake functionality, destructive changes, unauthorized installs/costs; no conflicting edits.
Before implementation: summarize plan, assumptions and blockers; ask for decisions if required. If approved in prompt and no blockers, implement only that task.
Verification: run relevant commands, report actual outputs, failures, skipped tests and limitations. Review diff. Explain data flow and main files in beginner-friendly language; update others/docs/task status appropriately.
Stop at phase gate, do not merge/deploy/start next phase without approval.
```

## Verification of skill usage
Record skill name/path, version or commit if discoverable, query/specific rule used, resulting design or technical choices and rejected incompatible suggestions. Confirm the skill is actually loaded; do not claim a run from README alone. Official docs before behavior changes: https://developers.cloudflare.com/workers/ ; https://supabase.com/docs ; https://vite.dev/guide/ ; https://hono.dev/docs/ ; https://ui.shadcn.com/docs ; https://motion.dev/docs ; https://www.geoapify.com/ ; https://www.w3.org/WAI/WCAG22/ .

## Phase 1.1 skill audit and project-only installation guidance (25 December 2026)

UI/UX Pro Max CLI `uipro.cmd --version` returned 2.15.0; its project-local `.agents/skills/ui-ux-pro-max/SKILL.md` and search script are present. A focused UX search completed. Supabase, Postgres, Cloudflare, Vercel React and web-design skills were not found in checked project/user skill paths. Playwright is a pinned dev dependency awaiting npm installation, not a verified agent skill.

Upstream sources rechecked: Supabase https://github.com/supabase/agent-skills, Cloudflare https://github.com/cloudflare/skills, Vercel https://github.com/vercel-labs/agent-skills, CLI options https://github.com/vercel-labs/skills/blob/main/docs/commands.md, Playwright https://playwright.dev/docs/browsers. The skills CLI offers project scope, explicit skill/agent selection and listing before installation. In ordinary PowerShell from the project root with portable Node selected, first review the upstream contents and the installer version, then use these commands only with user approval. Choose project scope, not global; do not bypass security review or configure MCP credentials.

```powershell
# Preview names without installing the skills
npx.cmd skills add supabase/agent-skills --list
npx.cmd skills add cloudflare/skills --list
npx.cmd skills add vercel-labs/agent-skills --list
# Install selected skills after review; choose project scope if prompted.
npx.cmd skills add supabase/agent-skills --skill supabase --skill supabase-postgres-best-practices --agent codex
npx.cmd skills add cloudflare/skills --skill frameworks-on-cloudflare --skill wrangler --skill workers-best-practices --agent codex
npx.cmd skills add vercel-labs/agent-skills --skill vercel-react-best-practices --skill web-design-guidelines --agent codex
npx.cmd skills list
```

Do not use a plugin that adds a remote Cloudflare MCP server for this local-only foundation. Playwright Chromium uses `$env:PLAYWRIGHT_BROWSERS_PATH = '0'` and `npx.cmd --no-install playwright install chromium` once the pinned dependencies exist. Restart the agent after skill installation and verify actual files/discovery; none of the commands above was executed in this blocked audit.
