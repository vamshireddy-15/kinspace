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

## Implemented Phase 2.3 workspace API (`/api/workspaces`)
All endpoints share `requireGoogleUser` (`backend/middleware/auth.ts`), use request-scoped user tokens (never `service_role`), and return `no-store`, `no-referrer`, `nosniff`.
- `GET /api/workspaces`: list caller's active & archived workspaces with role and active member count.
- `POST /api/workspaces`: create `household` or `trip` workspace atomically (caller becomes `owner`).
- `POST /api/workspaces/join`: redeem raw shareable link token or normalized 8-char Crockford-style join code (SHA-256 hashed in Worker via Web Crypto before calling `redeem_workspace_invitation`). Duplicate active membership → `409 ALREADY_MEMBER`; removed member → `403 MEMBER_REMOVED`; expired/revoked/invalid → `404 INVALID_INVITE`.
- `GET /api/workspaces/:id`: workspace detail + caller member ID + active member list (safe `404` for non-members).
- `PATCH /api/workspaces/:id`: owner/admin update `name`, `description`, `timezone`.
- `POST /api/workspaces/:id/archive` & `/restore`: owner-only status toggle (`archived` is read-only).
- `GET /api/workspaces/:id/invitations`: owner/admin list (never exposes `token_hash` or `code_hash`).
- `POST /api/workspaces/:id/invitations`: owner/admin generate CSPRNG link token & 8-char code, store SHA-256 digests only, return raw secrets once for copying.
- `DELETE /api/workspaces/:id/invitations/:inviteId`: owner/admin revoke invitation.
- `PATCH /api/workspaces/:id/members/:memberId`: owner sets `admin` or `member` (`owner` rejected by schema).
- `POST /api/workspaces/:id/transfer-ownership`: owner atomically transfers ownership (former owner becomes `admin`).
- `DELETE /api/workspaces/:id/members/:memberId`: owner removes admin/member; admin removes ordinary member only.
- `POST /api/workspaces/:id/leave`: non-owner leaves (`owner` blocked with `409 OWNER_MUST_TRANSFER`).

## Implemented Phase 3 money & private IOU APIs
All endpoints require Google auth (`requireGoogleUser`), serialize integer paise as decimal strings, never use `service_role`, and return `no-store`, `no-referrer`, `nosniff`.
- **Workspace money (`/api/workspaces/:id/...`):**
  - `GET /expenses`, `POST /expenses` (exact server-side split calculation + idempotency key)
  - `POST /expenses/:expenseId/revisions` (propose immutable correction), `POST /revisions/:revisionId/respond` (`approved` / `rejected`)
  - `GET /balances` (strictly derived from effective revisions + `confirmed` settlements only, plus deterministic suggestions)
  - `GET /settlements`, `POST /settlements`, `POST /settlements/:settlementId/respond` (`confirm` / `reject` recipient-only, `cancel` sender-only)
  - `POST /expenses/:expenseId/disputes`, `POST /disputes/:disputeId/resolve`
