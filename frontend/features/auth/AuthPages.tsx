import { m, useReducedMotion } from 'motion/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react';
import { PENDING_IOU_INVITE_KEY, safeIouInvitePath } from '../../../others/shared/schemas/ious';
import { PENDING_JOIN_KEY, safeJoinPath } from '../../../others/shared/schemas/workspaces';
import { Brand } from '@/components/layout/Brand';
import { ThemeControl } from '@/components/layout/ThemeControl';
import { PageEnter } from '@/components/motion/primitives';
import { BrandLoader } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { easeEditorial } from '@/lib/motion';
import { AuthProvider, useAuth } from './AuthProvider';
import { authCallbackUrl, exchangeOnce, fetchAuthMethods, supabase } from './client';
import { unavailableAuthMethods, type AuthMethods } from '../../../others/shared/schemas/identity';
import { EmailAuthForm, ResetPasswordForm } from './EmailAuthForm';
import './auth.css';

function initialsFor(name: string | null | undefined): string {
  const clean = name?.trim();
  if (!clean) return 'K';
  return clean
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function AuthFrame({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <div className="auth-shell">
      <a className="skip-link" href="#auth-main">
        Skip to content
      </a>
      <header className="auth-header layout-container">
        <Brand />
        <ThemeControl id="auth-theme-pill" />
      </header>
      <main id="auth-main" className="auth-layout layout-container" tabIndex={-1}>
        <PageEnter className="auth-content">{children}</PageEnter>
        <m.aside
          className="auth-editorial"
          aria-label="Shared living moments"
          initial={reduced ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduced ? 0 : 0.5, ease: easeEditorial }}
        >
          <img
            src="/images/auth/balcony.webp"
            alt="Two friends smiling over chai on a sunny balcony filled with plants"
            width={1248}
            height={832}
            fetchPriority="high"
          />
          <div className="auth-editorial-copy">
            <span>Kinspace account</span>
            <p>Good company. Less chaos.</p>
          </div>
        </m.aside>
      </main>
    </div>
  );
}

export function AuthLayout() {
  return (
    <AuthProvider>
      <AuthFrame>
        <Outlet />
      </AuthFrame>
    </AuthProvider>
  );
}

export function WorkspaceAuthLayout() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

function consumePendingJoin(userId?: string): string | null {
  try {
    const rawWs = sessionStorage.getItem(PENDING_JOIN_KEY);
    const safeWs = safeJoinPath(rawWs);
    if (safeWs) {
      sessionStorage.removeItem(PENDING_JOIN_KEY);
      return safeWs;
    }
    const rawIou = sessionStorage.getItem(PENDING_IOU_INVITE_KEY);
    const safeIou = safeIouInvitePath(rawIou);
    if (safeIou) {
      sessionStorage.removeItem(PENDING_IOU_INVITE_KEY);
      return safeIou;
    }
    const rawClaim = sessionStorage.getItem('kinspace.pendingClaim');
    if (rawClaim && /^\/claim-guest\/[A-Za-z0-9_-]{20,120}$/.test(rawClaim)) {
      sessionStorage.removeItem('kinspace.pendingClaim');
      return rawClaim;
    }
    const reauth = sessionStorage.getItem('kinspace.reauthForDelete');
    if (userId && reauth === `pending:${userId}`) {
      sessionStorage.setItem('kinspace.reauthForDelete', `done:${userId}`);
      return '/account';
    }
    if (reauth?.startsWith('pending')) sessionStorage.removeItem('kinspace.reauthForDelete');
    return null;
  } catch {
    // Storage may be unavailable in restricted/private browsing contexts.
    return null;
  }
}

function SessionProblem() {
  const { retry } = useAuth();
  const [error, setError] = useState(false);
  return (
    <>
      <h1>Let’s try that again.</h1>
      <p role="alert">We couldn’t verify your account. Check your connection and try again.</p>
      <div className="auth-problem-actions">
        <Button onClick={retry}>Try again</Button>
        <Button
          variant="outline"
          onClick={() => {
            void supabase?.auth
              .signOut({ scope: 'local' })
              .then(({ error: e }) => setError(!!e))
              .catch(() => setError(true));
          }}
        >
          Sign out
        </Button>
      </div>
      {error && (
        <p role="alert" className="auth-error">
          Sign-out could not be confirmed. Try again.
        </p>
      )}
    </>
  );
}

