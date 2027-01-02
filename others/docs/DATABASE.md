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

## Implemented Phase 2.3 workspace schema (`20261226010000_workspaces.sql`)
- Private non-exposed schema `private` with `SECURITY DEFINER STABLE` (`search_path = ''`) helpers `is_active_member(uuid)`, `is_workspace_admin(uuid)`, `is_workspace_owner(uuid)` to prevent recursive RLS evaluation.
- Tables:
  - `public.workspaces`: `id`, `name` (2–80 trimmed), `type` (`'household' | 'trip'`), `description` (≤240 trimmed), `currency` (`'INR'`), `timezone`, `status` (`'active' | 'archived'`), `created_by`, timestamps.
  - `public.workspace_members`: stable `(workspace_id, user_id)` unique membership, `role` (`'owner' | 'admin' | 'member'`), `status` (`'active' | 'left' | 'removed'`), `display_name_snapshot`, partial unique index `workspace_one_active_owner_idx` enforcing exactly one active owner per workspace.
  - `public.workspace_invitations`: `token_hash` & `code_hash` (64-char SHA-256 hex digests, unique, excluded from column `SELECT` grants even for admins), `code_hint`, `label`, `max_uses`, `uses_count`, `expires_at`, `revoked_at`.
- RLS enabled on all three tables, zero `anon` grants, direct DML revoked from `authenticated`. All mutations execute through 10 narrow `SECURITY DEFINER` RPCs (`search_path = ''`, explicit `auth.uid()`, role checks, `FOR UPDATE` row locking): `create_workspace`, `update_workspace`, `set_workspace_status`, `create_workspace_invitation`, `revoke_workspace_invitation`, `redeem_workspace_invitation`, `update_member_role`, `transfer_workspace_ownership`, `remove_workspace_member`, `leave_workspace`.
- Database verification: `supabase/tests/database/workspaces.test.sql` (32 pgTAP assertions run in CI `database` job).

## Implemented Phase 3 shared money & private IOU schema (`20261227000000_money_and_ious.sql`)
- Composite unique `(workspace_id, id)` on `public.workspace_members` enforces same-workspace FK integrity across all financial tables.
- **Shared workspace money** (exact `bigint` paise, NO mutable balance table):
  - `public.expenses` (`idempotency_key` unique per workspace, `current_revision_id`), `public.expense_revisions` (immutable version rows), `public.expense_payers`, `public.expense_splits`, `public.expense_revision_approvals`, `public.settlements` (idempotent, recipient-only confirm/reject, sender-only cancel), `public.disputes`.
  - Transactional RPCs: `create_expense`, `propose_expense_revision`, `respond_expense_revision`, `record_settlement`, `respond_settlement`, `open_expense_dispute`, `resolve_expense_dispute`.
- **Standalone private 1-to-1 IOUs** (NO `workspace_id`, zero workspace-role overrides):
  - `public.ious` (SHA-256 `invite_token_hash` excluded from column `SELECT`), `public.iou_repayments` (idempotent, lender-only confirm/reject, overpayment rejected), `public.iou_events` (immutable audit trail).
  - RLS strictly `auth.uid() in (lender_id, borrower_id)`; no public user search or account enumeration.
  - Transactional RPCs: `create_iou_request`, `claim_and_accept_iou`, `cancel_or_reject_iou`, `record_iou_repayment`, `respond_iou_repayment`.
- Database verification: `supabase/tests/database/money_and_ious.test.sql` (24 pgTAP assertions run in CI `database` job).

## Implemented Phase 3.5 guest participants, due dates & reminders (`20261227010000_guests_and_reminders.sql`)
- `public.workspace_members` extended with nullable `user_id`, `participant_kind ('member' | 'guest')`, `role = 'guest'`, `status = 'archived'`, `created_by`, strict consistency check constraint, and partial unique index `workspace_unique_active_guest_name_idx` (case-insensitive trimmed unique active guest name per workspace). Guests have zero login/RLS/API access.
- `public.expense_revisions.due_on date` (optional repayment due date).
- `public.settlements.entry_mode ('bilateral' | 'guest_manual')` and status `'recorded_manual'`. Registered↔registered settlements remain strictly bilateral (`pending` → recipient `confirm`/`reject`).
- RPCs: `add_workspace_guest`, `rename_workspace_guest`, `archive_workspace_guest`, `record_guest_settlement` (rejects registered↔registered bypass with `42501 USE_BILATERAL_SETTLEMENT`), updated `create_expense` & `propose_expense_revision` (skips guest approval rows while keeping member approvals mandatory).
- Database verification: `supabase/tests/database/guests_and_reminders.test.sql` (16 pgTAP assertions run in CI `database` job).

