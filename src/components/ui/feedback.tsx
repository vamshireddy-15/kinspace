import { CircleCheck, CircleAlert, Inbox, LoaderCircle, ShieldAlert, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';

export type FeedbackKind = 'empty' | 'loading' | 'error' | 'offline' | 'permission' | 'success';
const kinds = {
  empty: { icon: Inbox, label: 'Empty' },
  loading: { icon: LoaderCircle, label: 'Loading' },
  error: { icon: CircleAlert, label: 'Error' },
  offline: { icon: WifiOff, label: 'Offline' },
  permission: { icon: ShieldAlert, label: 'Restricted' },
  success: { icon: CircleCheck, label: 'Success' },
};

export function Feedback({
  kind,
  title,
  description,
  action,
}: {
  kind: FeedbackKind;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const Icon = kinds[kind].icon;
  return (
    <div className={`ui-feedback ui-feedback-${kind}`} aria-busy={kind === 'loading' || undefined}>
      <span className="ui-feedback-icon">
        <Icon size={24} strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

export function StatusLabel({ kind, children }: { kind: FeedbackKind; children?: ReactNode }) {
  const { icon: Icon, label } = kinds[kind];
  return (
    <span className={`ui-status ui-status-${kind}`}>
      <Icon size={16} aria-hidden="true" />
      {children ?? label}
    </span>
  );
}
