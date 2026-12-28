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
    path: '/privacy',
    lazy: async () => ({
      Component: (await import('@/features/legal/LegalPages')).PrivacyPolicyPage,
    }),
    HydrateFallback: MarketingLoading,
  },
  {
    path: '/terms',
    lazy: async () => ({
      Component: (await import('@/features/legal/LegalPages')).TermsPage,
    }),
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
        path: '/join/:token',
        lazy: async () => ({
          Component: (await import('@/features/workspaces/JoinInvite')).JoinInvite,
        }),
      },
      {
        path: '/ious/invite/:token',
        lazy: async () => ({
          Component: (await import('@/features/ious/JoinIouInvite')).JoinIouInvite,
        }),
      },
      {
        path: '/claim-guest/:token',
        lazy: async () => ({
          Component: (await import('@/features/workspaces/ClaimGuest')).ClaimGuest,
        }),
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
        ],
      },
    ],
  },
  {
    lazy: async () => ({
      Component: (await import('@/features/auth/AuthPages')).WorkspaceAuthLayout,
    }),
    HydrateFallback: MarketingLoading,
    children: [
      {
        lazy: async () => ({ Component: (await import('@/features/auth/AuthPages')).Protected }),
        children: [
          {
            path: '/account',
            lazy: async () => ({
              Component: (await import('@/features/account/AccountSettingsPage'))
                .AccountSettingsPage,
            }),
          },
          {
            path: '/hub',
            lazy: async () => ({ Component: (await import('@/features/workspaces/Hub')).Hub }),
          },
          {
            path: '/activity',
            lazy: async () => ({
              Component: (await import('@/features/dashboard/ActivityPage')).ActivityPage,
            }),
          },
          {
            path: '/workspaces/:id',
            lazy: async () => ({
              Component: (await import('@/features/workspaces/WorkspaceView')).WorkspaceView,
            }),
          },
          {
            path: '/ious',
            lazy: async () => ({
              Component: (await import('@/features/ious/IousPage')).IousPage,
            }),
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
