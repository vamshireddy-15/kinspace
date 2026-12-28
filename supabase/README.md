# supabase/

PostgreSQL schema migrations, Row-Level Security (RLS) policies, transactional RPCs, and pgTAP database tests.

- **`migrations/`** — 11 ordered SQL migrations (`20261226000000` → `20261228010000`). **Never edit an already-applied migration**; add a new timestamped migration instead.
- **`tests/database/`** — 10 pgTAP test files (**178 assertions**) covering RLS isolation, exact paise ledger invariants, guest claiming, Realtime channel rotation, account deactivation, and IOU overpayment prevention. Runs automatically in GitHub Actions against a disposable PostgreSQL container.
- **`config.jsonc`** — Local Supabase CLI configuration (email/phone/anonymous auth disabled, explicit grants required).
- **`.temp/`** — Ignored local CLI link state (points to `kinspace-dev`, never `kinspace-preview`).

Never commit database passwords, service-role keys, or backups inside `supabase/`.
