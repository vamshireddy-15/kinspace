import { createContext, useContext } from 'react';

export type ThemePreference = 'light' | 'dark';
export type ResolvedTheme = ThemePreference;

export const themeContext = createContext<{
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference, origin?: { x: number; y: number }) => void;
} | null>(null);

export function useTheme() {
  const context = useContext(themeContext);
  if (!context) throw new Error('ThemeProvider is missing');
  return context;
}
