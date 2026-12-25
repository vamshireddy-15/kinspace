# Kinspace — master development reference

Portable view of the planning pack, 25 December 2026. All implementation is pending. Use the split files in the ZIP for version-controlled development.


---

<!-- Source: README.md -->

# Kinspace — planning handoff
**Baseline:** 25 December 2026 · Phase 0.7 proposed for approval · implementation not started.

Kinspace is Vamshi's full-stack portfolio project: a collaborative web/PWA for Shared Living, Group Travel and private peer-to-peer IOUs. This package is documentation, not a working application. It does not install software, create accounts, modify a Git repository, or deploy services.

## How to use the pack
1. Read `docs/DECISIONS.md` and `docs/PRD.md`. The original consolidated specification and approved planning decisions are reconciled here.
2. Read architecture, database, API, design and security requirements. The schema and endpoints are conceptual; implementation must validate them before creating migrations.
3. Use `AGENTS.md` and `.github/copilot-instructions.md` as shared agent guidance. Once Phase 0.8 is approved and a repository exists, extract these files into its root without overwriting existing files blindly.
4. Follow `docs/TASKS.md` in dependency order. Report evidence for every acceptance gate; do not advance automatically.
5. Install project-scoped skills only after reviewing trusted upstream sources and obtaining the developer's approval. See `docs/AI_WORKFLOW.md`.

## Document ownership
- PRD: product scope and screen inventory.
- DECISIONS: approved decisions and open assumptions.
- ARCHITECTURE / DATABASE / API: engineering design and contracts.
- SECURITY: privacy, authorization, threat model and tests.
- DESIGN_SYSTEM: approved visual requirements; reference for the UI/UX Pro Max master.
- TASKS: actual progress, phase gates and verification.
- AI_WORKFLOW: skill verification, assistant roles, prompts and review.
- AGENTS: standing repository rules for every coding session.

The planning conversation is for decisions/prompts; the separate development conversation and local IDE are for implementation. The version-controlled documents will become the authoritative source of truth upon approval. No claims in these files imply deployed functionality, installed skills or passing tests.


---

<!-- Source: docs/DECISIONS.md -->

# Decision register

## Approved decisions through Phase 0.6
| ID | Decision |
| --- | --- |
| D01 | Name Kinspace; retained original K mark and lowercase wordmark; tagline “Life, better together.” as working copy. |
| D02 | Initial audience Indian students, roommates, young professionals and friend groups. English and INR initially; architecture allows future expansion. |
| D03 | One Google-authenticated account, unified workspace hub, many household/trip workspaces, isolated records. |
| D04 | Invitations: expiring links and short join codes; owner/admin/member roles. |
| D05 | Organizer finalizes group decisions after votes; preserve decision history. |
| D06 | Shared expenses with multiple payers and equal, exact, percentage or share splits. External payments only, manually recorded; recipient confirms. No UPI deep link or gateway in V1. |
| D07 | Personal travel expenses owner-only; excluded from shared ledger and shared activity. |
| D08 | Onboarding short/skippable; deep-linked invite flow; adaptive mobile navigation, contextual add actions, lifecycle-aware trip overview. |
| D09 | React + Vite SPA and Hono Worker in one Cloudflare deployment; Supabase PostgreSQL/Auth/Storage/Realtime; free tiers initially, local Supabase via Docker, candidate Geoapify + MapLibre behind provider adapter. |
| D10 | Member departure allowed with restricted relevant financial access; no access to new group activity. Money-changing corrections require affected-member approvals; original record preserved. Disputes visible and included in balances pending resolution. Archive read-only after completing settlements. |
| D11 | Gen Z expressive minimalism; original logo colours #18443A and #E8F0DE. Recommended pear accent #D7EC96, warm ivory, selective supporting hues, editorial landing and practical app; UI/UX Pro Max consulted during design. |
| D12 | Planning and implementation in separate chats; Codex primary engineering, Antigravity UI/UX, Copilot targeted fixes/review; shared repo docs, one lead editor per task. |
| D13 | Add private 1-to-1 IOUs to V1 as a standalone personal module; only two participants can view/manage the record. Separate from any workspace and personal-trip totals. The user's request and move to Phase 0.7 are interpreted as acceptance of this direction; confirm detailed rules below. |

## Proposed defaults to confirm during implementation
- IOUs: two authenticated accounts, counterparty accepts/rejects opening balance; pending IOUs excluded from confirmed totals. Initiator can cancel before acceptance; after acceptance use bilateral correction/reversal. Partial repayment claims require recipient confirmation. Manual external payments only, no interest, loan origination, debt collection, custody or credit scoring. Any friend lookup/invitation must not disclose an existing account or unrelated data.
- Invitation default: 7-day configurable expiry, revoke/rotate, hashed high-entropy links, HMAC/hash short codes with attempt and use limits; no anonymous workspace details.
- New members see permitted historic shared records but are never retroactively included in old expenses. Chat history defaults to current membership interval (confirm exact policy). Former members' restricted records are deliberately separate from normal workspace access.
- Shared expenses: immutable revisions and current effective pointer; exact amounts stored as bigint paise. Approvals apply to money-changing revisions; nonmonetary edits audited. Need explicit rule for disputed corrections, unavailable participants, and debt on account deletion before implementing.
- Bill advances: V1 supports direct provider partial payments and reimbursements via confirmed settlements. Dedicated advance collection is deferred; never double-count contributions.
- App personalization: recommended preset and uploaded covers, retention and size limits to be set. Travel accent palette and dark theme proposed in DESIGN_SYSTEM.
- Node.js 24 LTS with compatible pinned patches; Vite 8, dnd-kit, PWA tooling, Cloudflare testing integration and provider adapters subject to scaffold proof of concept. Mumbai recommended Supabase region subject to availability.
- No purchase/paid upgrade, deployment, account configuration, real API key entry or installs until explicit approval. Trademark/domain availability not verified. Free-tier constraints and provider terms must be rechecked at implementation.

