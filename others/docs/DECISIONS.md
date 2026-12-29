# Decision register

## Approved decisions through Phase 0.6
| ID | Decision |
| --- | --- |
| D01 | Name Kinspace; retained original K mark and lowercase wordmark; tagline “Life, better together.” as working copy. |
| D02 | Initial audience Indian students, roommates, young professionals and friend groups. English and INR initially; architecture allows future expansion. |
| D03 | One Supabase-authenticated account, unified workspace hub, many household/trip workspaces, isolated records. Google OAuth and verified email/password are supported; email confirmation and provider configuration are required before enabling public registration (owner request, 29 December 2026). |
| D04 | Invitations: expiring links and short join codes; owner/admin/member roles. |
| D05 | Organizer finalizes group decisions after votes; preserve decision history. |
| D06 | Shared expenses with multiple payers and equal, exact, percentage or share splits. External payments only, manually recorded; recipient confirms. No UPI deep link or gateway in V1. |
| D07 | Personal travel expenses owner-only; excluded from shared ledger and shared activity. |
| D08 | Onboarding short/skippable; deep-linked invite flow; adaptive mobile navigation, contextual add actions, lifecycle-aware trip overview. |
| D09 | React + Vite SPA and Hono Worker in one Cloudflare deployment; Supabase PostgreSQL/Auth/Storage/Realtime; free tiers initially, Supabase development environment per D14, candidate Geoapify + MapLibre behind provider adapter. |
| D10 | Member departure allowed with restricted relevant financial access; no access to new group activity. Money-changing corrections require affected-member approvals; original record preserved. Disputes visible and included in balances pending resolution. Archive read-only after completing settlements. |
| D11 | Gen Z expressive minimalism; original logo colours #18443A and #E8F0DE. Recommended pear accent #D7EC96, warm ivory, selective supporting hues, editorial landing and practical app; UI/UX Pro Max consulted during design. |
| D12 | Planning and implementation in separate chats; Codex primary engineering, Antigravity UI/UX, Copilot targeted fixes/review; shared repo docs, one lead editor per task. |
| D14 | Use hosted Supabase for development and reserve a separate future production project. Run migration and policy tests on disposable GitHub Actions runners. No Docker requirement on developer laptops. |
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
