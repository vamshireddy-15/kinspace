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
Skill workflow: after installation use UI/UX Pro Max design-system query "collaborative lifestyle app expressive bento" and targeted UX/React/shadcn searches. Review results against approved tokens; persist master only after approval, no --force without explicit permission. Keep approved master under others/design-system/kinspace/MASTER.md with targeted page overrides; others/docs/DESIGN_SYSTEM.md records requirements and links master, avoid divergent duplicates. Implement CSS semantic tokens in frontend/styles, not ad hoc hex. Inspect every implemented screen at representative mobile/desktop size in both themes; use Playwright screenshots for review.

### Phase 1.2 UI kit implementation map (draft for acceptance)

- Source of truth: `frontend/styles/tokens.css` semantic values + `frontend/styles/tailwind.css` mapping, self-hosted Inter/Plus Jakarta Sans, original light/dark logo variants. Theme control uses `system`, `light`, `dark` and stores only UI preference.
- Component references: `/foundation/ui` (palette, typography, buttons, modal/mobile sheet), `/foundation/ui/forms` (label/hint/error, native select, textarea, local validation), `/foundation/ui/states` (empty, loading, error, offline, permission, success, named statuses). Shared source in `frontend/components/ui` and `frontend/components/layout/AppShell.tsx`. Desktop sidebar and mobile bottom navigation are interactive development patterns, not real account workspaces. The Radix Dialog uses title, description, focus containment and close/escape; CSS adapts its presentation to mobile. Live product workflows will use real server state and permissions, not these example states.
- No separate design master persisted before the user's visual acceptance; future workspace-specific components are developed in their own approved feature tasks.

### Editorial refinement draft

Use photo-led workspace covers and asymmetrical editorial sections on marketing pages; keep practical app screens task-first. Licensed stock photographs are self-hosted as optimized WebP in `frontend/public/images`, with neutral home and destination defaults separate from marketing photography. They are not testimonials or representations of actual users; see `frontend/public/images/CREDITS.md`. WorkspaceCover, AvatarStack, ProgressMeter and Checklist are reusable local UI primitives; the component lab is synthetic and not persisted. Preserve forest, pear, cream, lavender and travel semantic tokens. No third-party image tracking or remote requests.

Final review (26 December 2026): preserve existing editorial brand; simplify duplicate visual messaging and preview decoration; skip-link and mobile focus spacing corrected; native touch targets and labels retained; explicit image dimensions and illustrative/no-live-data labels. See TASKS.md for 16 E2E passes, 24-case responsive audit and limits. Awaiting user acceptance; master not persisted.

## Accepted visual baseline — 26 December 2026

The user explicitly accepted the implementation and final quality audit. See [approved master](../design-system/kinspace/MASTER.md). Existing semantic tokens, fonts, visual direction, imagery and themes are now the baseline. No design changes made during acceptance.

## Interaction refinement (30 December 2026)

- Owner-requested native pear/forest cursors on fine-pointer devices, with browser fallbacks, standard text-editing and disabled cursors, and no cursor replacement in forced-colors mode. No pointer-following overlays or external assets.
- Landing feature links open the matching illustrative walkthrough; the sticky navigation indicates the currently viewed section; a footer link returns to the top.
- AppShell provides a searchable, focus-managed Quick navigation dialog using its existing permitted navigation items. Ctrl/Cmd+K is optional; touch and keyboard users can open it through the visible control. It searches page labels only, not user data.
- Existing visual baseline, compact authentication layout, reduced-motion policy and data boundaries are unchanged.

## Authenticated hub refinement

- Replace the small summary-pill strip with an accessible responsive bento overview: caller action queue, per-workspace balances, current-period recurring bill progress, separate private IOU count, trip plans and group updates. Use forest, pear, lavender and travel semantic colors; no new brand assets.
- Data comes exclusively from the existing authenticated dashboard and workspace APIs. No combined balance across spaces, no inferred personal bill liability, no private trip expenses or private IOU balances in shared cards. Unavailable snapshots display a retry state rather than fabricated zeroes.
- Quick actions use an active-workspace selector and existing routes. Add expense opens the original expense form after workspace authorization and cannot open it in archived workspaces. Closing the form clears the action parameter. No mutation is performed by navigation alone.
- Compact mobile layout, centered bottom-navigation labels, direct jump to workspace cards, reduced-motion support, visible text labels, payment-progress accessible names and keyboard-focusable controls.
