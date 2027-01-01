# frontend/

React 19 + TypeScript (strict) single-page application bundled with Vite 8 and Tailwind CSS 4.

- **`index.html`**, **`vite.config.ts`**, **`tsconfig.json`** - HTML shell, build and TypeScript configuration.
- **`main.tsx`** — Entry point (fonts, CSS, `LazyMotion`, theme, toast, router, PWA registration).
- **`app/`** — Router (`router.tsx`), theme provider (`ThemeProvider.tsx`), foundation shell (`App.tsx`).
- **`components/`** — Reusable layout (`AppShell`, `SiteHeader`, `Brand`, `ThemeControl`, `NetworkStatusBanner`), UI primitives (`button`, `card`, `dialog`, `field`, `feedback`, `toast`, `brand-loader`), and motion helpers.
- **`features/`** — Screen modules grouped by domain: `marketing/`, `auth/`, `account/`, `dashboard/`, `workspaces/`, `money/`, `living/`, `travel/`, `communication/`, `ious/`, `legal/`, `foundation/`.
- **`lib/`** — Browser-only helpers (`motion.ts`, `motion-features.ts`, `offline-itinerary.ts`, `pwa.ts`, `utils.ts`).
- **`styles/`** — Design tokens (`tokens.css`), global styles, landing styles, Tailwind entry, and component kit CSS.

Start with [`others/docs/CODEBASE_GUIDE.md`](../others/docs/CODEBASE_GUIDE.md) for a walkthrough of routing, auth, and API requests.

- **`public/`** - [Static assets](public/README.md): photographs, logos, fonts, service worker and web manifest. The public URL structure is unchanged.
