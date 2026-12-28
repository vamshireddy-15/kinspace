# Kinspace — approved visual baseline

Accepted by Vamshi on 26 December 2026 after the Phase 1.2 UI/UX audit. This is the reviewed human-approved master (not an unreviewed skill-generated palette). See `others/docs/DESIGN_SYSTEM.md` for detailed guidance and `frontend/styles/tokens.css` for executable token values.

- Original Kinspace logo and wordmark, forest `#18443A`, cream `#E8F0DE`, pear `#D7EC96`, existing semantic travel/sand/lavender and light/dark variants. Do not replace the branding.
- Plus Jakarta Sans for display, Inter for body. Bold editorial headlines, deliberate photography and asymmetric marketing sections; functional app layouts with restrained accents.
- Preserve existing local illustrative apartment/travel WebP covers, no fake testimonials or records. Keep the component reference explicitly developmental.
- Existing reusable button, card, field, dialog/bottom sheet, feedback, workspace cover, avatar, checklist, progress and AppShell patterns. Use actual server state in product UI, not mock success.
- Keyboard access, focus visibility, 44px project touch target, accessible labels, contrast, reduced motion, mobile/tablet/desktop and both themes. Auth screens should reuse the system; no unsolicited redesign.
- UI/UX Pro Max informed the approved design and final audit. The accepted design supersedes incompatible automated style suggestions. Screen-specific overrides require a concrete usability reason and review.

## Redesigned visual baseline — 26 December 2026

Owner approved the redesigned landing page, documentary photography, branding, responsive layouts, and Warm Editorial Motion system (commits `f2769c0`, `2cf291f`, `7ee1326`):

- **Palette:** Forest `#18443A`, Cream `#E8F0DE`, Pear `#D7EC96`, warm paper ivory `#F6F7F1`, deeper pine-stage dark mode `#0D1512`, and selective **terracotta** (`#9E4427` light / `#EFA98E` dark) alongside Travel coastal blue and Private IOU lavender.
- **Photography:** 7 distinct local optimized WebP assets in `frontend/public/images/` (`hero-flat.webp` + `hero-flat-sm.webp`, `living.webp`, `cafe.webp`, `group-travel.webp`, `shared-living.webp`, `private-iou.webp`, `balcony.webp`), documented honestly in `frontend/public/images/CREDITS.md`.
- **Theme control:** Simplified to **Light (Sun)** and **Dark (Moon)** only; defaults to Light regardless of OS preference; migrates legacy `'system'` to `'light'`; animated circular View Transition API reveal + `layoutId` sliding pill; pinned top-right inside `AppShell.tsx` (`.app-topbar-actions`) on both desktop and mobile for all dashboard/workspace pages.
- **Motion & loading:** `LazyMotion` (`strict` mode, async `domMax`), `<MotionConfig reducedMotion="user">`, signature animated K-mark loader (`BrandLoader` + zero-CSP `index.html` boot splash), `HeroCollage` layered photography with cursor depth and dashed `<mask>` travel route, and 3 clearly illustrative local demos in `ProductShowcase.tsx`.
