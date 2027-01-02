# Kinspace — standing coding-agent instructions
Read README.md, others/docs/DECISIONS.md and others/docs/TASKS.md first; read PRD, architecture, database, API, security, design and AI workflow relevant to the approved task. These docs are the source of truth once accepted; do not silently override conflicts. User is a second-year CSE student building a real product and learning full-stack.

1. Work only on the user-approved phase and task. Inspect Git state first, preserve user changes and existing files, identify risks before editing. One lead assistant/file scope per task. No unrelated rewrite, mass dependency upgrades, destructive reset, unapproved branch merge, paid plan, account setup, or destructive production DB action. The owner authorizes routine commits, pushes to main and deployments to the existing Kinspace preview/custom domain after relevant checks pass; additive reviewed migrations must be tested in CI and development before preview application. Ask if unclear, if credentials require owner interaction, or if a release involves destructive or high-risk changes.
2. Keep approved React/TS/Vite/Tailwind/shadcn/Motion, Hono/Cloudflare, Supabase stack; justify any change and seek approval. Use npm lockfile and exact compatible versions; read official docs and relevant installed trusted skills. Do not install arbitrary software/scripts or enable external access without review.
3. Use domain modules and shared runtime-neutral validation/math. Strict TypeScript, accessible components, semantic tokens, clean functions, purposeful comments, no duplicate logic. Do not duplicate TanStack Query server state in Zustand; isolate query keys/user cache. UI should be original Gen Z editorial/functional; no fake data or success in live workflows. Test fixtures clearly synthetic.
4. Security: verify access token and current scope at Hono plus RLS/DB constraints, minimum privileges, same-workspace FK, narrow transactional functions, private storage/realtime, no secrets in source/logs/browser. Never use a privileged client for ordinary requests. IOUs only two participants; personal travel expenses owner-only, neither group admin nor other account can access. Never mix IOU/workspace/personals.
5. Money: integer paise and safe API serialization, exact deterministic splits/payers, immutable financial versions/approvals, pending settlement excluded until recipient confirms, idempotency/concurrency, no duplicate provider bill/grocery/repair expense. Record real external payments only. No direct payment feature. Preserve history. All critical rules enforced DB-side, not only frontend.
6. Migrations version-controlled, local synthetic data and pgTAP; no production changes without explicit approval. Private Realtime invalidation only, rotate channel on membership revocation, verify reconnect and old subscriptions. Secure failure/empty/loading/offline/reconnect states.
7. Run actual relevant build/typecheck/lint/unit/integration/database/E2E checks after changes; review diff, mobile and dark/light UX for UI work. Do not fabricate passing tests, deployment or skill usage. If unable to run, report why and remaining risk.
8. At handoff state: changes, exact commands/results, screenshots where useful, security/accessibility checks, limitations, documentation updates, next recommended step. Explain flows and tradeoffs clearly for a beginner. Finish the approved task and its routine release gates without repeatedly asking for permission; stop before starting a new feature or if tests, credentials, or a security-sensitive verification block the release.

## Project navigation
See [the project map](README.md#where-to-find-things) for frontend, backend, shared modules and assets. [Agent guides](others/docs/agents/) include the workflow and Antigravity handoff.

## Git workflow
Maintain a natural, professional Git history similar to that of an experienced developer:
- Commit only when a meaningful feature, improvement, or bug fix is complete, functional, and tested.
- Group related changes into a single logical commit, rather than committing every file or implementation step.
- Use short, specific, human-readable commit messages that explain the actual change.
- Avoid robotic messages containing phase numbers, task IDs, excessive technical descriptions, or long lists of files.
- Combine minor fixes, styling adjustments, and documentation updates with their related feature.
- Make substantial independent bug fixes separate commits.
- Push when a stable milestone is reached.
- Do not target a specific number of daily commits or artificially increase contribution activity.
- Preserve authentic authorship and existing Git history.