## Change procedure
Record date, owner, alternatives, rationale, affected docs and acceptance criteria. Do not let an agent silently change an approved decision. When conflicting material exists, stop and ask rather than inventing a decision.


---

<!-- Source: docs/PRD.md -->

# Product requirements — V1
## Vision and users
Kinspace helps groups live together and travel together, and lets two people track a private IOU. It replaces fragmented messages, spreadsheets and notes with a single trustworthy shared-space product. Focus on Indian students/roommates, young professionals and friends planning trips. A polished startup-quality experience, not a CRUD demo; no fabricated integrations or transactions.

## Shared platform
- Google OAuth PKCE sign-in, logout, session restoration, onboarding (short/skippable), editable display name/avatar/theme/timezone, data export/deletion.
- Unified hub lists active and archived spaces, search, invitations, contextual create/join, personal deadlines/activity; show alerts by origin, never collapse unrelated financial balances or chats into a combined ledger.
- Workspace types HOUSEHOLD/TRIP, unique membership, owner/admin/member, role transfer, invite/revoke expiring links and codes, join/leave/remove, archived read-only.
- Persistent text chat and replies, announcements, polls (options/deadlines/votes/results, organizer records final decision), in-app notifications, private attachments, audited important events. Add private realtime change invalidation incrementally; presence/typing/read receipts/reactions are later.
- Responsive light/dark PWA, accessible forms/navigation, recovery/empty/loading/unauthorized/reconnect states, no misleading success.

## Shared financial core
- Expense create/search/filter/detail/category/date/notes/receipt/comments, selected participants, multiple paid-by rows, equal/exact/percentage/weighted-share splits. List history and audited correction/reversal; money-changing revision requires affected members' approval. Basic dispute reason/evidence/responses and recorded resolution; include flagged disputed charges until an authorized correction.
- Exact deterministic rounding in integer paise; derived net balances and simplified settlement suggestions. Record real external cash/UPI/bank transfers, partial payments/proof, recipient confirms or rejects. Pending/rejected records do not affect balances. Confirmed reversal requires bilateral agreement or explicit audited resolution.
- CSV and readable reports, spending by category/member/month and transparent pending/disputed amounts. No in-app movement of money, gateway, payment custody, live banking link, or auto-success.

## Shared Living
- Dashboard balances, due bills, assigned chores, grocery status, maintenance, recent activity and insights.
- Rent/electricity/water/gas/Wi-Fi/custom bills: one-off/recurring templates, due dates, bill instances, allocations, payment history, partial provider payments, reminders. Obligations are not expenses until actual provider payment; reimbursements are settlements.
- One-off/recurring chores, fair round-robin assignment, due dates, completion history/reminders, simple list and useful calendar view as feasible. Defer swap approvals, advanced calendar/Kanban and weighted fairness.
- Collaborative grocery lists with quantity, estimate, assigned buyer and purchase status; purchase history and atomic purchase-to-expense conversion. Inventory later.
- Maintenance report/photo/category/priority/responsible member; reported/assigned/in progress/resolved/closed/reopened; comments and actual costs converted once into expenses. Household rules and monthly/chore completion analytics.
- Defer landlord portal, gamified streaks.

## Group Travel
- Trip name, origin and destinations (multiple cities), tentative/confirmed dates, timezone, member invitations, lifecycle planning/upcoming/in-progress/completed/archived. Dashboard adapts to lifecycle.
- Destination board with manual place suggestions, images/links, notes, cost estimate, duration/hours if known, priority, pins; comments, voting/polls, transparent recorded final decisions. Availability calendar and date comparison; no automatic winner. Geoapify place search/routing and MapLibre map rendering only if provider proof of concept, quotas and terms pass; manual fallback.
- Day-by-day timeline, editable date/time, notes/links/pins, multi-city segments, drag/reorder with keyboard/button alternative, planned/completed/skipped, timezone/conflict handling and travel buffers. Printable/exportable itinerary and opt-in read-only offline caching only when safe.
- Group/per-person estimated budget and envelopes for transport, stay, food, activities, shopping, misc; compare with actual shared expenses. Private per-user expenses separate. Selected participants/optional excursions. INR only; never mix currency totals.
- Accommodation/transport shortlists and comparisons, external links/estimates/capacity/check-in/out/cancellation notes; manual booking records/status/reference/documents, reminders. No claim of live availability, booking, or pricing without real authorized provider.
- Group/personal packing checklists, trip tasks and supplies, voluntary restricted emergency info; summary/insights/expense export, post-trip settlements before archival. Defer weather, location sharing, photo journal, direct bookings and advanced multi-currency.

