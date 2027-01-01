# Other project files

Everything that supports the frontend and backend without mixing it into feature code.

| Folder | Purpose |
| --- | --- |
| [config/](config/) | Testing, linting, formatting, environment template and skill lockfile |
| [shared/](shared/README.md) | Validation schemas and exact financial calculations |
| [tests/](tests/README.md) | Unit, API integration and browser tests |
| [docs/](docs/README.md) | Engineering guides, project history and screenshots |
| [design-system/](design-system/kinspace/MASTER.md) | Design specifications and original brand artwork |

## Required root files

Six tracked files remain at the root for straightforward setup, dependency management and Git/agent discovery.

| File | Purpose |
| --- | --- |
| [README.md](../README.md) | Project introduction |
| [package.json](../package.json) | npm scripts and dependencies |
| [package-lock.json](../package-lock.json) | Exact dependency versions |
| [.npmrc](../.npmrc) | Strict engines and exact version preferences |
| [.gitignore](../.gitignore) | Exclude private and generated files |
| [AGENTS.md](../AGENTS.md) | Project-specific coding-agent rules |

## Where configuration lives

| Area | Location |
| --- | --- |
| Vite and HTML entry | [frontend/vite.config.ts](../frontend/vite.config.ts), [frontend/index.html](../frontend/index.html) |
| Cloudflare Worker | [backend/wrangler.jsonc](../backend/wrangler.jsonc) |
| TypeScript | [frontend/tsconfig.json](../frontend/tsconfig.json), [backend/tsconfig.json](../backend/tsconfig.json), [others/tsconfig.json](tsconfig.json), [solution config](config/tsconfig.json) |
| Vitest and Playwright | [config/vitest.config.ts](config/vitest.config.ts), [config/playwright.config.ts](config/playwright.config.ts), [local browser configuration](config/playwright.local.config.ts) |
| ESLint and Prettier | [config/eslint.config.js](config/eslint.config.js), [config/.prettierrc.json](config/.prettierrc.json), [config/.prettierignore](config/.prettierignore) |
| Environment template | [config/.env.example](config/.env.example) |
| CI and editor settings | [.github/](../.github/), [.vscode/settings.json](../.vscode/settings.json) |
| Database | [supabase/](../supabase/README.md) remains at root for CLI compatibility and to preserve the linked development environment |
| Agent resources | [config/skills-lock.json](config/skills-lock.json), [agent guides](docs/agents/README.md) |

Run the root npm scripts rather than invoking tools without a config path. Browser environment files stay at the repository root (ignored), and Worker local bindings live at `backend/.dev.vars` (ignored). Never publish local credentials, generated builds, backups or real user records.