## Planned Follow-Up: Phase 3.6 — Secure Guest Account Claiming
Not implemented as a shortcut in Phase 3.5 to avoid unsafe `user_id` overwrites or balance duplication. Required design:
1. Owner/admin generates a single-use, expiring, revocable **guest claim token** (SHA-256 hash stored, tied strictly to `(workspace_id, guest_member_id)`).
2. Authenticated claimant reviews the exact guest historical balance/splits and explicitly consents.
3. Transactional RPC rejects claiming if the user is already a member (or performs an explicit ledger merge across `expense_payers`, `expense_splits`, and `settlements` without double-counting), flips `participant_kind = 'member'`, records an immutable claim audit event, and revokes all remaining claim tokens.

## Implemented Phase 4 Shared Living schema (`20261227020000_shared_living.sql`)
- Household-only (`workspaces.type = 'household'` enforced by `private.require_active_household(uuid)`).
- Tables: `public.bill_templates`, `public.bill_payments` (unique `linked_expense_id` + idempotency key; supports partial provider payments), `public.chore_templates`, `public.chore_occurrences` (unique `(chore_template_id, due_on)`), `public.grocery_items` (`converted_expense_id` prevents duplicate conversion), `public.maintenance_requests` (unique `converted_expense_id`).
- RLS enabled on all 6 tables, zero `anon` grants, direct DML revoked; 10 transactional `SECURITY DEFINER` RPCs.
- Database verification: `supabase/tests/database/shared_living.test.sql` (20 pgTAP assertions; CI total rises to **104 pgTAP assertions**).
- Custom split forward migration (`20261227030000_living_custom_splits.sql`): extends `record_bill_payment`, `convert_groceries_to_expense`, and `convert_maintenance_to_expense` with `p_split_method text default 'equal'` (`equal`, `exact`, `percentage`, `shares`) without altering tables or historical records.

## Implemented Phase 5 Group Travel schema (`20261227040000_group_travel.sql`)
- Trip-only (`workspaces.type = 'trip'` enforced by `private.require_active_trip(uuid)`). Zero paid maps/travel APIs.
- Tables: `public.trip_details`, `public.trip_places` (`http://`/`https://` URL check), `public.trip_place_votes` (unique `(place_id, user_id)`), `public.trip_itinerary_days`, `public.trip_itinerary_items` (composite FKs + atomic `FOR UPDATE` reorder RPC), `public.trip_checklist_items` (`group` shared vs `personal` owner-only), `public.personal_trip_expenses` (**strictly `owner_user_id = (select auth.uid())` — zero workspace owner/admin overrides**).
- RLS enabled on all 7 tables, zero `anon` grants, direct DML revoked; 12 transactional `SECURITY DEFINER` RPCs.
- Database verification: `supabase/tests/database/group_travel.test.sql` (24 pgTAP assertions; CI total rises to **128 pgTAP assertions**).

## Implemented Phase 3.6 guest claiming & dashboard indexes (`20261227050000_guest_claiming_and_indexes.sql`)
- `public.guest_claim_invitations`: SHA-256 `token_hash` excluded from column `SELECT` grants; composite FK `(workspace_id, guest_member_id)`; RLS restricted to `is_workspace_admin`.
- RPCs: `create_guest_claim_invitation`, `revoke_guest_claim_invitation`, `preview_guest_claim` (privacy-safe historical count preview), `accept_guest_claim` (rejects existing members with `23505 ALREADY_MEMBER`, atomically flips `participant_kind = 'member'` preserving UUID and all historical expenses/settlements, revokes remaining tokens).
- Partial indexes for fast dashboard reads: `expense_rev_approvals_pending_member_idx` and `settlements_pending_recipient_idx`.
- Database verification: `supabase/tests/database/guest_claiming.test.sql` (12 pgTAP assertions; CI total rises to **140 pgTAP assertions**).