## Private IOUs (standalone V1 module)
- Create a record for exactly two authenticated people, amount, reason, due date optional, direction (I owe / they owe). Accept/reject by counterparty; pending does not change confirmed totals. Only these two can view record, attachments, repayments, notifications and history; no workspace role overrides access.
- Track several IOUs with same peer, confirmed outstanding amounts owed/receivable, partial external repayments and recipient confirmation, optional proof, reminders, history and mutual corrections/reversals/disputes. Do not merge IOU balances with living/travel budgets or share IOU events in workspace chats/audit. No direct payment or interest/credit features. Invitation flow must be authenticated, unguessable and privacy-safe.
- A trusted matched account is required before activation; confirm contact/invite UX in Phase 3 rather than exposing account directories.

## Screen inventory
Public: marketing landing, login, OAuth callback, onboarding, join invite/code, privacy/terms.
Global: hub, spaces list, create/join, notifications/activity, profile/preferences, archives, export/deletion.
Workspace: overview (living/travel), members, invitations, settings, chat, announcements, polls/list/create/detail/results, audit/activity/insights.
Finance: overview/list/detail/create/correct/reverse, split editor, balances, settlement suggestions/record/detail/confirm/reject, dispute and reports/export.
Living: bills list/detail/create/recurrence, chores board/detail/create/rotation, groceries list/purchase review, maintenance list/report/detail, rules/insights.
Travel: discover and place detail/add, availability, decisions, itinerary day/item/detail/map, budget/categories/personal expenses, accommodation/transport shortlist, bookings/details, checklists/tasks/emergency info, summary/insights.
IOU: overview, add/request, invite or select known peer, incoming requests, detail/history, record/confirm/reject repayment, correction/dispute.

Use tabs, sheets and dialogs to consolidate related screens; no mandatory one-page route per entry. Mobile: hub Home/Spaces/Create/Activity/Profile; living Home/Expenses/Add/Tasks/More; travel Home/Itinerary/Add/Expenses/More. IOU reachable from the hub; context stays obvious and back navigation works. Desktop persistent contextual sidebar/switcher.

## Later and out of scope
AI chatbot/AI itineraries, direct payments, live booking, live GPS, native apps, monetization, public social feed, Redis/microservices, multi-currency, receipt OCR, advanced presence/chat, push/email and offline editing. Revisit only after real demand and verified V1.


---

<!-- Source: docs/ARCHITECTURE.md -->

