import { createBrowserRouter } from 'react-router';
import { FoundationLayout, FoundationHome, FoundationStatus, NotFound } from './App';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <FoundationLayout />,
    children: [
      { index: true, element: <FoundationHome /> },
      { path: 'foundation/status', element: <FoundationStatus /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
