import { CircleCheck, CircleAlert, Inbox, ShieldAlert, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandLoader } from './brand-loader';

export type FeedbackKind = 'empty' | 'loading' | 'error' | 'offline' | 'permission' | 'success';
const kinds = {
  empty: { icon: Inbox, label: 'Empty' },
  loading: { icon: Inbox, label: 'Loading' },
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
    <div
      className={`ui-feedback ui-feedback-${kind}`}
      aria-busy={kind === 'loading' || undefined}
      role={kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined}
    >
      <span className="ui-feedback-icon">
        {kind === 'loading' ? (
          <BrandLoader variant="compact" />
        ) : (
          <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
        )}
      </span>
      <div className="ui-feedback-body">
        <strong>{title}</strong>
        <p>{description}</p>
        {action && <div className="ui-feedback-action">{action}</div>}
      </div>
    </div>
  );
}

export function StatusLabel({ kind, children }: { kind: FeedbackKind; children?: ReactNode }) {
  const { icon: Icon, label } = kinds[kind];
  return (
    <span className={`ui-status ui-status-${kind}`}>
      {kind === 'loading' ? (
        <BrandLoader variant="compact" />
      ) : (
        <Icon size={15} aria-hidden="true" />
      )}
      {children ?? label}
    </span>
  );
}
