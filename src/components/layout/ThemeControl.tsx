import { Moon, Sun, Monitor } from 'lucide-react';
import { useTheme, type ThemePreference } from '@/app/theme-context';

const options = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const;

export function ThemeControl() {
  const { preference, setPreference } = useTheme();
  return (
    <div className="theme-control" role="group" aria-label="Color theme">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          type="button"
          key={value}
          aria-label={`${label} theme`}
          aria-pressed={preference === value}
          onClick={() => setPreference(value satisfies ThemePreference)}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
