import { createBrowserRouter } from 'react-router';
import { FoundationLayout, FoundationHome, FoundationStatus, NotFound } from './App';

function MarketingLoading() {
  return (
    <main className="foundation-shell">
      <p role="status">Loading Kinspace…</p>
    </main>
  );
}

export const router = createBrowserRouter([
  {
    path: '/foundation/ui/:section?',
    lazy: async () => ({ Component: (await import('@/features/foundation/UiKit')).UiKit }),
    HydrateFallback: MarketingLoading,
  },
  {
    path: '/',
    lazy: async () => ({ Component: (await import('@/features/marketing/Landing')).Landing }),
    HydrateFallback: MarketingLoading,
  },
  {
    path: '/sign-in',
    lazy: async () => ({ Component: (await import('@/features/marketing/Landing')).SignInPreview }),
    HydrateFallback: MarketingLoading,
  },
  {
    path: '/foundation',
    element: <FoundationLayout />,
    children: [
      { index: true, element: <FoundationHome /> },
      { path: 'status', element: <FoundationStatus /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '*',
    element: (
      <div className="foundation-shell">
        <NotFound />
      </div>
    ),
  },
]);
