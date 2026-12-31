import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  CirclePlus,
  House,
  ListChecks,
  LockKeyhole,
  MapPin,
  MessageCircle,
  ReceiptText,
  RefreshCw,
  Scale,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { formatPaiseToInr, parsePaiseString } from '../../../others/shared/financial/money';
import type { DashboardSnapshot } from '../../../others/shared/schemas/dashboard';
import type { WorkspaceSummary } from '../../../others/shared/schemas/workspaces';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { billPaymentPercent, dashboardActions, workspaceTab } from './hub-overview';
import './hub-overview.css';

const money = (minor: string) => formatPaiseToInr(parsePaiseString(minor));

export function HubQuickActions({ spaces }: { spaces: readonly WorkspaceSummary[] }) {
  const activeSpaces = spaces.filter((space) => space.status === 'active');
  const [selectedId, setSelectedId] = useState('');
  const selected = activeSpaces.find((space) => space.id === selectedId) ?? activeSpaces[0];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="accent">
          <CirclePlus size={18} aria-hidden="true" /> Quick actions
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Quick actions"
        description="Choose a space to open its tools, or go directly to your private IOUs."
      >
        <div className="hub-quick-list">
          {selected ? (
            <>
              <Field label="Workspace">
                {(attrs) => (
                  <Select
                    {...attrs}
                    value={selected.id}
                    onChange={(event) => setSelectedId(event.target.value)}
                  >
                    {activeSpaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <DialogClose asChild>
                <Link
                  className="hub-quick-link"
                  to={workspaceTab(selected.id, 'expenses') + '&action=add'}
                >
                  <ReceiptText size={21} aria-hidden="true" />
                  <span>Add expense</span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </DialogClose>
              <DialogClose asChild>
                <Link
                  className="hub-quick-link"
                  to={workspaceTab(
                    selected.id,
                    selected.type === 'household' ? 'living' : 'travel',
                  )}
                >
                  {selected.type === 'household' ? (
                    <House size={21} aria-hidden="true" />
                  ) : (
                    <MapPin size={21} aria-hidden="true" />
                  )}
                  <span>
                    {selected.type === 'household' ? 'Bills, chores & groceries' : 'Plan your trip'}
                  </span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </DialogClose>
              <DialogClose asChild>
                <Link className="hub-quick-link" to={workspaceTab(selected.id, 'balances')}>
                  <Wallet size={21} aria-hidden="true" />
                  <span>Balances & settlements</span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </DialogClose>
            </>
          ) : (
            <p className="hub-panel-note">Create or join a workspace to access shared tools.</p>
          )}
          <DialogClose asChild>
            <Link className="hub-quick-link hub-quick-private" to="/ious">
              <LockKeyhole size={21} aria-hidden="true" />
              <span>Private IOUs</span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function HubOverview({
  data,
  loading,
  onRefresh,
}: {
  data: DashboardSnapshot | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const [showAllBalances, setShowAllBalances] = useState(false);
  const [showAllBills, setShowAllBills] = useState(false);
  const actions = data ? dashboardActions(data) : [];
  return (
    <section className="hub-overview" aria-labelledby="hub-overview-heading" aria-busy={loading}>
      <div className="hub-section-heading">
        <h2 id="hub-overview-heading">At a glance</h2>
        <div className="hub-overview-tools">
          <a className="hub-spaces-jump" href="#your-spaces">
            My spaces <ArrowRight size={14} aria-hidden="true" />
          </a>
          <Button variant="ghost" onClick={onRefresh} disabled={loading}>
            <RefreshCw
              className={loading ? 'hub-refreshing' : undefined}
              size={17}
              aria-hidden="true"
            />{' '}
            {loading ? 'Refreshing' : 'Refresh'}
          </Button>
        </div>
      </div>
      {data === null ? (
        loading ? (
          <div
            className="hub-bento hub-loading"
            role="status"
            aria-label="Loading dashboard overview"
          >
            <div className="hub-panel hub-skeleton" />
            <div className="hub-panel hub-skeleton" />
          </div>
        ) : (
          <div className="hub-panel hub-unavailable" role="status">
            <Bell size={22} aria-hidden="true" />
            <div>
              <h3>Overview unavailable</h3>
              <p>Refresh to retry. You can still open your workspaces below.</p>
            </div>
          </div>
        )
      ) : (
        <div className="hub-bento">
          <article className="hub-panel hub-focus-panel">
            <div className="hub-panel-head">
              <h3>
                <Bell size={19} aria-hidden="true" /> Your next actions
              </h3>
              <Link className="hub-icon-link" to="/activity" aria-label="Open activity">
                <ArrowUpRight size={21} aria-hidden="true" />
              </Link>
            </div>
            <div className="hub-focus-metric">
              <strong className="hub-metric tabular-nums">{actions.length}</strong>
              <span>{actions.length === 1 ? 'item' : 'items'} awaiting your action</span>
            </div>
            {actions.length ? (
              <ul className="hub-action-list">
                {actions.slice(0, 3).map((item) => {
                  const Icon =
                    item.kind === 'approval'
                      ? Scale
                      : item.kind === 'settlement'
                        ? Wallet
                        : ListChecks;
                  return (
                    <li key={item.id}>
                      <Link to={item.to}>
                        <span className="hub-row-icon">
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="hub-row-main">
                          <strong>{item.title}</strong>
                          <small>{item.detail}</small>
                        </span>
                        <ArrowRight size={17} aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="hub-focus-empty">
                <CheckCircle2 size={21} aria-hidden="true" /> No pending approvals, repayment
                confirmations or assigned chores in your overview.
              </p>
            )}
            <Link className="hub-focus-link" to="/activity">
              View activity & reminders <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>

          <article className="hub-panel hub-balances-panel">
            <div className="hub-panel-head">
              <h3>
                <Wallet size={19} aria-hidden="true" /> Your balances
              </h3>
            </div>
            {data.workspace_balances.length ? (
              <ul className="hub-balance-list">
                {(showAllBalances
                  ? data.workspace_balances
                  : data.workspace_balances.slice(0, 4)
                ).map((balance) => {
                  const net = parsePaiseString(balance.net_minor);
                  const Icon = balance.workspace_type === 'household' ? House : MapPin;
                  return (
                    <li key={balance.workspace_id}>
                      <Link to={workspaceTab(balance.workspace_id, 'balances')}>
                        <span className={`hub-row-icon hub-tone-${balance.workspace_type}`}>
                          <Icon size={19} aria-hidden="true" />
                        </span>
                        <span className="hub-row-main">
                          <strong>{balance.workspace_name}</strong>
                          <small>
                            {net > 0n ? 'You are owed' : net < 0n ? 'You owe' : 'Net balance'}
                          </small>
                        </span>
                        <span
                          className={`hub-balance-value ${net > 0n ? 'is-positive' : net < 0n ? 'is-negative' : ''}`}
                        >
                          {net > 0n ? (
                            <ArrowDownLeft size={14} aria-hidden="true" />
                          ) : net < 0n ? (
                            <ArrowUpRight size={14} aria-hidden="true" />
                          ) : null}
                          {formatPaiseToInr(net < 0n ? -net : net)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="hub-panel-note">Balances appear when you join a shared space.</p>
            )}
            {data.workspace_balances.length > 4 && (
              <button
                type="button"
                className="hub-text-button"
                aria-expanded={showAllBalances}
                onClick={() => setShowAllBalances(!showAllBalances)}
              >
                {showAllBalances
                  ? 'Show fewer'
                  : `Show all ${data.workspace_balances.length} spaces`}
              </button>
            )}
            <p className="hub-panel-note hub-privacy-note">
              <LockKeyhole size={14} aria-hidden="true" /> Each workspace stays separate. Private
              IOUs are not included.
            </p>
          </article>

          <article className="hub-panel hub-bills-panel">
            <div className="hub-panel-head">
              <h3>
                <ReceiptText size={19} aria-hidden="true" /> Bills to pay
              </h3>
              <span className="hub-period">{data.current_period}</span>
            </div>
            {data.upcoming_bills.length ? (
              <ul className="hub-bill-list">
                {(showAllBills ? data.upcoming_bills : data.upcoming_bills.slice(0, 3)).map(
                  (bill) => {
                    const percent = billPaymentPercent(bill.paid_minor, bill.expected_minor);
                    return (
                      <li key={bill.id}>
                        <Link to={workspaceTab(bill.workspace_id, 'living')}>
                          <div className="hub-bill-heading">
                            <span className="hub-row-main">
                              <strong>{bill.title}</strong>
                              <small>
                                {bill.workspace_name} · Due day {bill.due_day}
                              </small>
                            </span>
                            <span className="hub-bill-amount">
                              {money(bill.outstanding_minor)}
                              <small>remaining</small>
                            </span>
                          </div>
                          <progress
                            className="hub-bill-progress"
                            value={percent}
                            max={100}
                            aria-label={`${bill.title}: ${money(bill.paid_minor)} paid of ${money(bill.expected_minor)}`}
                          />
                          <div className="hub-bill-caption">
                            <span>{money(bill.paid_minor)} paid</span>
                            <span>{money(bill.expected_minor)} expected</span>
                          </div>
                        </Link>
                      </li>
                    );
                  },
                )}
              </ul>
            ) : (
              <p className="hub-panel-note">
                No unpaid or partially paid recurring bills in this period.
              </p>
            )}
            {data.upcoming_bills.length > 3 && (
              <button
                type="button"
                className="hub-text-button"
                aria-expanded={showAllBills}
                onClick={() => setShowAllBills(!showAllBills)}
              >
                {showAllBills ? 'Show fewer' : `Show all ${data.upcoming_bills.length} bills`}
              </button>
            )}
          </article>

          <div className="hub-mini-panels">
            <Link className="hub-panel hub-iou-panel hub-mini-panel" to="/ious">
              <span className="hub-mini-icon">
                <LockKeyhole size={21} aria-hidden="true" />
              </span>
              <span className="hub-mini-copy">
                <strong>Private IOUs</strong>
                <small>
                  {data.iou_counts.pending} pending · {data.iou_counts.active} active
                </small>
              </span>
              <strong className="hub-mini-number tabular-nums">
                {data.iou_counts.pending + data.iou_counts.active}
              </strong>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
            <Link className="hub-panel hub-travel-panel hub-mini-panel" to="/activity">
              <span className="hub-mini-icon">
                <CalendarDays size={21} aria-hidden="true" />
              </span>
              <span className="hub-mini-copy">
                <strong>Trip plans</strong>
                <small>
                  {data.upcoming_trips.length ? 'Open your trip plans' : 'No active trip plans'}
                </small>
              </span>
              <strong className="hub-mini-number tabular-nums">{data.upcoming_trips.length}</strong>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
            <Link className="hub-panel hub-mini-panel hub-chat-panel" to="/activity">
              <span className="hub-mini-icon">
                <MessageCircle size={21} aria-hidden="true" />
              </span>
              <span className="hub-mini-copy">
                <strong>Group updates</strong>
                <small>
                  {data.open_polls_count} open polls · {data.open_chores.length} open chores
                </small>
              </span>
              <span className="hub-mini-copy hub-unread">
                <strong className="hub-mini-number tabular-nums">
                  {data.unread_messages_count}
                </strong>
                <small>unread</small>
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
