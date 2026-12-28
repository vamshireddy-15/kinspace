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
