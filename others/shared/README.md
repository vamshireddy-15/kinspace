# others/shared/

Runtime-neutral TypeScript imported by **both** `frontend/` and `backend/`. Never import browser-only APIs, Worker bindings, or secrets here.

- **`financial/money.ts`** — Exact integer-paise (`bigint`) parsing, formatting, deterministic splits (`equal`, `exact`, `percentage`, `shares`), net balances, simplified settlement suggestions, and billing-period summaries.
- **`financial/reminders.ts`** — Due-date classification and user-initiated Copy / WhatsApp reminder message builders.
- **`schemas/`** — Zod 4 request/response validation schemas grouped by feature (`identity`, `workspaces`, `money`, `living`, `travel`, `communication`, `dashboard`, `ious`, `health`).
