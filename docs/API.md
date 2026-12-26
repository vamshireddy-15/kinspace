# API contract plan
Routes below are proposed patterns, not implemented endpoints or frozen OpenAPI. All private operations verify user and membership or IOU participant; server and DB enforce authorization. Use JSON envelopes consistently (data, optional pagination/meta; error with stable code, safe message, field errors, request ID). 400/422 invalid input, 401 missing/invalid token, 403/404 safe unauthorized/no enumeration, 409 conflict, 429 limits. No sensitive error details. ISO dates/times, UUID strings, money integers as decimal strings with currency. Validate request/response via Zod shared schemas and OpenAPI; pagination cursor for timeline/chat, filter/sort allowlists. Version and idempotency key on sensitive operations. No GET mutations.

## Routes (grouped)
| Domain | Candidate endpoints under /api |
| --- | --- |
| Health | GET /health (no secrets) |
| Profile | GET/PATCH /me; export and deletion request; auth via Supabase |
| Hub | GET /workspaces; GET /activity; GET /notifications; acknowledge notifications |
| Workspaces | POST /workspaces; GET/PATCH /workspaces/:id; archive/unarchive if permitted; member list/invite/leave/remove/role/transfer actions; join via authenticated token or code |
| Expenses | /workspaces/:id/expenses list/create/detail; revision proposals, approvals, reversals, comments, receipts; /balances, /settlement-suggestions |
| Settlements | /workspaces/:id/settlements list/create/detail; /confirm, /reject, /cancel, reversal request/approval |
| Disputes | /workspaces/:id/disputes create/read/respond/resolve |
| IOUs | /ious list/create/request/invitations; GET /ious/:id, accept/reject/cancel, revisions/approvals, repayments list/create/confirm/reject, dispute/resolution |
| Bills | /workspaces/:id/bills and /bill-templates; allocation, provider payment, reminder, linked expense, history |
| Chores | /workspaces/:id/chores and /chore-templates, assign/complete/rotation |
| Groceries | /workspaces/:id/grocery-lists, item actions, purchases/convert expense |
| Maintenance | /workspaces/:id/maintenance, assign/status/comments/cost conversion |
| Travel | /workspaces/:id/places, /availability, /itinerary/days/items/reorder, /budget, /personal-expenses, /booking-options, /bookings, /checklists, /summary |
| Collaboration | /workspaces/:id/messages, /announcements, /polls with /vote and /finalize |
| Attachments | create authorized upload metadata, finalize, read/delete with scope checks |
| Analytics | /workspaces/:id/insights, /exports; IOU export exclusively for participant |

## Important action contracts
- Add expense input: amount_minor, currency, payer entries, selected member splits/method, occurred_on/category/description and optional uploaded receipt; compute server-side; membership, sums, idempotency verified transactionally. Caller receives newly effective revision, not a fabricated balance.
- Record settlement input: sender/recipient membership, amount, method, date/proof optional; only authorized sender records, only recipient can confirm, status transition once. Pending omitted from confirmed balances.
- IOU request: direction, peer authenticated invite or verified known account, principal_minor, currency, optional due/reason. Peer accepts; actor cannot impersonate counterpart; status transition, participant-scoped notifications. Repayment recipient confirms. Record counts and totals for only participant.
- Poll finalization: authorized organizer, selected option/source result snapshot and rationale; votes unique according to rule and deadline. No automatic outcome.
- Provider search: validate quota/terms, rate-limit/cache only as permitted, show source/estimated vs confirmed facts; return manual fallback on failure.

## Implemented Phase 2.2 identity API

- `GET /api/me`: verify Google access token, return own profile or safe 404, no write.
- `POST /api/me`: verify Google identity, insert own profile if absent, ignore duplicate primary key, read own row; response `{ data: { id, display_name, created_at }, created: boolean }`. No client supplied identity trusted.
- `PATCH /api/me`: verify identity, JSON body `{ display_name: string }` trimmed 1–60 characters, reject extra keys, update own label only, return same envelope with created false.
- Unauthenticated 401, authenticated non-Google/anonymous 403, invalid input 400, missing profile 404, upstream unavailable 503. No-store and no-referrer. Existing pgTAP RLS protections remain unchanged.
