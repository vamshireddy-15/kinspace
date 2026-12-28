import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { themeContext, type ThemePreference } from './theme-context';

const storageKey = 'kinspace.theme';

function readPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === 'dark') return 'dark';
    if (value === 'system') localStorage.setItem(storageKey, 'light');
  } catch {
    /* Browser storage can be disabled. */
  }
  return 'light';
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference);
  const resolved = preference;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#0D1512' : '#F6F7F1');
    }
  }, [resolved]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, preference);
    } catch {
      /* Preference remains usable for this session. */
    }
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference, origin?: { x: number; y: number }) => {
    const doc = document as ViewTransitionDocument;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce || !origin) {
      setPreferenceState(next);
      return;
    }
    document.documentElement.style.setProperty('--ks-theme-x', `${origin.x}px`);
    document.documentElement.style.setProperty('--ks-theme-y', `${origin.y}px`);
    doc.startViewTransition(() => {
      flushSync(() => setPreferenceState(next));
    });
  }, []);

  return (
    <themeContext.Provider value={{ preference, resolved, setPreference }}>
      {children}
    </themeContext.Provider>
  );
}
