# Local development

This guide runs the frontend and Cloudflare Worker together without requiring Docker on the developer machine.

## 1. Start Kinspace

Install Node.js 24.24.0 or a compatible 24.x version and npm 11, as specified in [package.json](../../package.json).

```bash
npm ci --ignore-scripts
npm run dev
```

Visit http://127.0.0.1:5173. The homepage, public walkthrough and UI foundation pages can be explored without Supabase credentials.

## 2. Enable local authentication (optional)

For authenticated workflows, use a separate development Supabase project. Review and apply the [versioned migrations](../../supabase/migrations/) only after the database CI job passes and the owner approves the target. Never reset a hosted database.

Create these ignored files in the locations shown with values from the development project:

**`.env.local`** (browser-safe configuration)

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<development-publishable-key>
VITE_APP_ORIGIN=http://127.0.0.1:5173
```

**`backend/.dev.vars`** (Worker runtime)

```dotenv
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<development-publishable-key>
```

Configure the exact Supabase app callback `http://127.0.0.1:5173/auth/callback`. If using Google, follow the Supabase provider callback settings. If using email/password, enable confirmation and configure an approved SMTP provider. Keep OAuth secrets, SMTP keys and database passwords in secure provider settings, not in these files or Git.

The [deployment guide](DEPLOYMENT.md) records the project's environment setup and historical verification. The [authentication preparation notes](AUTH_PREPARATION.md) describe the original Google-only plan, not the current full sign-in implementation.

## 3. Run checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
npx --no-install playwright install chromium
npm run test:e2e
```

GitHub Actions verifies migrations and pgTAP security tests against a disposable local database on its runner.

## Windows notes

Use `npm.cmd` and `npx.cmd` if PowerShell blocks script execution. When using a portable Node runtime, add its install directory to the session PATH before running npm:

```powershell
$runtime = 'C:\path\to\node-v24.24.0-win-x64'
$env:Path = "$runtime;$env:Path"
node --version
npm.cmd run dev
```

If Worker shutdown causes a Playwright teardown issue, keep the dev server running in one terminal, then run `npm.cmd run test:e2e:local` in another.

[Project overview](../../README.md) · [Codebase guide](CODEBASE_GUIDE.md)
