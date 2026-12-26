import { Check, House, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';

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
  children,
}: {
  type: 'living' | 'travel';
  title: string;
  members: readonly string[];
  children?: ReactNode;
}) {
  const Icon = type === 'living' ? House : MapPin;
  return (
    <article className={`workspace-cover workspace-${type}`}>
      <div className="workspace-cover-photo">
        <img src={`/images/${type}.webp`} alt="" loading="lazy" width={1440} height={960} />
        <span className="workspace-cover-type">
          <Icon size={16} aria-hidden="true" />{' '}
          {type === 'living' ? 'Shared living' : 'Group travel'}
        </span>
      </div>
      <div className="workspace-cover-body">
        <h3>{title}</h3>
        <div className="workspace-cover-members">
          <AvatarStack names={members} />
          <span>{members.length} members</span>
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
        <strong>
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
  return (
    <ul className="workspace-checklist">
      {items.map((item) => (
        <li key={item.id}>
          <label>
            <input type="checkbox" checked={item.checked} onChange={() => onToggle(item.id)} />
            <span className="checklist-mark" aria-hidden="true">
              {item.checked && <Check size={15} strokeWidth={3} />}
            </span>
            <span className={item.checked ? 'is-complete' : undefined}>{item.label}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}
