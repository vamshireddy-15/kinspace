import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PENDING_IOU_INVITE_KEY, safeIouInvitePath } from '../../../others/shared/schemas/ious';
import { BrandLoader } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { claimIou } from '@/features/money/api';
import { WorkspaceApiError } from '@/features/workspaces/api';

export function JoinIouInvite() {
  const { token: inviteToken = '' } = useParams();
  const { session, profile, checking } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const validPath = safeIouInvitePath(`/ious/invite/${inviteToken}`);

  function goToSignIn() {
    if (validPath) sessionStorage.setItem(PENDING_IOU_INVITE_KEY, validPath);
    void navigate('/sign-in');
  }

  async function accept() {
    if (!session?.access_token || !validPath || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await claimIou(session.access_token, inviteToken);
      sessionStorage.removeItem(PENDING_IOU_INVITE_KEY);
      notify({ kind: 'success', title: `Accepted private IOU: ${result.title}` });
      void navigate('/ious', { replace: true });
    } catch (err) {
      setError(
        err instanceof WorkspaceApiError
          ? err.message
          : 'This private IOU link could not be accepted.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <BrandLoader variant="inline" label="Checking your account…" />;

  if (!validPath) {
    return (
      <>
        <Link className="auth-back" to={session ? '/ious' : '/'}>
          <ArrowLeft size={18} aria-hidden="true" /> {session ? 'Back to IOUs' : 'Back to Kinspace'}
        </Link>
        <h1>Invalid private IOU link.</h1>
        <p role="alert">Ask your friend for a fresh one-time private IOU link.</p>
        <Button asChild>
          <Link to={session ? '/ious' : '/'}>{session ? 'Open private IOUs' : 'Go home'}</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <Link className="auth-back" to={session ? '/ious' : '/'}>
        <ArrowLeft size={18} aria-hidden="true" /> {session ? 'Back to IOUs' : 'Back to Kinspace'}
      </Link>
      <p className="auth-eyebrow">Private 1-to-1 IOU</p>
      <h1>Accept a private IOU request.</h1>
      <p>
        Details are revealed only after you accept with your verified Google account. No group admin
        or other account can ever see this record.
      </p>
      <div className="join-card">
        {error && (
          <p className="ws-inline-error" role="alert">
            {error}
          </p>
        )}
        {session && profile ? (
          <Button size="large" loading={busy} onClick={() => void accept()}>
            {busy ? 'Accepting…' : 'Accept private IOU'}
          </Button>
        ) : (
          <Button size="large" onClick={goToSignIn}>
            Sign in with Google to review
          </Button>
        )}
      </div>
      <div className="auth-privacy">
        <LockKeyhole size={18} aria-hidden="true" />
        <span>Strictly two participants — isolated from every workspace.</span>
      </div>
    </>
  );
}
