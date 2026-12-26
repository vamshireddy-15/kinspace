import { motion, useReducedMotion } from 'motion/react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '@/app/theme-context';
import { springSnappy } from '@/lib/motion';

const options = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const;

export function ThemeControl({ id = 'theme-pill' }: { id?: string }) {
  const { preference, setPreference } = useTheme();
  const reduced = useReducedMotion();
  return (
    <div className="theme-control" role="group" aria-label="Color theme">
      {options.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            type="button"
            key={value}
            aria-label={`${label} theme`}
            aria-pressed={active}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setPreference(value satisfies ThemePreference, {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              });
            }}
          >
            {active && (
              <motion.span
                layoutId={id}
                className="theme-control-pill"
                transition={reduced ? { duration: 0 } : springSnappy}
                aria-hidden="true"
              />
            )}
            <Icon size={16} aria-hidden="true" className="theme-control-icon" />
          </button>
        );
      })}
    </div>
  );
}
