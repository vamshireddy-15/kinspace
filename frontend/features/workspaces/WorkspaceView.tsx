import { m, useReducedMotion } from 'motion/react';
import {
  Archive,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  House,
  Link2,
  LogOut,
  MapPin,
  MessageSquare,
  ReceiptText,
  RotateCcw,
  Scale,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  commonTimezones,
  labelForRole,
  labelForWorkspaceType,
  type CreatedInvitation,
  type WorkspaceInvitation,
  type WorkspaceMember,
  type WorkspaceSummary,
} from '../../../others/shared/schemas/workspaces';
import { AppShell } from '@/components/layout/AppShell';
import { PageEnter } from '@/components/motion/primitives';
import { BrandLoader } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { springSnappy } from '@/lib/motion';
import { useWorkspaceCover } from './WorkspaceCover';
import { WorkspaceAppearanceEditor } from './WorkspaceAppearanceEditor';
import {
  WorkspaceApiError,
  addGuest,
  createInvitation,
  getWorkspaceDetail,
  leaveWorkspace,
  listInvitations,
  listWorkspaces,
  removeMember,
  renameGuest,
  revokeInvitation,
  setGuestArchived,
  setWorkspaceArchived,
  transferOwnership,
  updateMemberRole,
  updateWorkspace,
  type WorkspaceDetail,
} from './api';
import { ChatPanel } from '@/features/communication/ChatPanel';
import { createGuestClaimLink } from '@/features/dashboard/api';
import { LivingPanel } from '@/features/living/LivingPanel';
import { BalancesPanel, ExpensesPanel } from '@/features/money/WorkspaceMoney';
import { TravelPanel } from '@/features/travel/TravelPanel';
import { hubNavItems } from './Hub';
import './workspaces.css';

type TabKey =
  | 'overview'
  | 'chat'
  | 'living'
  | 'travel'
  | 'expenses'
  | 'balances'
  | 'members'
  | 'invitations'
  | 'settings';

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(iso));
}

