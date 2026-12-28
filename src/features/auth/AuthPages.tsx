import { m, useReducedMotion } from 'motion/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Layers,
  LockKeyhole,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { PENDING_IOU_INVITE_KEY, safeIouInvitePath } from '../../../shared/schemas/ious';
import { PENDING_JOIN_KEY, safeJoinPath } from '../../../shared/schemas/workspaces';
import { Brand } from '@/components/layout/Brand';
import { ThemeControl } from '@/components/layout/ThemeControl';
import { PageEnter } from '@/components/motion/primitives';
import { BrandLoader } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { easeEditorial } from '@/lib/motion';
import { AuthProvider, useAuth } from './AuthProvider';
import { authCallbackUrl, exchangeOnce, googleAvailable, supabase } from './client';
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
            src="/images/balcony.webp"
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

function consumePendingJoin(): string | null {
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
    if (sessionStorage.getItem('kinspace.reauthForDelete') === 'pending') {
      sessionStorage.setItem('kinspace.reauthForDelete', 'done');
      return '/account';
    }
    return null;
  } catch {
    const rawClaim = sessionStorage.getItem('kinspace.pendingClaim');
    if (rawClaim && /^\/claim-guest\/[A-Za-z0-9_-]{20,120}$/.test(rawClaim)) {
      sessionStorage.removeItem('kinspace.pendingClaim');
      return rawClaim;
    }
    if (sessionStorage.getItem('kinspace.reauthForDelete') === 'pending') {
      sessionStorage.setItem('kinspace.reauthForDelete', 'done');
      return '/account';
    }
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
  const [available, setAvailable] = useState<boolean | null>(supabase ? null : false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    typeof location.state?.authError === 'string' ? location.state.authError : '',
  );
  useEffect(() => {
    if (!supabase) return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    void googleAvailable(controller.signal)
      .then((value) => {
        if (active) setAvailable(value);
      })
      .catch(() => {
        if (active) setAvailable(false);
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
    const pending = consumePendingJoin();
    return <Navigate to={pending ?? '/hub'} replace />;
  }
  async function signIn() {
    if (!supabase || !available || !authCallbackUrl || busy) return;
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
        variant={available === true ? 'primary' : 'outline'}
        className="auth-google"
        loading={busy || available === null || checking}
        disabled={available !== true || busy || checking}
        onClick={() => {
          void signIn();
        }}
      >
        {busy
          ? 'Opening Google…'
          : available === null || checking
            ? 'Checking sign-in…'
            : available
              ? 'Continue with Google'
              : 'Google sign-in unavailable'}
      </Button>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      {available === false && (
        <p role="status" className="auth-note">
          Google setup or a connection retry is needed. Reload to check again.
        </p>
      )}
      <div className="auth-privacy">
        <LockKeyhole size={18} aria-hidden="true" />
        <span>
          Kinspace uses Google only to verify your identity — no passwords stored here, and no
          unrelated workspace access.{' '}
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
    void exchangeOnce(code).then((ok) => {
      if (!active) return;
      if (ok) void navigate('/sign-in', { replace: true });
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
    const pending = consumePendingJoin();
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

export function Account() {
  const { profile, justCreated } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (justCreated) return <Navigate to="/onboarding" replace />;
  async function logout() {
    if (!supabase || busy) return;
    setBusy(true);
    setError(false);
    try {
      const { error: e } = await supabase.auth.signOut({ scope: 'local' });
      if (e) setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="auth-verified">
        <Check size={16} strokeWidth={2.5} aria-hidden="true" /> Account verified
      </div>
      <div className="account-hero">
        <span className="account-avatar" aria-hidden="true">
          {initialsFor(profile?.display_name)}
        </span>
        <h1>{profile?.display_name ? 'Hello, ' + profile.display_name : 'You’re in.'}</h1>
      </div>
      <p>Your Google-verified Kinspace identity is active and protected by row-level security.</p>

      <div className="account-upcoming">
        <strong>
          <Sparkles size={15} aria-hidden="true" /> Your Kinspace account is ready
        </strong>
        <p>
          Shared Living flats, Group Travel trips, shared expenses, guest claiming, reminders, and
          private 1-to-1 IOUs are live. Self-service data export and automated account deletion will
          be added before public release.
        </p>
      </div>

      <div className="account-actions">
        <Button asChild>
          <Link to="/hub">
            <Layers size={18} aria-hidden="true" /> Open my workspaces
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/activity">
            <Bell size={18} aria-hidden="true" /> Activity & reminders
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/ious">
            <LockKeyhole size={18} aria-hidden="true" /> Private IOUs
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/onboarding">Edit display name</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/foundation/ui">Preview UI kit</Link>
        </Button>
        <Button
          variant="ghost"
          loading={busy}
          onClick={() => {
            void logout();
          }}
        >
          {!busy && <LogOut size={18} aria-hidden="true" />} {busy ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="auth-error">
          Sign-out could not be confirmed. Please retry.
        </p>
      )}
    </>
  );
}
