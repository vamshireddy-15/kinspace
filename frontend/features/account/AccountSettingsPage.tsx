import {
  AlertTriangle,
  Check,
  Download,
  FileJson,
  FileSpreadsheet,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { deletionCheckSchema, type DeletionCheck } from '../../../others/shared/schemas/identity';
import { avatarColors, type AvatarColor } from '../../../others/shared/schemas/avatar';
import { AvatarEditor } from './AvatarEditor';
import { commonTimezones } from '../../../others/shared/schemas/workspaces';
import { AppShell } from '@/components/layout/AppShell';
import { PageEnter } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { authCallbackUrl, supabase } from '@/features/auth/client';
import { hubNavItems } from '@/features/workspaces/Hub';
import { clearAllOfflineItineraries } from '@/lib/offline-itinerary';
import { canInstallPwa, promptPwaInstall, subscribePwaInstall } from '@/lib/pwa';
import '@/features/money/money.css';
import '@/features/workspaces/workspaces.css';

export const REAUTH_DELETE_KEY = 'kinspace.reauthForDelete';

export function AccountSettingsPage() {
  const { session, profile, justCreated, savePreferences } = useAuth();
  const token = session?.access_token ?? '';
  const navigate = useNavigate();
  const { notify } = useToast();

  // Profile preferences
  const [name, setName] = useState(profile?.display_name ?? '');
  const [timezone, setTimezone] = useState(profile?.preferred_timezone ?? 'Asia/Kolkata');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [color, setColor] = useState<AvatarColor>(profile?.avatar_color ?? 'forest');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Export state
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);

  // Deletion check & form
  const [check, setCheck] = useState<DeletionCheck | null>(null);
  const [checkError, setCheckError] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [reason, setReason] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthJustDone, setReauthJustDone] = useState(() => {
    try {
      return (
        Boolean(session?.user.id) &&
        sessionStorage.getItem(REAUTH_DELETE_KEY) === `done:${session?.user.id}`
      );
    } catch {
      return false;
    }
  });
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Sign out & PWA install
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [installAvailable, setInstallAvailable] = useState(() => canInstallPwa());

  useEffect(() => subscribePwaInstall(() => setInstallAvailable(canInstallPwa())), []);

  const loadDeletionCheck = useCallback(async () => {
    if (!token) return;
    setCheckError('');
    try {
      const r = await fetch('/api/me/deletion-check', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) throw new Error('check');
      const json = (await r.json()) as { data: unknown };
      setCheck(deletionCheckSchema.parse(json.data));
    } catch {
      setCheckError('Could not check active workspaces and obligations right now.');
    }
  }, [token]);

  useEffect(() => {
    void loadDeletionCheck();
  }, [loadDeletionCheck]);

  if (justCreated) return <Navigate to="/onboarding" replace />;

  async function handleSavePreferences(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const cleanName = name.trim();
    if (cleanName.length < 1 || cleanName.length > 60) {
      setSaveError('Enter a display name between 1 and 60 characters.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      await savePreferences({
        display_name: cleanName,
        preferred_timezone: timezone,
        bio: bio.trim(),
        avatar_color: color,
      });
      notify({ kind: 'success', title: 'Account preferences saved' });
    } catch {
      setSaveError('Could not save your preferences. Please retry.');
    } finally {
      setSaving(false);
    }
  }

  async function handleExport(format: 'json' | 'csv') {
    if (!token || exporting) return;
    setExporting(format);
    try {
      const r = await fetch(`/api/me/export?format=${format}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error('export');
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kinspace-export-${stamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify({ kind: 'success', title: `Downloaded ${format.toUpperCase()} export` });
    } catch {
      notify({ kind: 'error', title: 'Could not prepare your export right now.' });
    } finally {
      setExporting(null);
    }
  }

  async function handleReauthenticate() {
    if (!supabase || !authCallbackUrl || !session?.user.id || reauthBusy) return;
    setReauthBusy(true);
    setDeleteError('');
    try {
      sessionStorage.setItem(REAUTH_DELETE_KEY, `pending:${session.user.id}`);
      if (session.user.app_metadata.provider === 'email') {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
        void navigate('/sign-in', { replace: true });
        return;
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: authCallbackUrl,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) {
        sessionStorage.removeItem(REAUTH_DELETE_KEY);
        setDeleteError('Could not start reauthentication. Try again.');
      }
    } catch {
      sessionStorage.removeItem(REAUTH_DELETE_KEY);
      setDeleteError('Could not start reauthentication. Try again.');
    } finally {
      setReauthBusy(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    if (deleteBusy) return;
    if (confirmPhrase !== 'DELETE MY ACCOUNT') {
      setDeleteError('Type DELETE MY ACCOUNT exactly to confirm.');
      return;
    }
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const r = await fetch('/api/me/delete', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          confirm_phrase: confirmPhrase,
          reason: reason.trim() ? reason.trim() : null,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      const payload = (await r.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;
      if (!r.ok) {
        setDeleteError(
          payload?.error?.message ?? 'Account deactivation failed. Resolve any blockers and retry.',
        );
        if (payload?.error?.code === 'REAUTH_REQUIRED') setReauthJustDone(false);
        void loadDeletionCheck();
        return;
      }
      try {
        sessionStorage.removeItem(REAUTH_DELETE_KEY);
      } catch {
        // Ignore restricted storage errors after account deactivation succeeded.
      }
      clearAllOfflineItineraries();
      await supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined);
      void navigate('/sign-in', {
        replace: true,
        state: {
          authError:
            'Your account has been deactivated and personal identifiers anonymized. Shared financial history was preserved.',
        },
      });
    } catch {
      setDeleteError('Could not reach the server. Please check your connection and retry.');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleLogout() {
    if (!supabase || logoutBusy) return;
    setLogoutBusy(true);
    try {
      clearAllOfflineItineraries();
      await supabase.auth.signOut({ scope: 'local' });
    } finally {
      setLogoutBusy(false);
    }
  }

  const canAttemptDelete = Boolean(check?.can_delete) && confirmPhrase === 'DELETE MY ACCOUNT';

  return (
    <AppShell context="Account & privacy" items={hubNavItems}>
      <PageEnter>
        <div className="hub-header">
          <div className="hub-greeting-block">
            <p className="hub-eyebrow">Account & privacy</p>
            <h1>Settings & your data</h1>
            <p className="hub-subtitle">
              Manage your profile, export your own records in JSON or CSV, review policies, or
              safely deactivate and anonymize your account.
            </p>
          </div>
          <Button variant="outline" loading={logoutBusy} onClick={() => void handleLogout()}>
            {!logoutBusy && <LogOut size={16} aria-hidden="true" />} Sign out
          </Button>
        </div>

        <div className="money-stack">
          {/* PROFILE & PREFERENCES */}
          <Card>
            <div className="money-head-row">
              <div className="flex items-center gap-3">
                <div>
                  <CardHeading>{profile?.display_name ?? 'Kinspace member'}</CardHeading>
                  <p className="money-meta">
                    <span className="ws-role-pill ws-role-owner">
                      <Check size={12} aria-hidden="true" /> Account verified
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <AvatarEditor
              key={profile?.id ?? session?.user.id}
              token={token}
              name={name}
              color={color}
            />
            <form className="ws-form mt-2" onSubmit={(e) => void handleSavePreferences(e)}>
              <div className="ws-form-row">
                <Field
                  label="Display name"
                  hint="Shown to roommates and travel buddies (1–60 chars)."
                >
                  {(attrs) => (
                    <Input
                      {...attrs}
                      value={name}
                      maxLength={60}
                      onChange={(e) => {
                        setName(e.target.value);
                        setSaveError('');
                      }}
                      disabled={saving}
                    />
                  )}
                </Field>
                <Field label="Preferred timezone" hint="Defaults to Asia/Kolkata.">
                  {(attrs) => (
                    <Select
                      {...attrs}
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      disabled={saving}
                    >
                      {commonTimezones.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <div className="ws-form-row">
                <Field label="About me" hint="A private note about you (up to 160 characters).">
                  {(attrs) => (
                    <Textarea
                      {...attrs}
                      value={bio}
                      maxLength={160}
                      rows={3}
                      onChange={(e) => setBio(e.target.value)}
                      disabled={saving}
                      placeholder="A little about yourself..."
                    />
                  )}
                </Field>
                <Field label="Avatar color" hint="Used when you don't have a photo.">
                  {(attrs) => (
                    <Select
                      {...attrs}
                      value={color}
                      onChange={(e) => setColor(e.target.value as AvatarColor)}
                      disabled={saving}
                    >
                      {avatarColors.map((option) => (
                        <option key={option} value={option}>
                          {option[0]?.toUpperCase() + option.slice(1)}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              {saveError && (
                <p className="ws-inline-error" role="alert">
                  {saveError}
                </p>
              )}
              <div>
                <Button type="submit" loading={saving}>
                  {saving ? 'Saving…' : 'Save preferences'}
                </Button>
              </div>
            </form>
          </Card>

          {/* DATA EXPORT */}
          <Card>
            <CardHeading>
              <Download size={18} className="inline mr-1.5" aria-hidden="true" />
              Export your data
            </CardHeading>
            <p className="kit-caption">
              Download strictly your own records via your authenticated session: profile, workspace
              memberships, owner-only personal travel expenses, personal checklists, private 1-to-1
              IOUs, and messages you sent. Other members’ private data is never included.
            </p>
            <div className="hub-actions mt-2">
              <Button
                variant="outline"
                loading={exporting === 'json'}
                onClick={() => void handleExport('json')}
              >
                <FileJson size={16} aria-hidden="true" /> Download JSON
              </Button>
              <Button
                variant="outline"
                loading={exporting === 'csv'}
                onClick={() => void handleExport('csv')}
              >
                <FileSpreadsheet size={16} aria-hidden="true" /> Download CSV
              </Button>
            </div>
          </Card>

          {/* PRIVACY & LEGAL */}
          <Card>
            <CardHeading>
              <ShieldCheck size={18} className="inline mr-1.5" aria-hidden="true" />
              Privacy & terms
            </CardHeading>
            <p className="kit-caption">
              Kinspace uses Supabase Auth for Google and email sign-in, never stores passwords in
              its profiles, strips Google provider tokens from local storage, and enforces row-level
              security in PostgreSQL.
            </p>
            <div className="hub-actions mt-2">
              <Button asChild variant="outline">
                <Link to="/privacy">Privacy policy</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/terms">Terms of service</Link>
              </Button>
            </div>
          </Card>

          {installAvailable && (
            <Card>
              <CardHeading>
                <Smartphone size={18} className="inline mr-1.5" aria-hidden="true" />
                Install Kinspace
              </CardHeading>
              <p className="kit-caption">
                Add Kinspace to your home screen or desktop for faster access and opt-in read-only
                trip itineraries. Tokens, private IOUs, personal expenses, and chat are never cached
                offline.
              </p>
              <div className="hub-actions mt-2">
                <Button
                  variant="outline"
                  onClick={() =>
                    void promptPwaInstall().then((outcome) => {
                      if (outcome === 'accepted') {
                        notify({ kind: 'success', title: 'Kinspace installed' });
                      }
                    })
                  }
                >
                  <Smartphone size={16} aria-hidden="true" /> Install Kinspace app
                </Button>
              </div>
            </Card>
          )}

          {/* DANGER ZONE: SAFE ACCOUNT DELETION */}
          <Card className="ws-danger-zone">
            <CardHeading>
              <AlertTriangle size={18} className="inline mr-1.5" aria-hidden="true" />
              Deactivate & anonymize account
            </CardHeading>
            <p className="kit-caption">
              Removes your access to active workspaces (rotating Realtime channel versions), deletes
              your personal travel expenses & personal checklists, and anonymizes your name to
              “Former Member” / “Deleted User” so shared financial history stays accurate. Final
              erasure of the underlying authentication record in Supabase Auth requires owner-side
              admin cleanup because no service key is exposed in the app.
            </p>

            {checkError && (
              <Feedback
                kind="error"
                title="Could not check obligations"
                description={checkError}
                action={
                  <Button variant="outline" onClick={() => void loadDeletionCheck()}>
                    Retry
                  </Button>
                }
              />
            )}

            {check && (
              <ul className="ws-roadmap-list tabular-nums mt-2">
                <li>
                  <LockKeyhole size={15} aria-hidden="true" /> Owned active workspaces:{' '}
                  <strong>{check.owned_workspaces_count}</strong>{' '}
                  {check.owned_workspaces_count > 0 && (
                    <Link to="/hub" className="travel-link-anchor ml-1">
                      Transfer or archive
                    </Link>
                  )}
                </li>
                <li>
                  <LockKeyhole size={15} aria-hidden="true" /> Pending/active private IOUs:{' '}
                  <strong>{check.open_ious_count}</strong>{' '}
                  {check.open_ious_count > 0 && (
                    <Link to="/ious" className="travel-link-anchor ml-1">
                      Open Private IOUs
                    </Link>
                  )}
                </li>
                <li>
                  <LockKeyhole size={15} aria-hidden="true" /> Pending settlements:{' '}
                  <strong>{check.pending_settlements_count}</strong>
                  {check.pending_settlements_count > 0 && (
                    <Link to="/activity" className="travel-link-anchor ml-1">
                      Review in Activity
                    </Link>
                  )}
                </li>
                <li>
                  <LockKeyhole size={15} aria-hidden="true" /> Pending expense approvals:{' '}
                  <strong>{check.pending_approvals_count}</strong>
                  {check.pending_approvals_count > 0 && (
                    <Link to="/activity" className="travel-link-anchor ml-1">
                      Review in Activity
                    </Link>
                  )}
                </li>
              </ul>
            )}

            <div className="hub-actions mt-3">
              <Button
                variant="outline"
                loading={reauthBusy}
                onClick={() => void handleReauthenticate()}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                {reauthJustDone ? 'Reauthenticated — refresh again' : 'Sign in again'}
              </Button>
            </div>

            <form className="ws-form mt-3" onSubmit={(e) => void handleDeleteAccount(e)}>
              <Field
                label="Type DELETE MY ACCOUNT to confirm"
                hint="Required alongside a fresh sign-in (within 15 minutes)."
              >
                {(attrs) => (
                  <Input
                    {...attrs}
                    value={confirmPhrase}
                    onChange={(e) => {
                      setConfirmPhrase(e.target.value);
                      setDeleteError('');
                    }}
                    placeholder="DELETE MY ACCOUNT"
                    disabled={deleteBusy}
                  />
                )}
              </Field>
              <Field label="Reason (optional)">
                {(attrs) => (
                  <Textarea
                    {...attrs}
                    rows={2}
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={deleteBusy}
                  />
                )}
              </Field>
              {deleteError && (
                <p className="ws-inline-error" role="alert">
                  {deleteError}
                </p>
              )}
              <div>
                <Button
                  type="submit"
                  variant="outline"
                  loading={deleteBusy}
                  disabled={!canAttemptDelete || deleteBusy}
                >
                  <Trash2 size={16} aria-hidden="true" /> Deactivate & anonymize my account
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </PageEnter>
    </AppShell>
  );
}
