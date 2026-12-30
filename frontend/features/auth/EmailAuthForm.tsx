import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { newPasswordMinLength } from '../../../others/shared/schemas/identity';
import { authCallbackUrl, supabase } from './client';

type Mode = 'login' | 'register' | 'recovery';

function PasswordField({
  value,
  onChange,
  disabled,
  isNew,
  onForgot,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  isNew: boolean;
  onForgot?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="auth-field">
      <div className="auth-field-heading">
        <label htmlFor="auth-password">{isNew ? 'New password' : 'Password'}</label>
        {onForgot && (
          <button
            type="button"
            className="auth-text-action auth-forgot"
            disabled={disabled}
            onClick={onForgot}
          >
            Forgot password?
          </button>
        )}
      </div>
      <div className="auth-password-field">
        <input
          id="auth-password"
          type={visible ? 'text' : 'password'}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
          minLength={isNew ? newPasswordMinLength : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          disabled={disabled}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {isNew && (
        <small>
          Use at least {newPasswordMinLength} characters. Choose a unique password for Kinspace.
        </small>
      )}
    </div>
  );
}

export function EmailAuthForm({
  signup,
  busy,
  setBusy,
}: {
  signup: boolean;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  function changeMode(next: Mode) {
    setMode(next);
    setPassword('');
    setError('');
    setNotice('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !authCallbackUrl || busy || (mode === 'register' && !signup)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const address = email.trim();
      if (mode === 'login') {
        const { error: failure } = await supabase.auth.signInWithPassword({
          email: address,
          password,
        });
        if (failure)
          setError('Could not sign in. Check your email, password and email confirmation.');
      } else if (mode === 'register') {
        const { data, error: failure } = await supabase.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: authCallbackUrl },
        });
        if (failure)
          setError(
            'Could not complete registration. Try again later or sign in if you already have an account.',
          );
        else if (data.session) {
          await supabase.auth.signOut({ scope: 'local' });
          setError('Email confirmation is not configured correctly. Please contact support.');
        } else
          setNotice(
            'Check your inbox for a confirmation link if registration is available for this address. Open the link in this browser.',
          );
      } else {
        const { error: failure } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: authCallbackUrl,
        });
        if (failure) setError('Could not request a reset right now. Please try again later.');
        else
          setNotice(
            'If eligible, you will receive a password reset email. Open the link in this browser.',
          );
      }
    } catch {
      setError('Could not reach the sign-in service. Try again.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  return (
    <section className="auth-email" aria-label="Email and password">
      <div className="auth-divider">
        <span>or use email</span>
      </div>
      {mode === 'recovery' ? (
        <button
          type="button"
          className="auth-text-action auth-recovery-back"
          disabled={busy}
          onClick={() => changeMode('login')}
        >
          Back to email sign-in
        </button>
      ) : (
        signup && (
          <div className="auth-mode-switch" role="group" aria-label="Email account options">
            <button
              type="button"
              aria-pressed={mode === 'login'}
              disabled={busy}
              onClick={() => changeMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'register'}
              disabled={busy}
              onClick={() => changeMode('register')}
            >
              Create an account
            </button>
          </div>
        )
      )}
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <div className="auth-field">
          <label htmlFor="auth-email">Email address</label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
            placeholder="you@example.com"
          />
        </div>
        {mode !== 'recovery' && (
          <PasswordField
            key={mode}
            value={password}
            onChange={setPassword}
            disabled={busy}
            isNew={mode === 'register'}
            {...(mode === 'login' ? { onForgot: () => changeMode('recovery') } : {})}
          />
        )}
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="auth-note">
            {notice}
          </p>
        )}
        <Button type="submit" size="large" loading={busy}>
          {mode === 'login'
            ? 'Sign in with email'
            : mode === 'register'
              ? 'Create account'
              : 'Send reset link'}
        </Button>
      </form>
    </section>
  );
}

export function ResetPasswordForm({
  userId,
  activeUserId,
}: {
  userId: string;
  activeUserId: string | undefined;
}) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy || activeUserId !== userId) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: failure } = await supabase.auth.getUser();
      if (failure || data.user?.id !== userId) throw new Error('session');
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSaved(true);
    } catch {
      setError(
        'Could not update your password. Request a new reset link or try a different password.',
      );
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  if (saved)
    return (
      <>
        <h1>Password updated.</h1>
        <p role="status">Your new Kinspace password is ready.</p>
        <Button onClick={() => window.location.replace('/sign-in')}>Continue to Kinspace</Button>
      </>
    );
  return (
    <>
      <h1>Set a new password.</h1>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <PasswordField
          value={password}
          onChange={setPassword}
          disabled={busy || activeUserId !== userId}
          isNew
        />
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy} disabled={activeUserId !== userId}>
          Update password
        </Button>
      </form>
    </>
  );
}
