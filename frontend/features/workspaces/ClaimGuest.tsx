import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { GuestClaimPreview } from '../../../others/shared/schemas/dashboard';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { acceptGuestClaim, previewGuestClaim } from '@/features/dashboard/api';
import { WorkspaceApiError } from '@/features/workspaces/api';
import '@/features/workspaces/workspaces.css';

const PENDING_CLAIM_KEY = 'kinspace.pendingClaim';

export function ClaimGuest() {
  const { token: claimToken = '' } = useParams();
  const { session, checking } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const validFormat = /^[A-Za-z0-9_-]{20,120}$/.test(claimToken);

  const [preview, setPreview] = useState<GuestClaimPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!validFormat || !session?.access_token) return;
    let active = true;
    setLoading(true);
    setError(null);
    void previewGuestClaim(session.access_token, claimToken)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof WorkspaceApiError
              ? err.message
              : 'This guest claim link is invalid, expired, or already used.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [claimToken, session?.access_token, validFormat]);

  if (!validFormat) {
    return (
      <div className="join-card">
        <h1>Invalid claim link.</h1>
        <p>Ask the workspace owner or admin for a fresh guest claim link.</p>
        <Button asChild>
          <Link to="/">Go home</Link>
        </Button>
      </div>
    );
  }

  function startSignIn() {
    sessionStorage.setItem(PENDING_CLAIM_KEY, `/claim-guest/${claimToken}`);
    void navigate('/sign-in');
  }

  async function handleAccept() {
    if (!session?.access_token || accepting) return;
    setAccepting(true);
    setError(null);
    try {
      const result = await acceptGuestClaim(session.access_token, claimToken);
      sessionStorage.removeItem(PENDING_CLAIM_KEY);
      notify({ kind: 'success', title: `Claimed guest history in ${result.workspace_name}` });
      void navigate(`/workspaces/${result.workspace_id}`, { replace: true });
    } catch (err) {
      setError(
        err instanceof WorkspaceApiError ? err.message : 'Could not complete guest account claim.',
      );
    } finally {
      setAccepting(false);
    }
  }

  if (checking) {
    return <div className="ws-skeleton-card" style={{ height: 220 }} aria-busy="true" />;
  }

  if (!session) {
    return (
      <div className="join-card">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
          <ShieldCheck size={18} aria-hidden="true" /> Consent-based account claim
        </div>
        <h1>Claim your guest profile.</h1>
        <p>
          For privacy, workspace names and historical balances stay hidden until you sign in with
          Google and confirm you want to link this record to your account.
        </p>
        <Button onClick={startSignIn}>Sign in with Google to review</Button>
      </div>
    );
  }

  if (loading) {
    return <div className="ws-skeleton-card" style={{ height: 220 }} aria-busy="true" />;
  }

  if (error || !preview) {
    return (
      <Feedback
        kind="error"
        title="Claim link unavailable"
        description={error ?? 'This claim link is invalid, expired, or already used.'}
        action={
          <Button asChild>
            <Link to="/hub">Open my workspaces</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="join-card">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
        <ShieldCheck size={18} aria-hidden="true" /> Confirm guest profile transfer
      </div>
      <h1>
        Link “{preview.guest_display_name}” in {preview.workspace_name}?
      </h1>
      <p>
        Accepting links your Kinspace account to this existing guest profile while preserving all
        historical records with zero duplicate balances:
      </p>
      <ul className="ws-roadmap-list tabular-nums">
        <li>{preview.expense_count} effective shared expense(s)</li>
        <li>{preview.settlement_count} recorded repayment(s)</li>
      </ul>
      <div className="hub-actions">
        <Button onClick={() => void handleAccept()} loading={accepting}>
          {accepting ? 'Claiming…' : 'Confirm & link my account'}
        </Button>
        <Button asChild variant="ghost">
          <Link to="/hub">Cancel</Link>
        </Button>
      </div>
    </div>
  );
}
