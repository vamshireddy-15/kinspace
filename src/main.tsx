import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { RouterProvider } from 'react-router';
import { ToastProvider } from './components/ui/toast';
import { router } from './app/router';
import { ThemeProvider } from './app/ThemeProvider';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/tailwind.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/landing.css';
import './styles/ui-kit.css';

const element = document.getElementById('root');
if (!element) throw new Error('Application root not found.');

createRoot(element).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  </StrictMode>,
);
