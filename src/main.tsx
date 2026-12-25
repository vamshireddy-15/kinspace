import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from './app/router';
import './styles/tokens.css';
import './styles/global.css';

const element = document.getElementById('root');
if (!element) throw new Error('Application root not found.');

createRoot(element).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
