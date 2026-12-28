import { m, useReducedMotion } from 'motion/react';
import {
  Archive,
  ArrowRight,
  Bell,
  House,
  Layers,
  LockKeyhole,
  MapPin,
  Plus,
  Ticket,
  UserRound,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { formatPaiseToInr, parsePaiseString } from '../../../others/shared/financial/money';
import type { DashboardSnapshot } from '../../../others/shared/schemas/dashboard';
import {
  commonTimezones,
  labelForRole,
  labelForWorkspaceType,
  type WorkspaceSummary,
  type WorkspaceType,
} from '../../../others/shared/schemas/workspaces';
import { AppShell, type NavigationItem } from '@/components/layout/AppShell';
import { PageEnter } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { getDashboard } from '@/features/dashboard/api';
import { springSnappy } from '@/lib/motion';
import {
  WorkspaceApiError,
  createWorkspace,
  joinWorkspace,
  listWorkspaces,
  parseJoinInput,
} from './api';
import './workspaces.css';

export const hubNavItems: readonly NavigationItem[] = [
  { to: '/hub', label: 'My workspaces', icon: Layers, end: true },
  { to: '/activity', label: 'Activity', icon: Bell, end: true },
  { to: '/ious', label: 'Private IOUs', icon: LockKeyhole, end: true },
  { to: '/account', label: 'Account', icon: UserRound, end: true },
];

function greetingForNow(name: string | null | undefined): string {
  const hour = new Date().getHours();
  const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const clean = name?.trim();
  return clean ? `${base}, ${clean}` : base;
}

function coverForType(type: WorkspaceType): string {
  return type === 'household'
    ? '/images/features/shared-living.webp'
    : '/images/features/group-travel.webp';
}

export function Hub() {
  const { session, profile } = useAuth();
  const token = session?.access_token ?? '';
  const navigate = useNavigate();
  const { notify } = useToast();
  const reduced = useReducedMotion();

  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[] | null>(null);
  const [pulse, setPulse] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');

  // Create dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<WorkspaceType>('household');
  const [newDesc, setNewDesc] = useState('');
  const [newTz, setNewTz] = useState<string>('Asia/Kolkata');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');

  // Join dialog state
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const [data, dash] = await Promise.all([
        listWorkspaces(token),
        getDashboard(token).catch(() => null),
      ]);
      setWorkspaces(data);
      setPulse(dash);
    } catch (err) {
      setError(
        err instanceof WorkspaceApiError
          ? err.message
          : 'Could not load your workspaces. Check your connection and retry.',
      );
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeList = (workspaces ?? []).filter((w) => w.status === 'active');
  const archivedList = (workspaces ?? []).filter((w) => w.status === 'archived');
  const scopedList = filter === 'active' ? activeList : archivedList;
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const visible = trimmedSearch
    ? scopedList.filter(
        (w) =>
          w.name.toLowerCase().includes(trimmedSearch) ||
          (w.description ?? '').toLowerCase().includes(trimmedSearch),
      )
    : scopedList;

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (createBusy) return;
    const name = newName.trim();
    if (name.length < 2) {
      setCreateError('Give your workspace a name of at least 2 characters.');
      return;
    }
    setCreateBusy(true);
    setCreateError('');
    try {
      const created = await createWorkspace(token, {
        name,
        type: newType,
        description: newDesc.trim() ? newDesc.trim() : null,
        timezone: newTz,
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      notify({ kind: 'success', title: `Created ${created.name}` });
      void navigate(`/workspaces/${created.id}`);
    } catch (err) {
      setCreateError(
        err instanceof WorkspaceApiError ? err.message : 'Could not create workspace right now.',
      );
    } finally {
      setCreateBusy(false);
    }
  }

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    if (joinBusy) return;
    if (joinInput.trim().length < 6) {
      setJoinError('Paste an invite link or 8-character join code.');
      return;
    }
    setJoinBusy(true);
    setJoinError('');
    try {
      const result = await joinWorkspace(token, parseJoinInput(joinInput));
      setJoinOpen(false);
      setJoinInput('');
      notify({ kind: 'success', title: `Joined ${result.workspace_name}` });
      void navigate(`/workspaces/${result.workspace_id}`);
    } catch (err) {
      setJoinError(
        err instanceof WorkspaceApiError ? err.message : 'Could not join that workspace.',
      );
    } finally {
      setJoinBusy(false);
    }
  }

  return (
    <AppShell context="My workspaces" items={hubNavItems}>
      <PageEnter>
        <div className="hub-header">
          <div className="hub-greeting-block">
            <p className="hub-eyebrow">Your Kinspace hub</p>
            <h1>{greetingForNow(profile?.display_name)}</h1>
            <p className="hub-subtitle">
              Switch between shared flats and group trips, invite friends securely, and manage roles
              in one place.
            </p>
          </div>
          <div className="hub-actions">
            <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Ticket size={18} aria-hidden="true" /> Join workspace
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Join a workspace"
                description="Paste an invite link or enter the 8-character code shared by an owner or admin."
              >
                <form
                  className="ws-form"
                  onSubmit={(e) => {
                    void handleJoin(e);
                  }}
                >
                  <Field
                    label="Invite link or join code"
                    hint="Example: 7K3M-9Z2P or https://…/join/…"
                    error={joinError || undefined}
                  >
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={joinInput}
                        onChange={(e) => {
                          setJoinInput(e.target.value);
                          setJoinError('');
                        }}
                        placeholder="XXXX-XXXX or invite link"
                        autoFocus
                        disabled={joinBusy}
                      />
                    )}
                  </Field>
                  <div className="ws-dialog-actions">
                    <Button variant="ghost" disabled={joinBusy} onClick={() => setJoinOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" loading={joinBusy}>
                      {joinBusy ? 'Joining…' : 'Join workspace'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus size={18} aria-hidden="true" /> Create workspace
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Create a workspace"
                description="Choose a Shared Living flat or a Group Travel trip. You start as the owner."
              >
                <form
                  className="ws-form"
                  onSubmit={(e) => {
                    void handleCreate(e);
                  }}
                >
                  <div className="ws-type-picker" role="group" aria-label="Workspace type">
                    {(
                      [
                        {
                          key: 'household' as const,
                          icon: House,
                          title: 'Shared living',
                          desc: 'Flats, roommates & home base',
                        },
                        {
                          key: 'trip' as const,
                          icon: MapPin,
                          title: 'Group travel',
                          desc: 'Weekend trips & getaways',
                        },
                      ] as const
                    ).map(({ key, icon: Icon, title, desc }) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={newType === key}
                        className={
                          newType === key ? 'ws-type-option is-selected' : 'ws-type-option'
                        }
                        onClick={() => setNewType(key)}
                        disabled={createBusy}
                      >
                        <Icon size={19} aria-hidden="true" />
                        <strong>{title}</strong>
                        <small>{desc}</small>
                      </button>
                    ))}
                  </div>

                  <Field label="Workspace name" error={createError || undefined}>
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={newName}
                        maxLength={80}
                        onChange={(e) => {
                          setNewName(e.target.value);
                          setCreateError('');
                        }}
                        placeholder={
                          newType === 'household'
                            ? 'e.g., Flat 4B Indiranagar'
                            : 'e.g., Pondy Weekend'
                        }
                        disabled={createBusy}
                      />
                    )}
                  </Field>

                  <Field label="Description (optional)" hint="Up to 240 characters.">
                    {(attrs) => (
                      <Textarea
                        {...attrs}
                        rows={2}
                        maxLength={240}
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        placeholder="A short note for members…"
                        disabled={createBusy}
                      />
                    )}
                  </Field>

                  <Field label="Timezone" hint="Currency defaults to INR (₹).">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={newTz}
                        onChange={(e) => setNewTz(e.target.value)}
                        disabled={createBusy}
                      >
                        {commonTimezones.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>

                  <div className="ws-dialog-actions">
                    <Button
                      variant="ghost"
                      disabled={createBusy}
                      onClick={() => setCreateOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" loading={createBusy}>
                      {createBusy ? 'Creating…' : 'Create workspace'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {!error && pulse && activeList.length > 0 && (
          <section className="hub-pulse-strip" aria-label="Upcoming items and balances">
            <div className="hub-pulse-pills tabular-nums">
              <Link className="hub-pulse-pill" to="/activity">
                <Bell size={14} aria-hidden="true" />
                <span>
                  {pulse.pending_approvals.length + pulse.pending_settlements.length} awaiting
                  action
                </span>
              </Link>
              <Link className="hub-pulse-pill" to="/activity">
                <span>{pulse.upcoming_bills.length} due bills</span>
              </Link>
              <Link className="hub-pulse-pill" to="/activity">
                <span>{pulse.open_chores.length} open chores</span>
              </Link>
              <Link className="hub-pulse-pill" to="/activity">
                <span>{pulse.unread_messages_count} unread chats</span>
              </Link>
              <Link className="hub-pulse-pill" to="/activity">
                <span>{pulse.open_polls_count} open polls</span>
              </Link>
              <Link className="hub-pulse-pill" to="/activity">
                <span>{pulse.upcoming_trips.length} active trips</span>
              </Link>
              <Link className="hub-pulse-pill" to="/ious">
                <LockKeyhole size={14} aria-hidden="true" />
                <span>{pulse.iou_counts.pending + pulse.iou_counts.active} private IOUs</span>
              </Link>
            </div>
            {pulse.workspace_balances.some((b) => parsePaiseString(b.net_minor) !== 0n) && (
              <div className="hub-balance-row tabular-nums" aria-label="Per-workspace balances">
                {pulse.workspace_balances
                  .filter((b) => parsePaiseString(b.net_minor) !== 0n)
                  .map((b) => {
                    const net = parsePaiseString(b.net_minor);
                    return (
                      <Link
                        key={b.workspace_id}
                        to={`/workspaces/${b.workspace_id}?tab=balances`}
                        className={`ws-role-pill ${net > 0n ? 'ws-role-owner' : 'ws-role-admin'}`}
                      >
                        {b.workspace_name}: {net > 0n ? '+' : ''}
                        {formatPaiseToInr(net)}
                      </Link>
                    );
                  })}
              </div>
            )}
          </section>
        )}

        <div className="hub-toolbar">
          <div className="ws-segmented" role="group" aria-label="Filter workspaces by status">
            {(
              [
                { key: 'active' as const, label: 'Active', count: activeList.length },
                { key: 'archived' as const, label: 'Archived', count: archivedList.length },
              ] as const
            ).map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(tab.key)}
                  className={active ? 'ws-segmented-btn is-active' : 'ws-segmented-btn'}
                >
                  {active && (
                    <m.span
                      layoutId="hub-filter-pill"
                      className="ws-segmented-pill"
                      transition={reduced ? { duration: 0 } : springSnappy}
                      aria-hidden="true"
                    />
                  )}
                  <span className="ws-segmented-label">
                    {tab.label}
                    {workspaces !== null && (
                      <span className="ws-count-chip tabular-nums">{tab.count}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          {scopedList.length >= 2 && (
            <div className="w-full sm:w-64">
              <Input
                type="search"
                aria-label="Search workspaces"
                placeholder="Search spaces…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          )}
        </div>

        {error && (
          <Feedback
            kind="error"
            title="Could not load workspaces"
            description={error}
            action={
              <Button variant="outline" onClick={() => void load()}>
                Try again
              </Button>
            }
          />
        )}

        {!error && workspaces === null && (
          <div className="hub-grid" aria-busy="true" aria-label="Loading workspaces">
            <div className="ws-skeleton-card" />
            <div className="ws-skeleton-card" />
            <div className="ws-skeleton-card" />
          </div>
        )}

        {!error && workspaces !== null && visible.length === 0 && (
          <Feedback
            kind="empty"
            title={
              trimmedSearch
                ? 'No matching workspaces'
                : filter === 'active'
                  ? 'No active workspaces yet'
                  : 'No archived workspaces'
            }
            description={
              trimmedSearch
                ? `No spaces match "${searchQuery.trim()}". Try a different keyword or clear search.`
                : filter === 'active'
                  ? 'Create your first Shared Living flat or Group Travel trip, or join one with an invite link or code.'
                  : 'Workspaces archived by an owner will appear here in read-only mode.'
            }
            action={
              trimmedSearch ? (
                <Button variant="outline" onClick={() => setSearchQuery('')}>
                  Clear search
                </Button>
              ) : filter === 'active' ? (
                <div className="hub-actions">
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus size={17} aria-hidden="true" /> Create workspace
                  </Button>
                  <Button variant="outline" onClick={() => setJoinOpen(true)}>
                    <Ticket size={17} aria-hidden="true" /> Join with code
                  </Button>
                </div>
              ) : undefined
            }
          />
        )}

        {!error && workspaces !== null && visible.length > 0 && (
          <div className="hub-grid">
            {visible.map((ws) => {
              const Icon = ws.type === 'household' ? House : MapPin;
              return (
                <Link key={ws.id} to={`/workspaces/${ws.id}`} className="ws-card">
                  <div className="ws-card-media">
                    <img
                      src={coverForType(ws.type)}
                      alt=""
                      width={1248}
                      height={832}
                      loading="lazy"
                    />
                    <span className="ws-card-badge">
                      <Icon size={14} aria-hidden="true" />
                      {labelForWorkspaceType(ws.type)}
                    </span>
                  </div>
                  <div className="ws-card-body">
                    <div className="ws-card-title-row">
                      <h2>{ws.name}</h2>
                      <span className={`ws-role-pill ws-role-${ws.role}`}>
                        {labelForRole(ws.role)}
                      </span>
                    </div>
                    <p className="ws-card-desc">{ws.description ?? 'No description added yet.'}</p>
                    <div className="ws-card-meta">
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        {ws.status === 'archived' ? (
                          <>
                            <Archive size={14} aria-hidden="true" /> Archived
                          </>
                        ) : (
                          <>
                            <Users size={14} aria-hidden="true" />
                            {ws.member_count} {ws.member_count === 1 ? 'member' : 'members'}
                          </>
                        )}
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </PageEnter>
    </AppShell>
  );
}
