# Other project files

Start with the [project README](../README.md). This folder collects everything that supports the frontend and backend without mixing it into their feature code.

| Folder | Purpose |
| --- | --- |
| [shared/](shared/README.md) | Validation schemas and exact financial calculations used by both frontend and backend. |
| [tests/](tests/README.md) | Unit, API integration, and browser tests. |
| [docs/](docs/README.md) | Codebase guide, architecture, API, database, security, deployment, planning and agent instructions. |
| [design-system/](design-system/kinspace/MASTER.md) | Design specifications and original brand artwork. |

## Required root files

These live at the repository root because tools discover them there. They are hidden in Antigravity / VS Code Explorer to reduce clutter, not deleted or moved. Follow these links or use Ctrl+O with the file path. To reveal the hidden files, open workspace settings (JSON) and adjust files.exclude.

| File or folder | Purpose |
| --- | --- |
| [supabase/](../supabase/README.md) | Database migrations, RLS policies, pgTAP tests and Supabase CLI settings. |
| [.github/workflows/ci.yml](../.github/workflows/ci.yml) | Automated CI verification. |
| [.vscode/settings.json](../.vscode/settings.json) | Explorer and search visibility. |
| [package.json](../package.json), [package-lock.json](../package-lock.json), [.npmrc](../.npmrc) | Dependencies, scripts and npm settings. |
| [vite.config.ts](../vite.config.ts), [index.html](../index.html), [wrangler.jsonc](../wrangler.jsonc) | App build, HTML entry, API and hosting. |
| [tsconfig.json](../tsconfig.json), [app](../tsconfig.app.json), [worker](../tsconfig.worker.json), [tools](../tsconfig.tools.json) | TypeScript settings. |
| [vitest.config.ts](../vitest.config.ts), [playwright.config.ts](../playwright.config.ts), [playwright.local.config.ts](../playwright.local.config.ts) | Test runner settings. |
| [eslint.config.js](../eslint.config.js), [.prettierrc.json](../.prettierrc.json), [.prettierignore](../.prettierignore) | Lint and formatting settings. |
| [.gitignore](../.gitignore), [.env.example](../.env.example) | Git exclusions and safe configuration template. |
| [AGENTS.md](../AGENTS.md), [skills-lock.json](../skills-lock.json), [agent guides](docs/agents/README.md) | Agent instructions and reviewed skill versions. |

Local-only environment files, installed dependencies, generated builds, screenshots, backups, and local skill copies also remain in their existing locations. Do not publish them or move secret configuration into public assets. To show everything in Explorer, temporarily change the workspace-level files.exclude settings.
