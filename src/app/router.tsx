import { createBrowserRouter } from 'react-router';
import { BrandLoader } from '@/components/ui/brand-loader';
import { FoundationLayout, FoundationHome, FoundationStatus, NotFound } from './App';

function MarketingLoading() {
  return <BrandLoader variant="full" label="Loading Kinspace…" />;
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
    lazy: async () => ({ Component: (await import('@/features/auth/AuthPages')).AuthLayout }),
    HydrateFallback: MarketingLoading,
    children: [
      {
        path: '/sign-in',
        lazy: async () => ({ Component: (await import('@/features/auth/AuthPages')).SignIn }),
      },
      {
        path: '/auth/callback',
        lazy: async () => ({ Component: (await import('@/features/auth/AuthPages')).AuthCallback }),
      },
      {
        lazy: async () => ({ Component: (await import('@/features/auth/AuthPages')).Protected }),
        children: [
          {
            path: '/onboarding',
            lazy: async () => ({
              Component: (await import('@/features/auth/AuthPages')).Onboarding,
            }),
          },
          {
            path: '/account',
            lazy: async () => ({ Component: (await import('@/features/auth/AuthPages')).Account }),
          },
        ],
      },
    ],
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
        <main className="foundation-main layout-container">
          <NotFound />
        </main>
      </div>
    ),
  },
]);