export function SignIn() {
  const { session, profile, checking, failed, justCreated } = useAuth();
  const location = useLocation();
  const [emailBusy, setEmailBusy] = useState(false);
  const [available, setAvailable] = useState<AuthMethods | null>(
    supabase ? null : unavailableAuthMethods,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    typeof location.state?.authError === 'string' ? location.state.authError : '',
  );
  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    void fetchAuthMethods(controller.signal)
      .then((value) => {
        if (active) setAvailable(value);
      })
      .catch(() => {
        if (active) setAvailable(unavailableAuthMethods);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);
  if (session && checking) {
    return (
      <BrandLoader
        variant="inline"
        label="Checking your account…"
        detail="Verifying your session with Supabase Auth."
      />
    );
  }
  if (session && failed) return <SessionProblem />;
  if (session && profile) {
    if (justCreated) return <Navigate to="/onboarding" replace />;
    const pending = consumePendingJoin(profile?.id);
    return <Navigate to={pending ?? '/hub'} replace />;
  }
  async function signIn() {
    if (!supabase || !available?.google || !authCallbackUrl || busy || emailBusy) return;
    setBusy(true);
    setError('');
    try {
      const { error: e } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: authCallbackUrl },
      });
      if (e) throw e;
    } catch {
      setBusy(false);
      setError('Google sign-in could not start. Please try again.');
    }
  }
  return (
    <>
      <Link className="auth-back" to="/">
        <ArrowLeft size={18} aria-hidden="true" /> Back to Kinspace
      </Link>
      <p className="auth-eyebrow">Welcome in</p>
      <h1>
        Make room for
        <br />
        your people.
      </h1>
      <p>
        A little less admin, a little more time together. Create or return to your Kinspace account.
      </p>
      <Button
        size="large"
        variant={available?.google ? 'primary' : 'outline'}
        className="auth-google"
        loading={busy || available === null || checking}
        disabled={!available?.google || busy || emailBusy || checking}
        onClick={() => {
          void signIn();
        }}
      >
        {busy
          ? 'Opening Google…'
          : available === null || checking
            ? 'Checking sign-in…'
            : available?.google
              ? 'Continue with Google'
              : 'Google sign-in unavailable'}
      </Button>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      {available && !available.google && (
        <p role="status" className="auth-note">
          Google setup or a connection retry is needed. Reload to check again.
        </p>
      )}
      {available?.email && (
        <EmailAuthForm signup={available.signup} busy={emailBusy || busy} setBusy={setEmailBusy} />
      )}
      <div className="auth-privacy">
        <LockKeyhole size={18} aria-hidden="true" />
        <span>
          Sign in securely with Google or email. Passwords are managed by Supabase Auth, not stored
          in Kinspace profiles.{' '}
          <Link className="underline underline-offset-2" to="/privacy">
            Privacy
          </Link>{' '}
          ·{' '}
          <Link className="underline underline-offset-2" to="/terms">
            Terms
          </Link>
        </span>
      </div>
    </>
  );
}

export function AuthCallback() {
  const { search } = useLocation();
  const { session } = useAuth();
  const [recoveryUser, setRecoveryUser] = useState<string | null>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(search);
    const code = params.get('code');
    // Remove codes and provider error parameters before rendering or navigation.
    window.history.replaceState(window.history.state, '', '/auth/callback');
    let active = true;
    const invalid = params.has('error') || params.has('error_code') || !code;
    if (invalid) {
      void navigate('/sign-in', {
        replace: true,
        state: { authError: 'Sign-in was cancelled or expired. Try again when ready.' },
      });
      return;
    }
    void exchangeOnce(code).then((result) => {
      if (!active) return;
      if (result?.recovery) setRecoveryUser(result.userId);
      else if (result) void navigate('/sign-in', { replace: true });
      else
        void navigate('/sign-in', {
          replace: true,
          state: { authError: 'Sign-in could not be completed. Please try again.' },
        });
    });
    return () => {
      active = false;
    };
  }, [search, navigate]);
  if (recoveryUser)
    return <ResetPasswordForm userId={recoveryUser} activeUserId={session?.user.id} />;
  return (
    <BrandLoader
      variant="full"
      label="Finishing secure sign-in…"
      detail="Exchanging your one-time verification code."
    />
  );
}

export function Protected() {
  const { session, profile, checking, failed } = useAuth();
  if (checking) {
    return (
      <BrandLoader
        variant="inline"
        label="Checking your account…"
        detail="Loading your protected profile."
      />
    );
  }
  if (!session) return <Navigate to="/sign-in" replace />;
  if (failed || !profile) return <SessionProblem />;
  if (profile.deleted_at) {
    return (
      <div className="auth-shell">
        <main className="layout-container py-16 max-w-lg grid gap-4">
          <h1>This account is deactivated.</h1>
          <p>
            Your profile was anonymized and removed from active workspaces. Shared financial history
            remains preserved without your personal details.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              void supabase?.auth.signOut({ scope: 'local' });
            }}
          >
            Sign out
          </Button>
        </main>
      </div>
    );
  }
  return <Outlet />;
}

export function Onboarding() {
  const { profile, saveName, finishWelcome } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { notify } = useToast();

  function finish() {
    finishWelcome();
    const pending = consumePendingJoin(profile?.id);
    void navigate(pending ?? '/hub', { replace: true });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      finish();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await saveName(name.trim());
      notify({ kind: 'success', title: 'Display name saved' });
      finish();
    } catch {
      setError('We could not save your name. Try again or skip this step.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="onboarding-steps" aria-label="Onboarding progress">
        <span className="is-active" aria-hidden="true" />
        <span className="is-active" aria-hidden="true" />
        <span aria-hidden="true" />
      </div>
      <h1>What should we call you?</h1>
      <p>Add a name that feels like you. You can always change it later from your account.</p>

      <div className="onboarding-preview" aria-live="polite">
        <span className="account-avatar" aria-hidden="true">
          {initialsFor(name)}
        </span>
        <div>
          <strong>{name.trim() ? `Hello, ${name.trim()}` : 'Hello, friend'}</strong>
          <small>How your profile greets you</small>
        </div>
      </div>

      <form
        className="auth-form"
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <label htmlFor="display-name">Display name (optional)</label>
        <input
          id="display-name"
          name="display-name"
          autoComplete="nickname"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name…"
          disabled={busy}
        />
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <Button size="large" type="submit" loading={busy}>
          {busy ? 'Saving…' : 'Continue'} {!busy && <ArrowRight size={18} aria-hidden="true" />}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={finish}>
          Skip for now
        </Button>
      </form>
    </>
  );
}
