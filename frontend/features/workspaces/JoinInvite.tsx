import { ArrowLeft, LockKeyhole, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PENDING_JOIN_KEY, safeJoinPath } from '../../../others/shared/schemas/workspaces';
import { BrandLoader } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { WorkspaceApiError, joinWorkspace } from './api';
import './workspaces.css';

export function JoinInvite() {
  const { token: inviteToken = '' } = useParams();
  const { session, profile, checking } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const validPath = safeJoinPath(`/join/${inviteToken}`);

  function goToSignIn() {
    if (validPath) sessionStorage.setItem(PENDING_JOIN_KEY, validPath);
    void navigate('/sign-in');
  }

  async function acceptInvite() {
    if (!session?.access_token || !validPath || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await joinWorkspace(session.access_token, { token: inviteToken });
      sessionStorage.removeItem(PENDING_JOIN_KEY);
      notify({ kind: 'success', title: `Joined ${result.workspace_name}` });
      void navigate(`/workspaces/${result.workspace_id}`, { replace: true });
    } catch (err) {
      setError(
        err instanceof WorkspaceApiError
          ? err.message
          : 'This invite link could not be redeemed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <BrandLoader
        variant="inline"
        label="Checking your account…"
        detail="Verifying your session before opening this invite."
      />
    );
  }

  if (!validPath) {
    return (
      <>
        <Link className="auth-back" to={session ? '/hub' : '/'}>
          <ArrowLeft size={18} aria-hidden="true" />{' '}
          {session ? 'Back to workspaces' : 'Back to Kinspace'}
        </Link>
        <h1>Invalid invite link.</h1>
        <p role="alert">
          This link is malformed or incomplete. Ask a workspace owner or admin for a fresh invite
          link or 8-character join code.
        </p>
        <Button asChild>
          <Link to={session ? '/hub' : '/'}>{session ? 'Open my workspaces' : 'Go home'}</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <Link className="auth-back" to={session ? '/hub' : '/'}>
        <ArrowLeft size={18} aria-hidden="true" />{' '}
        {session ? 'Back to workspaces' : 'Back to Kinspace'}
      </Link>
      <p className="auth-eyebrow">Workspace invitation</p>
      <h1>You’re invited to join a space.</h1>
      <p>
        For privacy, workspace details are revealed only after your authenticated Kinspace account
        joins.
      </p>

      <div className="join-card">
        <div className="inline-flex items-center gap-2 text-sm font-semibold">
          <Ticket size={17} aria-hidden="true" />
          <span>Invite link ready to verify</span>
        </div>
        {error && (
          <p className="ws-inline-error" role="alert">
            {error}
          </p>
        )}
        {session && profile ? (
          <Button
            size="large"
            loading={busy}
            onClick={() => {
              void acceptInvite();
            }}
          >
            {busy ? 'Joining workspace…' : 'Join workspace'}
          </Button>
        ) : (
          <Button size="large" onClick={goToSignIn}>
            Sign in with Google to join
          </Button>
        )}
      </div>

      <div className="auth-privacy">
        <LockKeyhole size={18} aria-hidden="true" />
        <span>
          If you are already a member or previously removed, Kinspace will enforce membership rules
          before changing access.
        </span>
      </div>
    </>
  );
}