# Architecture
## Deployment and technology
- Single repository, modular monolith. React 19 + TypeScript strict + Vite 8 (compatible patch set verified at setup), Tailwind CSS 4, customized shadcn/ui/Radix, Motion, Lucide, React Router, TanStack Query, limited Zustand (ephemeral UI only), React Hook Form, Zod, Recharts. Candidate dnd-kit/PWA tooling; validate compatibility before installing.
- Cloudflare Workers Static Assets + Hono REST API with OpenAPI. Cloudflare Vite plugin and Wrangler configuration; explicitly route /api and /api/* to Worker and other nested SPA navigation to index. API errors are JSON, never HTML fallback. Node.js 24 LTS local runtime/tooling, npm lockfile, supported Windows 11 environment; Python 3 for design skill; Docker Desktop and local Supabase CLI.
- PostgreSQL/Auth/Storage/Realtime via Supabase. Browser Supabase Auth PKCE, approved private uploads and authorized Realtime; Hono handles business operations with validated Supabase access token and request-specific user-scoped client. Postgres constraints and atomic RPC functions enforce invariants even when users call Supabase directly. Privileged secret only for narrow server jobs.
- Production candidate Mumbai region, staging and prod separate; two active free hosted projects currently intended, local DB for dev/testing. Monitor quotas/pauses (Supabase, Cloudflare, maps), budget and backup procedure; free pilot, no paid upgrade without approval. Never claim unlimited live operation.
- Cron in Cloudflare invokes small idempotent database procedures with UTC scheduler, workspace timezone/DST recurrence logic, unique occurrence keys. No heavyweight processing on edge free CPU allowance.
- Realtime: source of truth is DB; authorized private channels, minimal invalidations, query refetch, no sensitive payloads, unsubscribe on switch/logout, reconnect fetch, membership version rotation to prevent future exposure on stale channels. Private per-user IOU events, no group feed.
- Geoapify/MapLibre candidate behind provider interface; user-provided places remain functional on quota/network failures. Verify attribution, key exposure restrictions, caching/privacy rules, and legitimate provider terms before travel phase.
- Vitest core/Worker tests with compatible official Worker runtime integration, pgTAP migration/RLS tests, Playwright browser E2E. GitHub Actions check PRs; deployment gated and secrets protected. Cloudflare and Supabase logs with redaction. No extra Express/Spring, Redis, Firebase, Socket.IO, K8s or production Docker server.

## Repository layout (proposed)
```
kinspace/
  src/
    app/                     # routes/providers/guards/shell
    components/{ui,layout,shared}/
    features/{auth,hub,workspaces,expenses,settlements,ious,living,travel,chat,polls,notifications,settings}/
    hooks/ lib/ stores/ styles/
  worker/
    routes/ middleware/ services/ jobs/ utils/
  shared/
    types/ schemas/ constants/ financial/
  supabase/
    migrations/ tests/database/ seed.sql config.toml
  tests/
    unit/ integration/ e2e/
  docs/
  design-system/kinspace/     # approved skill MASTER and page overrides
  .github/workflows/
  .github/copilot-instructions.md
  AGENTS.md
  README.md
  wrangler.jsonc vite.config.ts package.json package-lock.json
  .env.example .gitignore
```
Do not assume files exist before scaffolding; actual approved layout may consolidate appropriately. Browser code cannot import Worker-only modules. Shared package stays runtime-neutral; no credentials or privileged clients. Secrets in Cloudflare secret store/approved local ignored files, only explicitly public Supabase URL/publishable key in Vite env. Validate env at startup without dumping secrets.

## Data flows and consistency
- Load workspace through authorized endpoint; query keys include workspace/member identity, clear or invalidate on switch/logout. Private IOU query keys include user identity. No query cache shared across accounts.
- Mutation path: client form -> shared validation -> Hono auth/authorization -> transaction/RPC -> constraints/audit -> commit -> invalidation -> client refetch. Do not report success before commit. Use idempotency key and request fingerprint for money and source conversion; version conflict and stale UI recovery.
- Do not maintain balances manually. Read derived current revisions and confirmed settlements; private IOUs share pure integer-safe helpers, not access scopes.
- Scheduled jobs: occurrence uniqueness, bounded batch, retry after failure, no duplicated bill/chore/notifications. Avoid broad service-key endpoints.
- File operations: verify entity/participant access, validate metadata/type/size, private storage path & RLS, restricted signed URLs or authenticated downloads; remove orphaned files through safe bounded jobs.

## Integration verification gate
Before exact package versions are frozen: inspect local software versions, peer constraints, supported Worker build and run a local SPA deep-link plus JSON /api/health smoke, typecheck/lint/test. Don't install beta or deprecated packages simply because they are new. Pin tested versions and commit lockfile.


---

<!-- Source: docs/DATABASE.md -->

# Database design (conceptual, not a migration)
## Identity and tenant model
Supabase auth.users -> profiles; workspaces 1:N workspace_members, invitations and shared entities. One stable membership per workspace/user, ACTIVE/LEFT/REMOVED, owner/admin/member. One active owner at all times; creation/transfer atomic. Use UUID IDs, timestamps, date-only values for calendar days, timezone-aware instants and explicit timezone for recurrence/travel. Document deletion/anonymization and retention before release; do not cascade financial history on account deletion. Preserve member labels/snapshots where required. Type-specific child rows and endpoints require correct workspace type.
Use workspace_id on scoped rows; composite FKs (workspace_id, related ID) and unique keys enforce consistent parent relationships. Index policy filters and FK/query patterns (workspace_id, user_id, status, occurred_at), test query plans. Use RLS and minimum grants plus controlled mutations. No arbitrary universal polymorphic relationships without integrity checks.

## Candidate entities (create incrementally)
Identity: profiles, workspaces (type, currency, timezone, status, realtime_version, cover), workspace_members (role, status, joined/left dates), workspace_invitations (token/code digest, expiry, uses/revocation), membership_events.
Shared finance: expenses (identity/current effective revision), expense_revisions (amount, currency, category/date/note, author, prior revision, status), expense_payers (member_id, paid_minor), expense_splits (member_id, owed_minor), expense_categories, expense_comments, expense_revision_approvals, settlements (from/to membership, amount, method, status), settlement_events, disputes, dispute_responses. Receipts/evidence link scoped attachment rows. Approvals/correction/reversal append history. One active effective revision; voided expense excluded. Do not simultaneously maintain an independent mutable balance table.
Living: household_details, household_rules, bill_templates, bill_instances, bill_allocations, bill_payments, chore_templates, chore_assignments, grocery_lists, grocery_items, grocery_purchases, purchase items (if needed), maintenance_requests, maintenance_comments. Unique source conversion for each payment/purchase batch/repair cost (support distinct partial external payments); recurrence unique(template_id, occurrence). Chore swaps later.
Travel: trip_details, trip_places (location/notes/provider ref/coordinates), trip_availability, itinerary_days, itinerary_items (time/order/status/place), budget_categories, personal_expenses (owner only), booking_options, bookings, trip_checklists, checklist_items, trip_emergency_info (private default; explicit sharing if supported). Selected destination/options derive from poll decisions. Estimates separate from actual ledger. No government IDs.
IOU: ious (id, lender_id, borrower_id, creator, principal_minor, currency, optional due date/reason, request status, version), iou_events (request/confirmation/rejection, correction approvals, reversal), iou_repayments (sender, recipient, amount, status, method, proof reference), iou_repayment_events, optional iou_disputes/response or explicit IOU-scoped dispute structure, iou_invitations if required. Exactly two distinct participants; no workspace_id and no workspace-role grants. Use pure monetary helpers from shared financial domain; not duplicate calculations. Confirmed balance derives from effective accepted principal minus confirmed repayments/reversals; pending never affects confirmed totals. Do not merge amounts with shared workspace. No overrepayment silently accepted; warn and reconcile actual external transfer through authorized correction.
Shared collaboration: messages, announcements, polls, poll_options, poll_votes, poll_decisions, notifications, attachments (explicit authorized scope), audit_events, idempotency_keys, job_runs. Separate user/IOU scoped events from group-visible log. Uniqueness for votes and idempotency. Invitation code digest and limits; no raw secret logging.

## Financial invariants
- Store exact integer minor units (INR paise) as bigint; validate range and safe serialization (decimal strings at API boundary), avoid JavaScript float rounding. Parse money safely and use bigint/exact integer math. Percentage input exact fixed-point, total 100%; weighted shares positive. Equal/percentage/share remainders deterministically allocate by fractional remainder and stable ID order; exact splits sum to amount.
- Total paid = total expense = total allocated. All payer/split members are in same workspace and eligible; historical revisions preserve departed member allocations. Nonnegative allocations/payers, expense > 0, no duplicates per payer/participant.
- Balance(member) = paid - allocated + confirmed settlements sent - confirmed settlements received. Per workspace/currency sum zero. Suggested transfers match debtors/creditors, deterministic, no guarantee of mathematically minimum transfer count. Partial confirmations exact; confirmed real payments can alter net balances after later corrections, display warnings when suggestion stale; no duplicate recording on retry.
- Expense revisions & approvals in single transaction with locking/version check; no silent overwrite/delete. Disputed amount is flagged but included until authorized correction. Record reason and actor. Amendments affecting money require impacted members to approve; define unavailable-member procedure before release.
- Bill obligations do not count as spending until actual provider payment. For each provider partial payment allocate against remaining planned shares, round deterministically and link one ledger expense. Confirmed reimbursements are settlements, not new expenses. Same source conversion rule for grocery purchases/repair costs.
- IOU request begins pending, counterpart accepts or rejects; only accepted current principal counts. Recipient confirms external repayment, corrections/reversals require both parties or agreed resolution. New workspace role can never grant IOU access.

## Migration sequence
2 identity/membership/RLS; 3 workspace money + IOUs; 4 living modules; 5 travel; 6 collaboration; 7 analytics/exports; 8 constraints/index/backup/security verification. Use migration files checked into Git, reset local synthetic test DB, never issue production migrations without reviewed plan and backup; no destructive edit of already applied migrations.


---

<!-- Source: docs/API.md -->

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


---

<!-- Source: docs/SECURITY.md -->

# Security & privacy
## Threat model
Assume callers may modify route IDs, send direct Supabase requests, replay operations, upload malicious files, alter role/amount fields, guess invite codes, inspect cached requests and retain old Realtime subscriptions. Frontend route guards are UX, not security.

- Auth: Google OAuth via Supabase PKCE; verified access token (recommended verified claims with current JWKS behavior; do not merely decode), strict redirect allowlist localhost/staging/prod, no open redirect after invite, avoid signs of leaked secrets. Separate Google dev/production clients as needed. No provider passwords.
- Authorization: active membership + role + entity ownership/state on every operation; same-workspace constraints, RLS on all exposed tables/views/storage; private schemas or revoke direct DML when protected RPC only. Narrow SECURITY DEFINER functions only when necessary, fully qualified names/fixed search_path, explicit auth.uid() and scope checks, revoke public execute, test grants. Ordinary requests user-scoped, server secret bypasses RLS and is not used for routine reads.
- Workspace roles: owner/admin/member can create and view shared records according to state; owner/admin invite and remove ordinary members/configure settings; only owner manages admins/transfers ownership/archives. No admin overrides private expenses or IOUs, no confirming payments for others, no silent ledger rewrites. New members never retroactively charged. Former member restricted narrow relevant history/settlement RPC only, no new membership allocation/chat/bookings/other attachments.
- IOUs: exactly 2 participants (distinct users); owner/admin of any group irrelevant, no public search/account enumeration, no workspace IDs for IOU records. Counterparty acceptance and repayment recipient confirmation checked server+DB. File/audit/notification policies only to participants. No shared dashboard IOU aggregation.
- Realtime: authorization cached on existing subscriptions; use private channels and server-originated minimal invalidations, rotate workspace version on departure/removal, stop publication to old topic, use fresh membership checks on refetch. No private personal expense/IOU payload on workspace channels. Test hostile active socket receiving no future sensitive events and reconnect denied. Unsubscribe/clear cache on sign-out/workspace change.
- Invites: high entropy token and protected short-code digest, no raw logging, expiration/revoke/limited uses, rate-limit direct redemption, transactional membership creation, no role escalation. Safe sign-in redirect.
- Storage: private buckets, scoped metadata and paths, type/size validation, sanitize user content; avoid SVG/script upload attack. Avoid government IDs. Use short-lived signed links only where justified; existing signed URLs can outlive membership, so authenticated download for sensitive revocable files when practical. Remove orphaned files safely, no personal receipt in public bucket.
- Data safety: exact money, constraints, transaction/RPC, idempotency via actor/scope/op/key + payload fingerprint, version/row lock to avoid lost updates, immutable audit history, recurring occurrence unique constraints. No recording a payment as successful until verified recipient confirmation; no financial custody.
- Privacy: minimize data, explicitly opt in for voluntary emergency info; deletion/export access controls, retention and anonymization decision before real users; preserve essential pseudonymized shared financial integrity without automatic deletion cascade. Private logs redact tokens, IDs as necessary, message text, personal expense data/documents. Backups private, restore drill, no real data in Git/test fixture. Offline itinerary only opt-in, partitioned cache; clear on logout/reconnect invalidation; remote revocation while offline impossible, exclude payments/receipts/booking docs. No background public tracking.
- Operational: rate limits on invitations and mutations, input/output validation, secure response headers/CSP compatible with verified providers, same-origin API, explicit errors, no debug secrets. Dependency review, lockfile, secret scanning; budget and usage alerts. No prod migration/deploy/account/paid action without explicit authorization.

## Minimum acceptance tests (must be run, not asserted)
1. Anonymous access denied; two independent real accounts and adversarial direct API/DB attempts deny cross-workspace rows, same-workspace FK tampering, role escalation and unauthorized RPC.
2. Invite expiry/revocation/reuse/concurrent redemption and ownership transfer; former member cannot access new data, receives no sensitive realtime broadcasts.
3. Money invariants for all split methods, multiple payers, rounding, partial/duplicate/concurrent settlements, only recipient confirmation, rejected/pending no balance change, revision approval and flagged disputes. Bill/grocery/maintenance conversion idempotency and recurrence duplicate prevention.
4. IOU third account denied at API/RLS/storage/notification/realtime layers even if workspace admin; duplicate/self IOU rejected as appropriate, peer acceptance required, each repayment partial/rejected/confirmed; no group scope leakage or personal-trip mixing.
5. Personal expenses private even from trip owner; itinerary/poll/booking permissions; signed-link expiry and attachment abuse tests.
6. CI build/typecheck/lint/unit, local pgTAP RLS/migration reset, Playwright mobile/desktop core flows; two-device sync, network disconnect/session expiry, offline sensitive content excluded and cache clearing. Verify production health and auth only after approved deployment.


---

<!-- Source: docs/DESIGN_SYSTEM.md -->

# Kinspace design requirements
Brand: original supplied SVG mark/wordmark; use exact existing source colours #18443A (mark surface), #E8F0DE (mark/dark wordmark), #173C35 (light wordmark). Original SVG variants and favicon are already supplied separately; do not redraw or replace without authorization. Use user-provided files kinspace-logo(1).svg or kinspace-logo (1).svg after verifying chosen assets, kinspace-logo-dark(1).svg, kinspace-favicon(1).svg, favicon(1).ico; generate properly sized PWA assets from originals when permitted. No trademark or domain verification yet.

## Visual direction
Gen Z expressive minimalism, contemporary editorial layouts and selective bento composition, sophisticated natural colour, original product-specific visuals. Marketing is expressive; workspaces prioritize action. Living cozy/social, travel immersive (lifecycle-aware photo covers, timeline), private IOU trust/clarity, financial pages restrained. Use authentic licensed or supplied imagery; avoid default templates, fake testimonials, generic admin dashboards, excessive glassmorphism/gradients, unnecessary badges/numbers or redundant text. Friendly microcopy, no fake statuses.

## Proposed semantic tokens
| Token | Light | Dark |
| --- | --- | --- |
| background | #F7F8F3 | #111B17 |
| surface | #FFFFFF | #1B2923 |
| primary | #18443A | #E8F0DE |
| on-primary | #FFFFFF | #18443A |
| foreground | #192923 | #E8F0DE |
| muted foreground | #52675C | #B3C3B5 |
| expressive pear | #D7EC96 | #D7EC96 |
| decorative border | #DCE5D9 | #42584A |
| control outline | #7B8C81 | #71897B |
| travel accent / soft surface | #315E80 / #DCE9F2 | #BBD6F0 / dark blue-tinted surface |
| success | #1C6743 | #9EE0AB |
| warning | #8B480D | #F3CE91 |
| danger | #A92E39 | #FFB4B5 |
| supporting colors | sand #F1DCC4, lavender #E7DFF5 | validate dark equivalents |

Key tested pairs: white/forest 10.90:1; ink/ivory 14.23:1; muted/ivory 5.70:1; dark text/background 15.05:1; muted/dark surface 8.21:1. These are token contrast computations, not accessibility certification. WCAG 2.2 AA target: full component checks, labels/focus, non-color signals, keyboard alternative to drag/drop, reduced motion, no hover-only actions.
Typography: Plus Jakarta Sans display/headlines (600/700), Inter readable content (400–600), tabular figures. Hero 48–80px responsive; app title 28–40, section 20–24, body 14–16 (16 for form), labels 12–14. Avoid tiny text. Self-host permitted fonts or approved optimized asset delivery.
Spacing 4/8/12/16/24/32/48/64; radius 8/16/24, controlled shadows; desktop around 256px sidebar + fluid 12-col grid, mobile adaptive bottom nav, safe area and 44px touch-target project goal. Test 320/360/390/768/1024/1440/1920 widths, no unintended horizontal scroll. Cards only when meaningful, consistent component states. User covers/presets subject to approval/asset validation.
Motion: button 120–160ms, small 150–200, dialog 180–240, route 250–350, marketing reveal 500–700; use opacity/transform, respect prefers-reduced-motion; no motion that delays tasks. Use Motion only unless justified.
Components: customize shadcn/Radix; semantic tokens (single source); buttons/input/select/textarea/dialog/bottom sheets, notifications/toasts, workspace cards/switcher, avatar stacks, split editor, balances, IOU detail/request/repayment, status labels with icons/text, grocery/chore lists, poll cards, itinerary timeline/map, chart/table, loading/empty/failure/offline/permission views. Use Lucide consistent icon style, accessible icon-only names.
Landing: bold hero + images; living/travel features plus private IOU capability where relevant; interactive illustrative product preview, FAQ, sign-in. No fictitious credibility claims. Hub: covers and actionable reminders, no unrelated balances combined, private IOUs separate.
Skill workflow: after installation use UI/UX Pro Max design-system query "collaborative lifestyle app expressive bento" and targeted UX/React/shadcn searches. Review results against approved tokens; persist master only after approval, no --force without explicit permission. Keep approved master under design-system/kinspace/MASTER.md with targeted page overrides; docs/DESIGN_SYSTEM.md records requirements and links master, avoid divergent duplicates. Implement CSS semantic tokens in src/styles, not ad hoc hex. Inspect every implemented screen at representative mobile/desktop size in both themes; use Playwright screenshots for review. 


---

<!-- Source: docs/TASKS.md -->

# Roadmap & acceptance gates
Status: planning steps 0.1–0.6 approved, private IOU direction added; 0.7 docs awaiting review; 0.8 handoff not begun. No repository or application implementation verified. No deadline. Progress is evidence-based, not a percentage of generated code.

| Phase | Lead | Scope | Gate (all relevant checks pass) |
| --- | --- | --- | --- |
| 0.7 | Planning chat | Master docs, skills, agent rules, updated IOU scope | User approval and consistent docs |
| 0.8 | Planning chat | Development chat kickoff prompt, repo/location and install permissions | User approves exact initial task; no deployed or external actions |
| 1 Foundation | Codex + Antigravity review | Check installed tools, initialize repository React/Hono Cloudflare, lockfile, env validation, lint/typecheck/test/CI, /api/health, SPA fallback, approved design tokens/UI kit and basic landing shell | Clean build/typecheck/lint/tests; local health JSON; nested SPA route; mobile UI smoke; no credentials |
| 2 Auth and workspaces | Codex | Supabase local migrations/tests, Google PKCE, session/profiles, hub/shell, workspace create/join/link+code, ownership/roles/archive, RLS/security, invite notifications | Local migration reset + pgTAP; two accounts join both modes; cross-tenant denied; keyboard/mobile |
| 3 Money + private IOUs | Codex | Expense split types/multiple payers, immutable revisions/approvals/disputes, balances/suggestions, receipt/settlements; private IOU request/accept/repayment/confirmation/rejection/history, privacy and shared math | Exact sum/rounding; simultaneous retries idempotent; only recipient confirm; corrections audited; third-party IOU forbidden incl workspace admin; no data leakage |
| 4 Shared Living | Codex + Antigravity | Recurring bills/chores, rotation, grocery purchase and maintenance source conversion, rules and living dashboard | End-to-end household scenario; partial provider payments exact; no duplicate job/expense; synchronized changes |
| 5 Group Travel | Codex + Antigravity | Places/discover/votes/date availability, itinerary and reorder, verified Geoapify+MapLibre POC/manual fallback, budgets/private expenses, bookings/checklists/tasks/summary | Group can plan multi-city trip and settle; authorized decisions; timezone conflicts; provider attribution/quota safe; private expenses inaccessible to admin |
| 6 Collaboration | Codex | Chat/replies, announcements/polls, in-app notices, private realtime revisions/invalidation, audit, reconnect | Two independent devices sync; retries/reconnect safe; removed members receive no future sensitive data; IOU notifications private |
| 7 Product polish | Antigravity + Codex | Analytics/export, UI polish/light-dark, WCAG and keyboard, PWA/install/offline read-only itinerary/clean cache | Representative viewport checks, no inaccessible interactions, export scoped and correct, no sensitive offline data |
| 8 Production | Codex + Vamshi | Review security, backup and restore, quota/cost checks, E2E, CI/CD, production Google config, deploy only explicitly approved, portfolio README/demo | Two real accounts tested (no credentials captured), verified production health/auth/critical flows, correct finance/IOUs, private attachments, no cross-tenant access, shareable showcase |

## Per-task checklist template
- [ ] Scope, responsible assistant, acceptance criteria and branch approved.
- [ ] Read relevant docs/skills and official current API docs.
- [ ] Identify dependencies, affected files and test scenarios.
- [ ] Implement only this task (no fabricated features).
- [ ] Run relevant build, typecheck, lint, unit/integration/RLS/E2E checks; record exact commands/results.
- [ ] Review Git diff, security, errors, responsive/accessibility and regressions.
- [ ] Explain how it works in student-friendly language; list limitations/blocked tests.
- [ ] Update decisions/docs/progress. Stop and wait for review before merge/next phase/deploy.


---

<!-- Source: docs/AI_WORKFLOW.md -->

# AI assistant workflow
## Responsibilities
Codex: architect and primary engineering partner. Repo foundation, schema, migrations, auth, API, financial/IOU logic, security, tests and deployment (only when approved).
Antigravity: original design, UI/UX Pro Max, component tokens, responsive UI, feature interaction, animations and accessibility, consuming agreed shared/API contracts. No inventing backend behavior or fake success. Use mocked fixtures only for explicit prototypes/tests and label them.
GitHub Copilot: focused autocomplete, targeted small fixes, review, docs and tests; not an independent architecture authority. Read AGENTS and relevant docs.
Vamshi: product decisions, review, learning, credentials and service configuration approval. This planning chat produces prompts and reviews; development session edits repo. Never let agents edit the same files simultaneously. Feature branches and one responsible editor; review diff and merge only after owner approval. To parallelize, agree nonoverlapping file scopes and common API/schema before editing.

## Skills and verified upstream references
Skill installation is pending. Check current trusted upstream README, published version/contents, supported agent, permissions and scope; never run unreviewed scripts or arbitrary repositories. User installs tools on their Windows machine when needed. Prefer project-scoped skill files and inspect diffs. Don't enable unnecessary third-party access or MCP credentials; avoid duplicated installs if agents share .agents/skills. Restart agent if required, confirm discovery, read SKILL.md / referenced rules before work. Verification basis: upstream documentation reviewed 25 Dec 2026; rerun version/peer checks at actual setup.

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
Project: Kinspace. Read AGENTS.md, docs/DECISIONS.md, TASKS and all task-relevant docs; inspect repository state and applicable installed skills.
Phase and objective: [exact approved phase/task]
Scope: [deliverables and relevant files / owned areas]
Out of scope: [unapproved work, deploy, unrelated refactor]
Requirements: [user stories, expected behavior, contracts, privacy]
Acceptance: [specific tests and visual/error/security states]
Constraints: approved stack; no secret exposure, fake functionality, destructive changes, unauthorized installs/costs; no conflicting edits.
Before implementation: summarize plan, assumptions and blockers; ask for decisions if required. If approved in prompt and no blockers, implement only that task.
Verification: run relevant commands, report actual outputs, failures, skipped tests and limitations. Review diff. Explain data flow and main files in beginner-friendly language; update docs/task status appropriately.
Stop at phase gate, do not merge/deploy/start next phase without approval.
```

## Verification of skill usage
Record skill name/path, version or commit if discoverable, query/specific rule used, resulting design or technical choices and rejected incompatible suggestions. Confirm the skill is actually loaded; do not claim a run from README alone. Official docs before behavior changes: https://developers.cloudflare.com/workers/ ; https://supabase.com/docs ; https://vite.dev/guide/ ; https://hono.dev/docs/ ; https://ui.shadcn.com/docs ; https://motion.dev/docs ; https://www.geoapify.com/ ; https://www.w3.org/WAI/WCAG22/ .


---

<!-- Source: AGENTS.md -->

# Kinspace — standing coding-agent instructions
Read README.md, docs/DECISIONS.md and docs/TASKS.md first; read PRD, architecture, database, API, security, design and AI workflow relevant to the approved task. These docs are the source of truth once accepted; do not silently override conflicts. User is a second-year CSE student building a real product and learning full-stack.

1. Work only on the user-approved phase and task. Inspect Git state first, preserve user changes and existing files, identify risks before editing. One lead assistant/file scope per task. No unrelated rewrite, mass dependency upgrades, destructive reset, unapproved branch merge, push, deployment, paid plan, account setup, or production DB action. Ask if unclear.
2. Keep approved React/TS/Vite/Tailwind/shadcn/Motion, Hono/Cloudflare, Supabase stack; justify any change and seek approval. Use npm lockfile and exact compatible versions; read official docs and relevant installed trusted skills. Do not install arbitrary software/scripts or enable external access without review.
3. Use domain modules and shared runtime-neutral validation/math. Strict TypeScript, accessible components, semantic tokens, clean functions, purposeful comments, no duplicate logic. Do not duplicate TanStack Query server state in Zustand; isolate query keys/user cache. UI should be original Gen Z editorial/functional; no fake data or success in live workflows. Test fixtures clearly synthetic.
4. Security: verify access token and current scope at Hono plus RLS/DB constraints, minimum privileges, same-workspace FK, narrow transactional functions, private storage/realtime, no secrets in source/logs/browser. Never use a privileged client for ordinary requests. IOUs only two participants; personal travel expenses owner-only, neither group admin nor other account can access. Never mix IOU/workspace/personals.
5. Money: integer paise and safe API serialization, exact deterministic splits/payers, immutable financial versions/approvals, pending settlement excluded until recipient confirms, idempotency/concurrency, no duplicate provider bill/grocery/repair expense. Record real external payments only. No direct payment feature. Preserve history. All critical rules enforced DB-side, not only frontend.
6. Migrations version-controlled, local synthetic data and pgTAP; no production changes without explicit approval. Private Realtime invalidation only, rotate channel on membership revocation, verify reconnect and old subscriptions. Secure failure/empty/loading/offline/reconnect states.
7. Run actual relevant build/typecheck/lint/unit/integration/database/E2E checks after changes; review diff, mobile and dark/light UX for UI work. Do not fabricate passing tests, deployment or skill usage. If unable to run, report why and remaining risk.
8. At handoff state: changes, exact commands/results, screenshots where useful, security/accessibility checks, limitations, documentation updates, next recommended step. Explain flows and tradeoffs clearly for a beginner. Stop at acceptance gate; don't proceed without user review.


---

<!-- Source: .github/copilot-instructions.md -->

# Kinspace Copilot instructions
Follow root AGENTS.md and relevant docs/DECISIONS.md, TASKS.md, PRD.md, ARCHITECTURE.md, DATABASE.md, API.md, SECURITY.md and DESIGN_SYSTEM.md. Copilot is for focused implementation, completion, tests, documentation and review, not unrelated architecture changes. Respect owned file scopes and existing work. Match stack and shared schemas; use strict TypeScript, semantic tokens, accessible UI. Require integer-safe money, recipient-confirmed settlement, tenant isolation and private two-person IOUs; no secrets, fake status or privileged normal client. Verify with actual tests and report limitations. No unapproved installation, deletion, merges, deploy or next-phase implementation.
