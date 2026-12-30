import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LazyMotion, MotionConfig } from 'motion/react';
import { RouterProvider } from 'react-router';
import { ToastProvider } from './components/ui/toast';
import { router } from './app/router';
import { ThemeProvider } from './app/ThemeProvider';
import { initPwaInstallListener, registerServiceWorker } from './lib/pwa';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/tailwind.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/landing.css';
import './styles/ui-kit.css';
import './styles/interactions.css';

initPwaInstallListener();
registerServiceWorker();

const loadMotionFeatures = () => import('./lib/motion-features').then((mod) => mod.default);

const element = document.getElementById('root');
if (!element) throw new Error('Application root not found.');

createRoot(element).render(
  <StrictMode>
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </ThemeProvider>
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
