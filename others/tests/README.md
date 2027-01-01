# others/tests/

Automated test suites covering logic, APIs, and browsers (database pgTAP tests live in `supabase/tests/database/`).

- **`unit/`** — Vitest unit tests for exact paise math, reminders, env validation, auth config, workspace helpers, and offline itinerary privacy/isolation.
- **`integration/`** — Vitest tests driving `backend/index.ts` directly against synthetic mocked Supabase upstream responses (no real credentials or live DB calls).
- **`e2e/`** — Playwright Chromium tests across Desktop (`1280×720`) and Pixel 7 mobile viewports (`foundation`, `landing`, `auth`, `ui-kit`, `workspaces`, `money-ious`).

On Windows, run `npm.cmd run test:e2e:local` with `npm.cmd run dev` running in a separate terminal (see root `README.md`).

Test-runner configuration lives in [others/config/](../config/). Run the root npm scripts so the correct configuration is selected.