function initialsFor(label: string | null | undefined): string {
  const clean = label?.trim();
  if (!clean) return 'M';
  return clean
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function inviteStatus(inv: WorkspaceInvitation): 'active' | 'revoked' | 'expired' | 'used' {
  if (inv.revoked_at) return 'revoked';
  if (new Date(inv.expires_at).getTime() <= Date.now()) return 'expired';
  if (inv.uses_count >= inv.max_uses) return 'used';
  return 'active';
}

const validTabs: readonly TabKey[] = [
  'overview',
  'chat',
  'living',
  'travel',
  'expenses',
  'balances',
  'members',
  'invitations',
  'settings',
];

function parseTabParam(raw: string | null): TabKey {
  return validTabs.includes(raw as TabKey) ? (raw as TabKey) : 'overview';
}

export function WorkspaceView() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const token = session?.access_token ?? '';
  const navigate = useNavigate();
  const { notify } = useToast();
  const reduced = useReducedMotion();

  const [detail, setDetail] = useState<WorkspaceDetail | null>(null);
  const [allWorkspaces, setAllWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [tab, setTabState] = useState<TabKey>(() => parseTabParam(searchParams.get('tab')));
  const setTab = useCallback(
    (next: TabKey | ((cur: TabKey) => TabKey)) => {
      setTabState((cur) => {
        const resolved = typeof next === 'function' ? next(cur) : next;
        if (resolved !== cur)
          setSearchParams(resolved === 'overview' ? {} : { tab: resolved }, { replace: true });
        return resolved;
      });
    },
    [setSearchParams],
  );
  const [claimReveal, setClaimReveal] = useState<{ guestName: string; path: string } | null>(null);
  const [unreadChat, setUnreadChat] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Settings state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTz, setEditTz] = useState('Asia/Kolkata');
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Invite creation state
  const [invLabel, setInvLabel] = useState('');
  const [invExpiry, setInvExpiry] = useState('168');
  const [invMaxUses, setInvMaxUses] = useState('10');
  const [invBusy, setInvBusy] = useState(false);
  const [invError, setInvError] = useState('');
  const [revealed, setRevealed] = useState<CreatedInvitation | null>(null);
  const [copiedField, setCopiedField] = useState<'link' | 'code' | null>(null);

  // Confirm dialogs
  const [confirmRemove, setConfirmRemove] = useState<WorkspaceMember | null>(null);
  const [confirmTransfer, setConfirmTransfer] = useState<WorkspaceMember | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [guestDialogOpen, setGuestDialogOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestError, setGuestError] = useState('');
  const [renamingGuest, setRenamingGuest] = useState<WorkspaceMember | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError(null);
    try {
      const [wsDetail, list] = await Promise.all([
        getWorkspaceDetail(token, id),
        listWorkspaces(token).catch(() => []),
      ]);
      setDetail(wsDetail);
      setAllWorkspaces(list);
      setEditName(wsDetail.workspace.name);
      setEditDesc(wsDetail.workspace.description ?? '');
      setEditTz(wsDetail.workspace.timezone);

      if (wsDetail.workspace.role === 'owner' || wsDetail.workspace.role === 'admin') {
        const invs = await listInvitations(token, id).catch(() => []);
        setInvitations(invs);
      } else {
        setInvitations([]);
        setTab((current) =>
          current === 'invitations' || current === 'settings' ? 'overview' : current,
        );
      }
    } catch (err) {
      setDetail(null);
      setError(
        err instanceof WorkspaceApiError
          ? err.message
          : 'Could not load this workspace. It may not exist or you may not have access.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, id]);

  useEffect(() => {
    setRevealed(null);
    setClaimReveal(null);
    void loadWorkspace();
  }, [loadWorkspace]);

  const ws = detail?.workspace;
  const cover = useWorkspaceCover(token, ws?.id === id ? id : '', ws?.type ?? 'household');
  const role = ws?.role;
  const isOwner = role === 'owner';
  const isAdmin = role === 'owner' || role === 'admin';
  const isArchived = ws?.status === 'archived';

  async function copyText(text: string, field: 'link' | 'code') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
      notify({
        kind: 'success',
        title: field === 'link' ? 'Invite link copied' : 'Join code copied',
      });
    } catch {
      notify({ kind: 'error', title: 'Copy failed — select and copy manually' });
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!ws || saveBusy) return;
    if (editName.trim().length < 2) {
      setSaveError('Workspace name must be at least 2 characters.');
      return;
    }
    setSaveBusy(true);
    setSaveError('');
    try {
      await updateWorkspace(token, ws.id, {
        name: editName.trim(),
        description: editDesc.trim() ? editDesc.trim() : null,
        timezone: editTz,
      });
      notify({ kind: 'success', title: 'Workspace settings saved' });
      await loadWorkspace();
    } catch (err) {
      setSaveError(err instanceof WorkspaceApiError ? err.message : 'Could not save settings.');
    } finally {
      setSaveBusy(false);
    }
  }

  async function handleCreateInvite(e: FormEvent) {
    e.preventDefault();
    if (!ws || invBusy) return;
    const maxUses = Number.parseInt(invMaxUses, 10);
    const expiry = Number.parseInt(invExpiry, 10);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100) {
      setInvError('Max uses must be between 1 and 100.');
      return;
    }
    setInvBusy(true);
    setInvError('');
    try {
      const created = await createInvitation(token, ws.id, {
        label: invLabel.trim() ? invLabel.trim() : null,
        expires_in_hours: expiry,
        max_uses: maxUses,
      });
      setRevealed(created);
      setInvLabel('');
      notify({ kind: 'success', title: 'Invitation created' });
      setInvitations(await listInvitations(token, ws.id));
    } catch (err) {
      setInvError(err instanceof WorkspaceApiError ? err.message : 'Could not create invitation.');
    } finally {
      setInvBusy(false);
    }
  }

  async function handleRevoke(inviteId: string) {
    if (!ws) return;
    try {
      await revokeInvitation(token, ws.id, inviteId);
      notify({ kind: 'success', title: 'Invitation revoked' });
      setInvitations(await listInvitations(token, ws.id));
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not revoke invitation',
      });
    }
  }

  async function handleRoleChange(member: WorkspaceMember, nextRole: 'admin' | 'member') {
    if (!ws) return;
    try {
      await updateMemberRole(token, ws.id, member.id, nextRole);
      notify({ kind: 'success', title: `Updated role to ${labelForRole(nextRole)}` });
      await loadWorkspace();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not update role',
      });
    }
  }

  async function handleRemoveConfirm() {
    if (!ws || !confirmRemove || actionBusy) return;
    setActionBusy(true);
    try {
      await removeMember(token, ws.id, confirmRemove.id);
      setConfirmRemove(null);
      notify({ kind: 'success', title: 'Member removed' });
      await loadWorkspace();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not remove member',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTransferConfirm() {
    if (!ws || !confirmTransfer || actionBusy) return;
    setActionBusy(true);
    try {
      await transferOwnership(token, ws.id, confirmTransfer.id);
      setConfirmTransfer(null);
      notify({ kind: 'success', title: 'Ownership transferred' });
      await loadWorkspace();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not transfer ownership',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLeaveConfirm() {
    if (!ws || actionBusy) return;
    setActionBusy(true);
    try {
      await leaveWorkspace(token, ws.id);
      setConfirmLeave(false);
      notify({ kind: 'success', title: `Left ${ws.name}` });
      void navigate('/hub', { replace: true });
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not leave workspace',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleArchiveConfirm() {
    if (!ws || actionBusy) return;
    setActionBusy(true);
    try {
      await setWorkspaceArchived(token, ws.id, !isArchived);
      setConfirmArchive(false);
      notify({
        kind: 'success',
        title: isArchived ? 'Workspace restored' : 'Workspace archived',
      });
      await loadWorkspace();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not update status',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAddGuest(e: FormEvent) {
    e.preventDefault();
    if (!ws || actionBusy) return;
    const clean = guestName.trim();
    if (!clean) {
      setGuestError('Enter a guest display name.');
      return;
    }
    setActionBusy(true);
    setGuestError('');
    try {
      await addGuest(token, ws.id, clean);
      setGuestName('');
      setGuestDialogOpen(false);
      notify({ kind: 'success', title: `Added guest ${clean}` });
      await loadWorkspace();
    } catch (err) {
      setGuestError(err instanceof WorkspaceApiError ? err.message : 'Could not add guest.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRenameGuest(e: FormEvent) {
    e.preventDefault();
    if (!ws || !renamingGuest || actionBusy) return;
    const clean = renameValue.trim();
    if (!clean) return;
    setActionBusy(true);
    try {
      await renameGuest(token, ws.id, renamingGuest.id, clean);
      setRenamingGuest(null);
      notify({ kind: 'success', title: 'Guest renamed' });
      await loadWorkspace();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not rename guest',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleToggleGuestArchive(guest: WorkspaceMember) {
    if (!ws) return;
    const nextArchived = guest.status !== 'archived';
    try {
      await setGuestArchived(token, ws.id, guest.id, nextArchived);
      notify({
        kind: 'success',
        title: nextArchived ? 'Guest archived (history preserved)' : 'Guest restored',
      });
      await loadWorkspace();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not update guest',
      });
    }
  }

  const sidebarExtra =
    allWorkspaces.length > 0 ? (
      <div className="ws-switcher" aria-label="Switch workspace">
        <p className="ws-switcher-label">Your spaces</p>
        {allWorkspaces.slice(0, 6).map((item) => {
          const Icon = item.type === 'household' ? House : MapPin;
          return (
            <Link
              key={item.id}
              to={`/workspaces/${item.id}`}
              className={item.id === id ? 'ws-switcher-link is-current' : 'ws-switcher-link'}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </div>
    ) : null;

  const availableTabs: { key: TabKey; label: string; icon: typeof Users; badge?: number }[] = [
    { key: 'overview', label: 'Overview', icon: ws?.type === 'trip' ? MapPin : House },
    {
      key: 'chat',
      label: 'Chat',
      icon: MessageSquare,
      ...(unreadChat > 0 ? { badge: unreadChat } : {}),
    },
    ...(ws?.type === 'household' ? [{ key: 'living' as const, label: 'Living', icon: House }] : []),
    ...(ws?.type === 'trip' ? [{ key: 'travel' as const, label: 'Travel', icon: MapPin }] : []),
    { key: 'expenses', label: 'Expenses', icon: ReceiptText },
    { key: 'balances', label: 'Balances', icon: Scale },
    { key: 'members', label: 'Members', icon: Users },
    ...(isAdmin
      ? [
          { key: 'invitations' as const, label: 'Invitations', icon: Link2 },
          { key: 'settings' as const, label: 'Settings', icon: Settings },
        ]
      : []),
  ];

  return (
    <AppShell
      context={ws ? labelForWorkspaceType(ws.type) : 'Workspace'}
      items={hubNavItems}
      sidebarExtra={sidebarExtra}
    >
      <PageEnter>
        <div className="mb-4">
          <Link className="auth-back" to="/hub">
            <ArrowLeft size={16} aria-hidden="true" /> All workspaces
          </Link>
        </div>

        {loading && (
          <BrandLoader
            variant="inline"
            label="Loading workspace…"
            detail="Fetching membership and details securely."
          />
        )}

        {!loading && error && (
          <Feedback
            kind="permission"
            title="Workspace unavailable"
            description={error}
            action={
              <div className="hub-actions">
                <Button asChild>
                  <Link to="/hub">Back to my workspaces</Link>
                </Button>
                <Button variant="outline" onClick={() => void loadWorkspace()}>
                  Retry
                </Button>
              </div>
            }
          />
        )}

        {!loading && !error && detail && ws && (
          <>
            <div className="ws-hero" data-accent={ws.accent_color ?? 'forest'}>
              <div className="ws-hero-media">
                <img src={cover.src} alt="" width={1440} height={960} />
                <div className="ws-hero-scrim" aria-hidden="true" />
              </div>
              <div className="ws-hero-content">
                <div>
                  <div className="ws-hero-pills">
                    <span className="ws-hero-pill">{labelForWorkspaceType(ws.type)}</span>
                    <span className="ws-hero-pill">{labelForRole(ws.role)}</span>
                    {isArchived && <span className="ws-hero-pill">Archived · Read-only</span>}
                  </div>
                  <h1>{ws.name}</h1>
                </div>
                {isAdmin && !isArchived && (
                  <Button variant="accent" onClick={() => setTab('invitations')}>
                    <UserPlus size={16} aria-hidden="true" /> Invite people
                  </Button>
                )}
              </div>
            </div>

            <div className="ws-tabs" role="tablist" aria-label="Workspace sections">
              {availableTabs.map(({ key, label, icon: Icon, badge }) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setTab(key)}
                    className={active ? 'ws-segmented-btn is-active' : 'ws-segmented-btn'}
                  >
                    {active && (
                      <m.span
                        layoutId="workspace-tab-pill"
                        className="ws-segmented-pill"
                        transition={reduced ? { duration: 0 } : springSnappy}
                        aria-hidden="true"
                      />
                    )}
                    <span className="ws-segmented-label">
                      <Icon size={15} aria-hidden="true" />
                      {label}
                      {badge !== undefined && badge > 0 && (
                        <span className="ws-count-chip tabular-nums">{badge}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {tab === 'overview' && (
              <div className="ws-overview-grid">
                <Card>
                  <CardHeading>Workspace details</CardHeading>
                  <p>{ws.description ?? 'No description added yet.'}</p>
                  <dl className="ws-facts">
                    <div className="ws-fact">
                      <dt>Members</dt>
                      <dd className="tabular-nums">{ws.member_count}</dd>
                    </div>
                    <div className="ws-fact">
                      <dt>Your role</dt>
                      <dd>{labelForRole(ws.role)}</dd>
                    </div>
                    <div className="ws-fact">
                      <dt>Currency</dt>
                      <dd>{ws.currency} (₹)</dd>
                    </div>
                    <div className="ws-fact">
                      <dt>Timezone</dt>
                      <dd>{ws.timezone}</dd>
                    </div>
                  </dl>
                </Card>

                <Card>
                  <CardHeading>What is live in this space</CardHeading>
                  <p className="kit-caption">
                    Shared expenses, balances, settlements, guest participants, and{' '}
                    {ws.type === 'household'
                      ? 'recurring bills, chores, groceries & maintenance'
                      : 'trip planning, voting, itineraries, checklists & private personal expenses'}{' '}
                    are live.
                  </p>
                  <ul className="ws-roadmap-list">
                    <li>
                      <Clock size={16} aria-hidden="true" /> Private group chat, announcements &
                      polls are live in the Chat tab.
                    </li>
                    <li>
                      <ShieldCheck size={16} aria-hidden="true" /> Standalone private 1-to-1 IOUs
                      and personal travel expenses stay strictly isolated from group balances and
                      channels.
                    </li>
                  </ul>
                </Card>
              </div>
            )}

            {tab === 'chat' && (
              <ChatPanel
                token={token}
                workspaceId={ws.id}
                userId={session?.user.id ?? ''}
                isAdmin={isAdmin}
                isArchived={isArchived}
                onUnreadChange={setUnreadChat}
              />
            )}

            {tab === 'living' && ws.type === 'household' && (
              <LivingPanel
                token={token}
                workspaceId={ws.id}
                members={detail.members}
                callerMemberId={detail.caller_member_id}
                isArchived={isArchived}
              />
            )}

            {tab === 'travel' && ws.type === 'trip' && (
              <TravelPanel
                token={token}
                workspaceId={ws.id}
                workspaceName={ws.name}
                userId={session?.user.id ?? ''}
                isAdmin={isAdmin}
                isArchived={isArchived}
                onOpenExpenses={() => setTab('expenses')}
                onOpenBalances={() => setTab('balances')}
              />
            )}

            {tab === 'expenses' && (
              <ExpensesPanel
                token={token}
                workspaceId={ws.id}
                workspaceType={ws.type}
                initialAdd={searchParams.get('action') === 'add'}
                onInitialAddClose={() => {
                  if (searchParams.has('action'))
                    setSearchParams({ tab: 'expenses' }, { replace: true });
                }}
                members={detail.members}
                callerMemberId={detail.caller_member_id}
                isAdmin={isAdmin}
                isArchived={isArchived}
              />
            )}

            {tab === 'balances' && (
              <BalancesPanel
                token={token}
                workspaceId={ws.id}
                workspaceName={ws.name}
                members={detail.members}
                callerMemberId={detail.caller_member_id}
                isArchived={isArchived}
              />
            )}

            {tab === 'members' && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardHeading>Members & guests ({detail.members.length})</CardHeading>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isArchived && (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setGuestName('');
                          setGuestError('');
                          setGuestDialogOpen(true);
                        }}
                      >
                        <UserPlus size={15} aria-hidden="true" /> Add guest
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      disabled={isOwner}
                      onClick={() => setConfirmLeave(true)}
                    >
                      <LogOut size={15} aria-hidden="true" />
                      {isOwner ? 'Transfer ownership to leave' : 'Leave workspace'}
                    </Button>
                  </div>
                </div>
                <ul className="ws-member-list">
                  {detail.members.map((member) => {
                    const isSelf = member.id === detail.caller_member_id;
                    const isGuest = member.participant_kind === 'guest';
                    const canRemove =
                      !isGuest &&
                      !isSelf &&
                      member.role !== 'owner' &&
                      (isOwner || (role === 'admin' && member.role === 'member'));
                    return (
                      <li key={member.id} className="ws-member-row">
                        <div className="ws-member-identity">
                          <span className="ws-avatar" aria-hidden="true">
                            {initialsFor(member.display_name_snapshot)}
                          </span>
                          <div>
                            <strong>
                              {member.display_name_snapshot ?? (isGuest ? 'Guest' : 'Member')}
                              {isSelf && <span className="ws-role-pill">You</span>}
                              <span
                                className={`ws-role-pill ${isGuest ? 'ws-status-archived' : `ws-role-${member.role}`}`}
                              >
                                {isGuest ? 'Guest' : labelForRole(member.role)}
                              </span>
                              {member.status === 'archived' && (
                                <span className="ws-role-pill ws-status-archived">Archived</span>
                              )}
                            </strong>
                            <small>
                              {isGuest
                                ? 'No login required · Guest participant'
                                : `Joined ${formatDate(member.joined_at)}`}
                            </small>
                          </div>
                        </div>

                        <div className="ws-member-actions">
                          {isGuest && isAdmin && (
                            <>
                              {member.status === 'active' && !isArchived && (
                                <Button
                                  variant="outline"
                                  onClick={() =>
                                    void createGuestClaimLink(token, id, member.id)
                                      .then((res) => {
                                        setClaimReveal({
                                          guestName: member.display_name_snapshot ?? 'Guest',
                                          path: res.claim_path,
                                        });
                                        notify({ kind: 'success', title: 'Claim link generated' });
                                      })
                                      .catch((err) =>
                                        notify({
                                          kind: 'error',
                                          title:
                                            err instanceof Error
                                              ? err.message
                                              : 'Could not create claim link',
                                        }),
                                      )
                                  }
                                >
                                  <Link2 size={14} aria-hidden="true" /> Claim link
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                onClick={() => {
                                  setRenamingGuest(member);
                                  setRenameValue(member.display_name_snapshot ?? '');
                                }}
                              >
                                Rename
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => void handleToggleGuestArchive(member)}
                              >
                                {member.status === 'archived' ? 'Restore' : 'Archive'}
                              </Button>
                            </>
                          )}
                          {!isGuest && isOwner && !isSelf && member.role !== 'owner' && (
                            <>
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  void handleRoleChange(
                                    member,
                                    member.role === 'admin' ? 'member' : 'admin',
                                  )
                                }
                              >
                                {member.role === 'admin' ? 'Make member' : 'Make admin'}
                              </Button>
                              <Button variant="outline" onClick={() => setConfirmTransfer(member)}>
                                Transfer owner
                              </Button>
                            </>
                          )}
                          {canRemove && (
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Remove ${member.display_name_snapshot ?? 'member'}`}
                              onClick={() => setConfirmRemove(member)}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {claimReveal && (
                  <div className="ws-invite-reveal mt-3" role="status" aria-live="polite">
                    <strong>
                      One-time claim link for {claimReveal.guestName} (expires in 72 hours):
                    </strong>
                    <div className="ws-invite-field">
                      <span className="ws-invite-code-box">
                        {`${window.location.origin}${claimReveal.path}`}
                      </span>
                      <Button
                        onClick={() =>
                          void copyText(`${window.location.origin}${claimReveal.path}`, 'link')
                        }
                      >
                        <Copy size={15} aria-hidden="true" /> Copy link
                      </Button>
                      <Button variant="ghost" onClick={() => setClaimReveal(null)}>
                        Dismiss
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )}

            {tab === 'invitations' && isAdmin && (
              <div className="grid gap-4">
                {revealed && (
                  <div className="ws-invite-reveal" role="status" aria-live="polite">
                    <strong>Save these now — raw invite secrets are never shown again.</strong>
                    <div className="ws-invite-field">
                      <span className="ws-invite-code-box">
                        {`${window.location.origin}${revealed.invite_path}`}
                      </span>
                      <Button
                        onClick={() =>
                          void copyText(`${window.location.origin}${revealed.invite_path}`, 'link')
                        }
                      >
                        {copiedField === 'link' ? (
                          <Check size={15} aria-hidden="true" />
                        ) : (
                          <Copy size={15} aria-hidden="true" />
                        )}{' '}
                        Copy link
                      </Button>
                    </div>
                    <div className="ws-invite-field">
                      <span className="ws-invite-code-box">{revealed.code}</span>
                      <Button
                        variant="outline"
                        onClick={() => void copyText(revealed.code, 'code')}
                      >
                        {copiedField === 'code' ? (
                          <Check size={15} aria-hidden="true" />
                        ) : (
                          <Copy size={15} aria-hidden="true" />
                        )}{' '}
                        Copy code
                      </Button>
                    </div>
                  </div>
                )}

                <Card>
                  <CardHeading>Create invite link & short code</CardHeading>
                  {isArchived ? (
                    <p className="kit-caption">
                      Restore this archived workspace before generating new invitations.
                    </p>
                  ) : (
                    <form
                      className="ws-form"
                      onSubmit={(e) => {
                        void handleCreateInvite(e);
                      }}
                    >
                      <Field label="Label (optional)" hint="e.g., Roommates WhatsApp group">
                        {(attrs) => (
                          <Input
                            {...attrs}
                            maxLength={60}
                            value={invLabel}
                            onChange={(e) => setInvLabel(e.target.value)}
                            placeholder="Short reminder label…"
                            disabled={invBusy}
                          />
                        )}
                      </Field>
                      <div className="ws-form-row">
                        <Field label="Expires in">
                          {(attrs) => (
                            <Select
                              {...attrs}
                              value={invExpiry}
                              onChange={(e) => setInvExpiry(e.target.value)}
                              disabled={invBusy}
                            >
                              <option value="24">24 hours</option>
                              <option value="168">7 days</option>
                              <option value="720">30 days</option>
                            </Select>
                          )}
                        </Field>
                        <Field label="Max uses" error={invError || undefined}>
                          {(attrs) => (
                            <Input
                              {...attrs}
                              type="number"
                              min={1}
                              max={100}
                              value={invMaxUses}
                              onChange={(e) => {
                                setInvMaxUses(e.target.value);
                                setInvError('');
                              }}
                              disabled={invBusy}
                            />
                          )}
                        </Field>
                      </div>
                      <div>
                        <Button type="submit" loading={invBusy}>
                          <UserPlus size={17} aria-hidden="true" />
                          {invBusy ? 'Generating…' : 'Generate invite'}
                        </Button>
                      </div>
                    </form>
                  )}
                </Card>

                <Card>
                  <CardHeading>Existing invitations ({invitations.length})</CardHeading>
                  {invitations.length === 0 ? (
                    <p className="kit-caption">No invitations created yet.</p>
                  ) : (
                    <ul className="ws-invite-list">
                      {invitations.map((inv) => {
                        const status = inviteStatus(inv);
                        return (
                          <li key={inv.id} className="ws-invite-row">
                            <div>
                              <strong>{inv.label ?? 'Workspace invite'}</strong>
                              <div className="ws-invite-row-meta tabular-nums">
                                <span>Code: {inv.code_hint}</span>
                                <span>
                                  Uses: {inv.uses_count}/{inv.max_uses}
                                </span>
                                <span>Expires {formatDate(inv.expires_at)}</span>
                                <span
                                  className={`ws-role-pill ${
                                    status === 'active' ? 'ws-role-owner' : 'ws-status-archived'
                                  }`}
                                >
                                  {status}
                                </span>
                              </div>
                            </div>
                            {status === 'active' && (
                              <Button variant="outline" onClick={() => void handleRevoke(inv.id)}>
                                Revoke
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
              </div>
            )}

            {tab === 'settings' && isAdmin && (
              <div className="grid gap-4">
                <WorkspaceAppearanceEditor
                  key={session?.user.id + ':' + ws.id}
                  token={token}
                  id={ws.id}
                  accent={ws.accent_color ?? 'forest'}
                  cover={cover}
                  archived={isArchived}
                  onAccentSaved={(accent_color) =>
                    setDetail((current) =>
                      current?.workspace.id === ws.id
                        ? { ...current, workspace: { ...current.workspace, accent_color } }
                        : current,
                    )
                  }
                />
                <Card>
                  <CardHeading>Workspace details</CardHeading>
                  <form
                    className="ws-form"
                    onSubmit={(e) => {
                      void handleSaveSettings(e);
                    }}
                  >
                    <Field label="Name" error={saveError || undefined}>
                      {(attrs) => (
                        <Input
                          {...attrs}
                          maxLength={80}
                          value={editName}
                          onChange={(e) => {
                            setEditName(e.target.value);
                            setSaveError('');
                          }}
                          disabled={saveBusy || isArchived}
                        />
                      )}
                    </Field>
                    <Field label="Description (optional)">
                      {(attrs) => (
                        <Textarea
                          {...attrs}
                          rows={3}
                          maxLength={240}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          disabled={saveBusy || isArchived}
                        />
                      )}
                    </Field>
                    <Field label="Timezone" hint="Currency is INR (₹).">
                      {(attrs) => (
                        <Select
                          {...attrs}
                          value={editTz}
                          onChange={(e) => setEditTz(e.target.value)}
                          disabled={saveBusy || isArchived}
                        >
                          {commonTimezones.map((tz) => (
                            <option key={tz} value={tz}>
                              {tz}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <div>
                      <Button type="submit" loading={saveBusy} disabled={isArchived}>
                        {saveBusy ? 'Saving…' : 'Save changes'}
                      </Button>
                    </div>
                  </form>
                </Card>

                {isOwner && (
                  <Card className="ws-danger-zone">
                    <CardHeading>
                      {isArchived ? 'Restore workspace' : 'Archive workspace'}
                    </CardHeading>
                    <p className="kit-caption">
                      {isArchived
                        ? 'Restoring makes this workspace active again so settings and invitations can be updated.'
                        : 'Archiving switches this workspace to read-only mode. Members keep view access, and no new invites can be created.'}
                    </p>
                    <div>
                      <Button variant="outline" onClick={() => setConfirmArchive(true)}>
                        {isArchived ? (
                          <RotateCcw size={16} aria-hidden="true" />
                        ) : (
                          <Archive size={16} aria-hidden="true" />
                        )}
                        {isArchived ? 'Restore workspace' : 'Archive workspace'}
                      </Button>
                    </div>
                  </Card>
                )}
              </div>
            )}
          </>
        )}

        {/* Confirmation & Guest Dialogs */}
        <Dialog open={guestDialogOpen} onOpenChange={setGuestDialogOpen}>
          <DialogContent
            title="Add guest participant"
            description="Include someone in shared expense splits without requiring an account, email, or invite. Guests cannot access workspace data."
          >
            <form className="ws-form" onSubmit={(e) => void handleAddGuest(e)}>
              <Field label="Display name" error={guestError || undefined}>
                {(attrs) => (
                  <Input
                    {...attrs}
                    maxLength={60}
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value);
                      setGuestError('');
                    }}
                    placeholder="e.g., Rahul"
                    disabled={actionBusy}
                  />
                )}
              </Field>
              <div className="ws-dialog-actions">
                <Button
                  variant="ghost"
                  disabled={actionBusy}
                  onClick={() => setGuestDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={actionBusy}>
                  Add guest
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={!!renamingGuest} onOpenChange={(o) => !o && setRenamingGuest(null)}>
          <DialogContent
            title="Rename guest"
            description="Updating the display name preserves all historical expenses and repayments."
          >
            <form className="ws-form" onSubmit={(e) => void handleRenameGuest(e)}>
              <Field label="Display name">
                {(attrs) => (
                  <Input
                    {...attrs}
                    maxLength={60}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    disabled={actionBusy}
                  />
                )}
              </Field>
              <div className="ws-dialog-actions">
                <Button
                  variant="ghost"
                  disabled={actionBusy}
                  onClick={() => setRenamingGuest(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={actionBusy}>
                  Save name
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={!!confirmRemove} onOpenChange={(o) => !o && setConfirmRemove(null)}>
          <DialogContent
            title="Remove member?"
            description={`${confirmRemove?.display_name_snapshot ?? 'This member'} will immediately lose access and cannot rejoin via an existing invite link.`}
          >
            <div className="ws-dialog-actions">
              <Button variant="ghost" disabled={actionBusy} onClick={() => setConfirmRemove(null)}>
                Cancel
              </Button>
              <Button loading={actionBusy} onClick={() => void handleRemoveConfirm()}>
                Remove member
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!confirmTransfer} onOpenChange={(o) => !o && setConfirmTransfer(null)}>
          <DialogContent
            title="Transfer ownership?"
            description={`${confirmTransfer?.display_name_snapshot ?? 'This member'} will become the sole Owner. Your role will change to Admin.`}
          >
            <div className="ws-dialog-actions">
              <Button
                variant="ghost"
                disabled={actionBusy}
                onClick={() => setConfirmTransfer(null)}
              >
                Cancel
              </Button>
              <Button loading={actionBusy} onClick={() => void handleTransferConfirm()}>
                Confirm transfer
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={confirmLeave} onOpenChange={setConfirmLeave}>
          <DialogContent
            title="Leave workspace?"
            description="You will lose access to this workspace unless invited back later."
          >
            <div className="ws-dialog-actions">
              <Button variant="ghost" disabled={actionBusy} onClick={() => setConfirmLeave(false)}>
                Cancel
              </Button>
              <Button loading={actionBusy} onClick={() => void handleLeaveConfirm()}>
                Leave workspace
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={confirmArchive} onOpenChange={setConfirmArchive}>
          <DialogContent
            title={isArchived ? 'Restore workspace?' : 'Archive workspace?'}
            description={
              isArchived
                ? 'This workspace will return to your Active list.'
                : 'Members can still read this workspace, but editing and new invites will be paused.'
            }
          >
            <div className="ws-dialog-actions">
              <Button
                variant="ghost"
                disabled={actionBusy}
                onClick={() => setConfirmArchive(false)}
              >
                Cancel
              </Button>
              <Button loading={actionBusy} onClick={() => void handleArchiveConfirm()}>
                {isArchived ? 'Restore' : 'Archive'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageEnter>
    </AppShell>
  );
}
