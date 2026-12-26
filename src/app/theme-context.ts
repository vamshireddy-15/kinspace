import { createContext, useContext } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = Exclude<ThemePreference, 'system'>;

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
