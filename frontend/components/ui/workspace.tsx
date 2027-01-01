import { m, useReducedMotion } from 'motion/react';
import { Check, House, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import { springSnappy } from '@/lib/motion';
import { defaultWorkspaceCover } from '@/lib/workspace-cover';

export function AvatarStack({ names }: { names: readonly string[] }) {
  return (
    <div className="member-stack" role="img" aria-label={`Members: ${names.join(', ')}`}>
      {names.slice(0, 4).map((name, index) => (
        <span key={name} className={`member-avatar member-tone-${index % 4}`} aria-hidden="true">
          {name
            .trim()
            .split(/\s+/)
            .map((word) => word[0])
            .slice(0, 2)
            .join('')
            .toUpperCase()}
        </span>
      ))}
      {names.length > 4 && (
        <span className="member-avatar" aria-hidden="true">
          +{names.length - 4}
        </span>
      )}
    </div>
  );
}

export function WorkspaceCover({
  type,
  title,
  members,
  image,
  children,
}: {
  type: 'living' | 'travel';
  title: string;
  members: readonly string[];
  image?: string;
  children?: ReactNode;
}) {
  const Icon = type === 'living' ? House : MapPin;
  return (
    <article className={`workspace-cover workspace-${type}`}>
      <div className="workspace-cover-photo">
        <img
          src={image ?? defaultWorkspaceCover(type === 'living' ? 'household' : 'trip')}
          alt=""
          loading="lazy"
          width={1440}
          height={960}
        />
        <span className="workspace-cover-type">
          <Icon size={15} aria-hidden="true" />{' '}
          {type === 'living' ? 'Shared living' : 'Group travel'}
        </span>
      </div>
      <div className="workspace-cover-body">
        <h3>{title}</h3>
        <div className="workspace-cover-members">
          <AvatarStack names={members} />
          <span className="tabular-nums">{members.length} members</span>
        </div>
        {children}
      </div>
    </article>
  );
}

export function ProgressMeter({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total: number;
}) {
  const safeTotal = Math.max(1, total);
  const safeValue = Math.max(0, Math.min(value, total));
  return (
    <div className="progress-meter">
      <div>
        <span>{label}</span>
        <strong className="tabular-nums">
          {safeValue}/{total}
        </strong>
      </div>
      <progress aria-label={label} value={safeValue} max={safeTotal} />
    </div>
  );
}

export type ChecklistItem = { id: string; label: string; checked: boolean };

export function Checklist({
  items,
  onToggle,
}: {
  items: readonly ChecklistItem[];
  onToggle: (id: string) => void;
}) {
  const reduced = useReducedMotion();
  return (
    <ul className="workspace-checklist">
      {items.map((item) => (
        <li key={item.id}>
          <label className={item.checked ? 'is-checked' : undefined}>
            <input type="checkbox" checked={item.checked} onChange={() => onToggle(item.id)} />
            <m.span
              className="checklist-mark"
              aria-hidden="true"
              animate={reduced ? { scale: 1 } : { scale: item.checked ? [1, 1.18, 1] : 1 }}
              transition={reduced ? { duration: 0 } : springSnappy}
            >
              {item.checked && <Check size={14} strokeWidth={3} />}
            </m.span>
            <span className={item.checked ? 'is-complete' : undefined}>{item.label}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}
