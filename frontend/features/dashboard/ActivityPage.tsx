import {
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  Copy,
  Link2,
  LockKeyhole,
  MessageCircle,
  ReceiptText,
  RotateCw,
  Scale,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { formatPaiseToInr, parsePaiseString } from '../../../others/shared/financial/money';
import {
  buildReminderMessage,
  buildWhatsAppShareUrl,
  classifyDueStatus,
  dueBucketLabel,
} from '../../../others/shared/financial/reminders';
import type { DashboardSnapshot } from '../../../others/shared/schemas/dashboard';
import { AppShell } from '@/components/layout/AppShell';
import { PageEnter } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Feedback } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { WorkspaceApiError } from '@/features/workspaces/api';
import { hubNavItems } from '@/features/workspaces/Hub';
import { getDashboard } from './api';
import '@/features/money/money.css';
import '@/features/workspaces/workspaces.css';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ActivityPage() {
  const { session } = useAuth();
  const token = session?.access_token ?? '';
  const { notify } = useToast();
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    setRefreshing(true);
    try {
      setData(await getDashboard(token));
    } catch (err) {
      setError(err instanceof WorkspaceApiError ? err.message : 'Could not load activity.');
    } finally {
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function copyReminder(message: string) {
    try {
      await navigator.clipboard.writeText(message);
      notify({ kind: 'success', title: 'Reminder copied' });
    } catch {
      notify({ kind: 'error', title: 'Could not copy to clipboard' });
    }
  }

  const totalActionItems = data
    ? data.pending_approvals.length +
      data.pending_settlements.length +
      data.upcoming_bills.length +
      data.open_chores.length
    : 0;

  return (
    <AppShell context="Activity & reminders" items={hubNavItems}>
      <PageEnter>
        <div className="hub-header">
          <div className="hub-greeting-block">
            <p className="hub-eyebrow">Cross-space reminders</p>
            <h1>Activity & reminders</h1>
            <p className="hub-subtitle">
              Actionable approvals, settlements, due bills, chores, and invitations across your
              active spaces. All external reminders stay user-initiated.
            </p>
          </div>
          <Button variant="outline" loading={refreshing} onClick={() => void load()}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>

        {error && (
          <Feedback
            kind="error"
            title="Activity unavailable"
            description={error}
            action={
              <Button variant="outline" onClick={() => void load()}>
                Retry
              </Button>
            }
          />
        )}

        {!error && data === null && (
          <div className="hub-grid" aria-busy="true" aria-label="Loading activity">
            <div className="ws-skeleton-card" style={{ height: 180 }} />
            <div className="ws-skeleton-card" style={{ height: 180 }} />
          </div>
        )}

        {!error && data && (
          <div className="money-stack">
            {totalActionItems === 0 &&
              data.due_expenses.length === 0 &&
              data.active_invitations.length === 0 && (
                <Feedback
                  kind="empty"
                  title="You’re all caught up"
                  description="No pending approvals, settlements, unpaid bills, or open chores right now."
                  action={
                    <Button asChild>
                      <Link to="/hub">Open my workspaces</Link>
                    </Button>
                  }
                />
              )}

            {/* Pending approvals & settlements */}
            {(data.pending_approvals.length > 0 || data.pending_settlements.length > 0) && (
              <Card>
                <CardHeading>
                  <Scale size={18} className="inline mr-1.5" aria-hidden="true" />
                  Waiting on your action
                </CardHeading>
                <ul className="money-list">
                  {data.pending_approvals.map((item) => (
                    <li key={item.revision_id} className="money-row money-row-top">
                      <div>
                        <p className="money-title">Expense correction needs approval</p>
                        <p className="money-meta">{item.workspace_name}</p>
                      </div>
                      <Button asChild variant="outline">
                        <Link to={`/workspaces/${item.workspace_id}?tab=expenses`}>
                          Review <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      </Button>
                    </li>
                  ))}
                  {data.pending_settlements.map((s) => (
                    <li key={s.settlement_id} className="money-row money-row-top">
                      <div>
                        <p className="money-title tabular-nums">
                          Confirm payment of {formatPaiseToInr(parsePaiseString(s.amount_minor))}
                        </p>
                        <p className="money-meta">
                          {s.workspace_name} · {s.settled_on}
                        </p>
                      </div>
                      <Button asChild variant="outline">
                        <Link to={`/workspaces/${s.workspace_id}?tab=balances`}>
                          Confirm <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {/* Upcoming bills & open chores */}
            {(data.upcoming_bills.length > 0 || data.open_chores.length > 0) && (
              <Card>
                <CardHeading>
                  <ReceiptText size={18} className="inline mr-1.5" aria-hidden="true" />
                  Household bills & chores ({data.current_period})
                </CardHeading>
                <ul className="money-list">
                  {data.upcoming_bills.map((bill) => (
                    <li key={bill.id} className="money-row money-row-top">
                      <div>
                        <p className="money-title">{bill.title}</p>
                        <div className="money-meta tabular-nums">
                          <span className="ws-role-pill">{bill.workspace_name}</span>
                          <span>Due day {bill.due_day}</span>
                          <span className="money-negative font-semibold">
                            · Outstanding{' '}
                            {formatPaiseToInr(parsePaiseString(bill.outstanding_minor))}
                          </span>
                        </div>
                      </div>
                      <Button asChild variant="outline">
                        <Link to={`/workspaces/${bill.workspace_id}?tab=living`}>
                          Open bill <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      </Button>
                    </li>
                  ))}
                  {data.open_chores.map((chore) => (
                    <li key={chore.id} className="money-row money-row-top">
                      <div>
                        <p className="money-title">
                          <RotateCw size={14} className="inline mr-1.5" aria-hidden="true" />
                          {chore.title}
                        </p>
                        <div className="money-meta tabular-nums">
                          <span className="ws-role-pill">{chore.workspace_name}</span>
                          <span>Due {chore.due_on}</span>
                          {chore.assigned_to_me && (
                            <span className="ws-role-pill ws-role-owner">Assigned to you</span>
                          )}
                        </div>
                      </div>
                      <Button asChild variant="ghost">
                        <Link to={`/workspaces/${chore.workspace_id}?tab=living`}>Open</Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {/* Due-dated expense reminders (100% user-initiated) */}
            {data.due_expenses.length > 0 && (
              <Card>
                <CardHeading>
                  <Bell size={18} className="inline mr-1.5" aria-hidden="true" />
                  Due dates & shareable reminders
                </CardHeading>
                <p className="kit-caption">
                  Copy or open WhatsApp to send a polite note yourself. Kinspace never sends
                  messages automatically.
                </p>
                <ul className="money-list">
                  {data.due_expenses.map((exp) => {
                    const amt = parsePaiseString(exp.total_minor);
                    const bucket = classifyDueStatus({
                      dueOn: exp.due_on,
                      outstandingMinor: amt,
                      todayIso: todayIso(),
                    });
                    const msg = buildReminderMessage({
                      participantName: 'friend',
                      workspaceName: exp.workspace_name,
                      amountMinor: amt,
                      dueOn: exp.due_on,
                      status: bucket,
                    });
                    return (
                      <li key={exp.expense_id} className="money-row">
                        <div className="money-row-top">
                          <div>
                            <p className="money-title">{exp.title}</p>
                            <div className="money-meta tabular-nums">
                              <span
                                className={`ws-role-pill ${bucket === 'overdue' ? 'ws-role-admin' : ''}`}
                              >
                                {dueBucketLabel(bucket)} · {exp.due_on}
                              </span>
                              <span>{exp.workspace_name}</span>
                              <span>· {formatPaiseToInr(amt)}</span>
                            </div>
                          </div>
                          <div className="money-actions">
                            <Button variant="outline" onClick={() => void copyReminder(msg)}>
                              <Copy size={14} aria-hidden="true" /> Copy
                            </Button>
                            <Button asChild variant="ghost">
                              <a
                                href={buildWhatsAppShareUrl(msg)}
                                target="_blank"
                                rel="noreferrer noopener"
                              >
                                <MessageCircle size={14} aria-hidden="true" /> WhatsApp
                              </a>
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            {/* Upcoming trips & active invitations */}
            {(data.upcoming_trips.length > 0 || data.active_invitations.length > 0) && (
              <Card>
                <CardHeading>
                  <CalendarDays size={18} className="inline mr-1.5" aria-hidden="true" />
                  Trips & active invitations
                </CardHeading>
                <ul className="money-list">
                  {data.upcoming_trips.map((trip) => (
                    <li key={trip.workspace_id} className="money-row money-row-top">
                      <div>
                        <p className="money-title">{trip.workspace_name}</p>
                        <p className="money-meta tabular-nums">
                          <span className="ws-role-pill">{trip.lifecycle.replace('_', ' ')}</span>
                          {trip.start_date && <span>{trip.start_date}</span>}
                          {trip.destinations.length > 0 && (
                            <span>· {trip.destinations.join(', ')}</span>
                          )}
                        </p>
                      </div>
                      <Button asChild variant="outline">
                        <Link to={`/workspaces/${trip.workspace_id}?tab=travel`}>Open trip</Link>
                      </Button>
                    </li>
                  ))}
                  {data.active_invitations.map((inv) => (
                    <li key={inv.id} className="money-row money-row-top">
                      <div>
                        <p className="money-title">
                          <Link2 size={14} className="inline mr-1.5" aria-hidden="true" />
                          Invite active · {inv.workspace_name}
                        </p>
                        <p className="money-meta tabular-nums">
                          {inv.label ?? 'Workspace invite'} · {inv.uses_count}/{inv.max_uses} used
                        </p>
                      </div>
                      <Button asChild variant="ghost">
                        <Link to={`/workspaces/${inv.workspace_id}?tab=invitations`}>Manage</Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card>
              <div className="money-head-row">
                <div>
                  <CardHeading>Workspace communication</CardHeading>
                  <p className="kit-caption tabular-nums">
                    {data.unread_messages_count} unread message(s) · {data.open_polls_count} open
                    group poll(s) across your active workspaces.
                  </p>
                </div>
                <Button asChild variant="outline">
                  <Link to="/hub">Open chats</Link>
                </Button>
              </div>
            </Card>

            {/* Strictly separate private IOUs */}
            <Card>
              <div className="money-head-row">
                <div>
                  <CardHeading>
                    <LockKeyhole size={17} className="inline mr-1.5" aria-hidden="true" />
                    Private 1-to-1 IOUs
                  </CardHeading>
                  <p className="kit-caption">
                    Kept completely separate from workspace balances and activity.{' '}
                    {data.iou_counts.pending} pending · {data.iou_counts.active} active.
                  </p>
                </div>
                <Button asChild variant="outline">
                  <Link to="/ious">
                    <CheckCircle2 size={15} aria-hidden="true" /> Open Private IOUs
                  </Link>
                </Button>
              </div>
            </Card>
          </div>
        )}
      </PageEnter>
    </AppShell>
  );
}