- **Standalone private 1-to-1 IOUs (`/api/ious`):**
  - `GET /` (strictly caller's own IOUs + derived confirmed/remaining paise + history)
  - `POST /` (create request with Web Crypto CSPRNG link token; stores SHA-256 hash only)
  - `POST /claim` (authenticated counterparty claims & accepts; rejects self-IOU)
  - `POST /:id/respond` (`cancel` creator / `reject` participant)
  - `POST /:id/repayments` (borrower records external repayment; prevents silent overpayment)
  - `POST /repayments/:repaymentId/respond` (`confirm` / `reject` lender-only; `cancel` borrower-only)

## Implemented Phase 3.5 guest participants, reminders & guest settlements
- `POST /api/workspaces/:id/guests`: active member adds guest participant (`display_name`, no email/login/invite; duplicate case-insensitive active name → `409 DUPLICATE_GUEST_NAME`).
- `PATCH /api/workspaces/:id/guests/:guestId`: creator/owner/admin renames guest without altering ID or financial history.
- `POST /api/workspaces/:id/guests/:guestId/archive` & `/restore`: owner/admin archives or restores guest preserving all historical splits and settlements.
- `POST /api/workspaces/:id/settlements/guest`: active member manually records full or partial repayment involving at least one guest (`status: 'recorded_manual'`, `entry_mode: 'guest_manual'`, immutable `created_by`). Refuses two registered members (`403 USE_BILATERAL_SETTLEMENT`).
- `POST /api/workspaces/:id/expenses` & `/revisions`: accept optional `due_on` (`YYYY-MM-DD`).
- Payment reminders are 100% client-side, user-initiated (`others/shared/financial/reminders.ts`): Copy, native `navigator.share`, and `https://wa.me/?text=...` click-to-chat (no phone numbers stored, no paid APIs, no auto-sending).

## Implemented Phase 4 Shared Living API (Household workspaces only)
- `GET /api/workspaces/:id/living`: parallel snapshot of bills, bill payments, chores, occurrences, groceries, and maintenance.
- `POST /api/workspaces/:id/bills` & `/bills/payments`: create recurring bill templates; record full/partial provider payments for a billing month with chosen payer, participants, and split method (`equal`, `exact`, `percentage`, `shares`), creating one linked shared expense (`bill:<key>`).
- `POST /api/workspaces/:id/chores` & `/chores/occurrences/:occId/complete`: rotating chore templates and completion advancing turn atomically.
- `POST /api/workspaces/:id/groceries`, `PATCH /groceries/:itemId`, `POST /groceries/convert`: shared grocery items and single-use batch conversion to expense with chosen payer, participants, and split method.
- `POST /api/workspaces/:id/maintenance`, `PATCH /maintenance/:reqId`, `POST /maintenance/:reqId/convert`: repair issues and single-use cost conversion to expense with chosen payer, participants, and split method.

## Implemented Phase 5 Group Travel API (Trip workspaces only)
- `GET /api/workspaces/:id/travel`: parallel snapshot of details, places + vote counts, itinerary days/items, scoped checklists, caller's own personal expenses, and derived `summary` (`shared_actual_minor` sums effective shared expenses only, excluding settlements and personal expenses).
- `PUT /api/workspaces/:id/travel/details`: owner/admin sets origin, destinations, dates, lifecycle, and INR total/category budgets.
- `POST /api/workspaces/:id/travel/places`, `POST /places/:placeId/vote`, `PATCH /places/:placeId/status`: suggestions (`http(s)` links only), atomic toggle voting, organizer-only final decision status (no automatic winner).
- `POST /api/workspaces/:id/travel/itinerary/days`, `POST /itinerary/items`, `PATCH /itinerary/items/:itemId`, `POST /itinerary/items/:itemId/reorder`: day-by-day schedule and atomic up/down ordering.
- `POST /api/workspaces/:id/travel/checklists`, `PATCH /checklists/:itemId`: group shared vs owner-only personal packing checklists.
- `POST /api/workspaces/:id/travel/personal-expenses`, `DELETE /personal-expenses/:expenseId`: strictly owner-only personal travel expenses (never visible to trip owners/admins).

## Implemented Phase 3.6 & 6/7 dashboard, activity & guest claiming API
- `GET /api/dashboard`: single parallel caller-scoped snapshot returning per-workspace derived balances (never merged across spaces or private IOUs), current-month unpaid/partial bills, open chores, upcoming/active trips, pending revision approvals, pending settlements awaiting caller confirmation, admin-scoped active invitations, due-dated shared expenses, and caller IOU counts.
- `POST /api/workspaces/:id/guests/:guestId/claim-link`: owner/admin generates single-use expiring `/claim-guest/:token` link (SHA-256 hash stored only).
- `POST /api/workspaces/claim-guest/preview`: authenticated claimant-only consent summary.
- `POST /api/workspaces/claim-guest/accept`: atomic transition from guest → registered member preserving UUID and historical balances (`409 ALREADY_MEMBER` if already joined).

## Implemented Phase 6 Workspace Communication API
- `GET /api/workspaces/:id/chat?before=<ISO>`: cursor-paginated messages (oldest-first), `realtime_version`, private `channel_topic` (`workspace:<id>:v<ver>`), `unread_count`, pinned announcements, and polls with vote tallies.
- `POST /api/workspaces/:id/chat/messages` (idempotent `client_nonce`, DB rate limit → `429 RATE_LIMITED`, optional `reply_to_id`), `POST /chat/read`.
- `POST /api/workspaces/:id/announcements` & `DELETE /announcements/:annId` (owner/admin only).
- `POST /api/workspaces/:id/polls`, `POST /polls/:pollId/vote`, `POST /polls/:pollId/close` (creator or admin; closed polls reject votes).
- Realtime broadcasts are invalidation-only (`{ event: 'refresh', kind }`); zero message bodies, personal expenses, or IOU data ever enter channels.

## Implemented Phase 7 Privacy, Export & Account Deletion API

### Workspace appearance (pending hosted verification)

- `GET /api/workspaces/:id/cover`: current members only; returns private WebP or 404, no-store.
- `PUT /api/workspaces/:id/cover`: active owner/admin only; binary `image/webp`, maximum 750,000 bytes; replaces the fixed cover, returns 204.
- `DELETE /api/workspaces/:id/cover`: active owner/admin only, returns 204; the default photo is restored.
- `PATCH /api/workspaces/:id/appearance`: active owner/admin only; accepts `{ accent_color }` from the supported palette. Archived workspaces are read-only.

### Trip photo gallery (pending hosted verification)

- `GET /api/workspaces/:id/travel/photos`: current registered trip members only;
  metadata (`id`, `slot`, `created_at`, `can_delete`) and `can_upload`, no owner IDs.
- `POST /api/workspaces/:id/travel/photos`: binary `image/webp`, max 500,000 bytes;
  allocates one of 12 fixed slots, no overwrite; 201 on upload, 409 if full or conflicting.
- `GET /api/workspaces/:id/travel/photos/:slot/:photoId`: authenticated photo bytes; no-store.
- `DELETE /api/workspaces/:id/travel/photos/:slot/:photoId`: uploader/admin only, active
  trip, 204 on removal; current object ID protects against stale listings before removal.
- `PATCH /api/me`: updates caller's `display_name` and/or `preferred_timezone`.
- `GET /api/me/export?format=json|csv`: caller-scoped personal export (`no-store`, `nosniff`, attachment download). CSV neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) and formats exact integer INR paise.
- `GET /api/me/deletion-check`: returns live ownership and financial obligation blocker counts.
- `POST /api/me/delete`: validates `{ confirm_phrase: 'DELETE MY ACCOUNT', reason? }`, calls `delete_my_account`, maps stale token → `401 REAUTH_REQUIRED`, blockers → `409`, confirmation mismatch → `400`.