## Implemented Phase 6 Workspace Communication schema (`20261227060000_workspace_communication.sql`)
- Adds `workspaces.realtime_version` + `AFTER UPDATE` trigger on `workspace_members` rotating version whenever a member transitions from `'active'` to `'left'`/`'removed'`.
- Tables: `public.workspace_messages` (replies composite FK, unique `(workspace_id, sender_id, client_nonce)`, 10 msgs / 10s rate limit), `public.workspace_read_state` (strictly `user_id = auth.uid()`), `public.workspace_announcements` (admin/owner write only), `public.workspace_polls`, `public.workspace_poll_options`, `public.workspace_poll_votes` (unique `(poll_id, user_id)`).
- Private Realtime channel policy helper `private.can_access_workspace_channel(text)` enforces active membership AND current `realtime_version`; guarded `realtime.messages` policy creation applies where available.
- Zero `anon` grants, direct DML revoked, 7 narrow `SECURITY DEFINER` RPCs.
- Database verification: `supabase/tests/database/communication.test.sql` (18 pgTAP assertions; CI total rises to **158 pgTAP assertions**).

## Implemented Phase 7 Privacy, Preferences & Account Lifecycle (`20261228000000_privacy_and_account_lifecycle.sql`)
- `public.profiles` extended with `preferred_timezone` (default `'Asia/Kolkata'`), `deleted_at timestamptz`, `deletion_reason` (≤200 chars). Explicit column `UPDATE` grant extended to `preferred_timezone` only.
- `public.get_account_deletion_check()`: reports exact live counts of owned active workspaces, pending/active private IOUs, pending settlements, and pending expense revision approvals.
- `public.delete_my_account(p_confirm_phrase, p_reason)`: requires `'DELETE MY ACCOUNT'` AND fresh JWT (`iat <= 900s` when present); blocks deletion when any ownership or financial obligation remains open; deletes caller-only `personal_trip_expenses`, personal `trip_checklist_items`, and `workspace_read_state`; removes active memberships (triggering `realtime_version` rotation); anonymizes `display_name_snapshot`, `sender_name_snapshot`, `author_name_snapshot`, `created_by_name`, and `profiles.display_name` to preserve shared financial history intact.
- Database verification: `supabase/tests/database/privacy_lifecycle.test.sql` (12 pgTAP assertions; CI total rises to **170 pgTAP assertions**).

### Private profile photos

The private `profile-avatars` bucket stores a single WebP per active account at
`<user-id>/avatar.webp`. RLS permits only the caller's own fixed path; uploads,
replacement and removal use the Storage API with the caller's JWT. The bucket
limits file size to 350,000 bytes and MIME to image/webp. A deactivation trigger
requires removal through Storage before deactivation and clears the new profile
fields. Do not delete Storage metadata directly to remove a real image.

### Workspace appearance (pending hosted verification)

`20270101160352_workspace_appearance.sql` adds an allowlisted `workspaces.accent_color`
and private `workspace-covers` bucket (one WebP per workspace at `<workspace-id>/cover.webp`,
750,000 bytes maximum). The operation-aware Storage RLS permits current registered
members to read and active owners/admins to upload or delete in active workspaces.
Signed URLs, copy/move and anonymous access are not granted. Archived spaces retain
member-readable covers. `set_workspace_accent` rechecks ownership or admin status
under a workspace lock; no direct table UPDATE is granted. Covers are workspace-owned
and uploaded images are not automatically deleted when a member leaves or deactivates.
Verify Storage behavior and two-account revocation in the hosted development environment
before rollout; downloaded copies cannot be revoked retroactively.

### Private trip photo gallery (pending hosted verification)

`20270102062855_trip_photo_gallery.sql` adds a private `trip-photos` Storage bucket
with a 500,000-byte WebP limit and operation-aware policies. Allowed object names are
`<trip-id>/01.webp` through `12.webp`; the existing Storage object-path uniqueness
enforces a hard 12-photo quota without a counter or privileged upload client.
`private.trip_photo_allowed` checks active registered membership, an active profile,
trip type, archive state for mutations and uploader ownership for deletion unless
the caller is an owner/admin. `public.list_trip_photos` returns only authorized
metadata and permissions, not uploader identifiers or signed URLs. No UPDATE policy.
Content changes use Storage API only. Shared photos remain workspace-owned content
after account deactivation. The Worker checks the current object ID before reading or
deleting a slot; the separate Storage operation is not an atomic compare-and-delete,
so concurrent reuse of an emptied slot is a remaining edge case to verify before rollout.
