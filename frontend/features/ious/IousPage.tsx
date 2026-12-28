import { Check, Copy, LockKeyhole, Plus, Send } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  formatPaiseToInr,
  parseInrToPaise,
  parsePaiseString,
  serializePaise,
} from '../../../others/shared/financial/money';
import type { IouView } from '../../../others/shared/schemas/ious';
import type { SettlementMethod } from '../../../others/shared/schemas/money';
import { AppShell } from '@/components/layout/AppShell';
import { PageEnter } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  createIou,
  listIous,
  recordIouRepayment,
  respondIou,
  respondIouRepayment,
} from '@/features/money/api';
import { WorkspaceApiError } from '@/features/workspaces/api';
import { hubNavItems } from '@/features/workspaces/Hub';
import '@/features/money/money.css';
import '@/features/workspaces/workspaces.css';

export function IousPage() {
  const { session } = useAuth();
  const token = session?.access_token ?? '';
  const userId = session?.user.id ?? '';
  const { notify } = useToast();

  const [ious, setIous] = useState<IouView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [direction, setDirection] = useState<'lent' | 'borrowed'>('lent');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [note, setNote] = useState('');
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  // Repayment dialog
  const [repayTarget, setRepayTarget] = useState<IouView | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<SettlementMethod>('upi');
  const [repayIdem, setRepayIdem] = useState(() => crypto.randomUUID());
  const [repayBusy, setRepayBusy] = useState(false);
  const [repayError, setRepayError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      setIous(await listIous(token));
    } catch (err) {
      setError(err instanceof WorkspaceApiError ? err.message : 'Could not load private IOUs.');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    let minor: bigint;
    try {
      minor = parseInrToPaise(amount);
      if (minor <= 0n) throw new Error('Enter an amount greater than zero.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid amount.');
      return;
    }
    if (title.trim().length < 2) {
      setFormError('Add a short title (at least 2 characters).');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const created = await createIou(token, {
        direction,
        principal_minor: serializePaise(minor),
        title: title.trim(),
        due_on: dueOn || null,
        note: note.trim() ? note.trim() : null,
        idempotency_key: idemKey,
      });
      setInviteLink(`${window.location.origin}${created.invite_path}`);
      setCreateOpen(false);
      setTitle('');
      setAmount('');
      setNote('');
      setDueOn('');
      notify({ kind: 'success', title: 'Private IOU link created' });
      await load();
    } catch (err) {
      setFormError(err instanceof WorkspaceApiError ? err.message : 'Could not create IOU.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRepay(e: FormEvent) {
    e.preventDefault();
    if (!repayTarget || repayBusy) return;
    let minor: bigint;
    try {
      minor = parseInrToPaise(repayAmount);
      if (minor <= 0n) throw new Error('Enter an amount greater than zero.');
    } catch (err) {
      setRepayError(err instanceof Error ? err.message : 'Invalid amount.');
      return;
    }
    setRepayBusy(true);
    setRepayError('');
    try {
      await recordIouRepayment(token, repayTarget.id, {
        amount_minor: serializePaise(minor),
        method: repayMethod,
        idempotency_key: repayIdem,
      });
      setRepayTarget(null);
      notify({ kind: 'success', title: 'Repayment recorded — awaiting lender confirmation' });
      await load();
    } catch (err) {
      setRepayError(err instanceof WorkspaceApiError ? err.message : 'Could not record repayment.');
    } finally {
      setRepayBusy(false);
    }
  }

  return (
    <AppShell context="Private IOUs" items={hubNavItems}>
      <PageEnter>
        <div className="hub-header">
          <div className="hub-greeting-block">
            <p className="hub-eyebrow">Strictly 2 people</p>
            <h1>Private IOUs</h1>
            <p className="hub-subtitle">
              Track personal one-to-one loans completely outside every shared flat or trip.
            </p>
          </div>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button
                onClick={() => {
                  setIdemKey(crypto.randomUUID());
                  setFormError('');
                }}
              >
                <Plus size={17} aria-hidden="true" /> New private IOU
              </Button>
            </DialogTrigger>
            <DialogContent
              title="New private 1-to-1 IOU"
              description="Share the generated one-time link with your friend. No public user search or account enumeration."
            >
              <form className="ws-form" onSubmit={(e) => void handleCreate(e)}>
                <div className="ws-type-picker" role="group" aria-label="IOU direction">
                  <button
                    type="button"
                    aria-pressed={direction === 'lent'}
                    className={
                      direction === 'lent' ? 'ws-type-option is-selected' : 'ws-type-option'
                    }
                    onClick={() => setDirection('lent')}
                  >
                    <strong>I lent money</strong>
                    <small>They owe you</small>
                  </button>
                  <button
                    type="button"
                    aria-pressed={direction === 'borrowed'}
                    className={
                      direction === 'borrowed' ? 'ws-type-option is-selected' : 'ws-type-option'
                    }
                    onClick={() => setDirection('borrowed')}
                  >
                    <strong>I borrowed money</strong>
                    <small>You owe them</small>
                  </button>
                </div>
                <Field label="What is it for?">
                  {(attrs) => (
                    <Input
                      {...attrs}
                      maxLength={100}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Concert ticket"
                    />
                  )}
                </Field>
                <div className="ws-form-row">
                  <Field label="Amount (INR ₹)">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        inputMode="decimal"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="1500.00"
                      />
                    )}
                  </Field>
                  <Field label="Due date (optional)">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        type="date"
                        value={dueOn}
                        onChange={(e) => setDueOn(e.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <Field label="Note (optional)">
                  {(attrs) => (
                    <Textarea
                      {...attrs}
                      rows={2}
                      maxLength={280}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  )}
                </Field>
                {formError && (
                  <p className="ws-inline-error" role="alert">
                    {formError}
                  </p>
                )}
                <div className="ws-dialog-actions">
                  <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={busy}>
                    Create invite link
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="money-privacy-banner">
          <LockKeyhole size={18} aria-hidden="true" />
          <span>
            Even owners and admins of your shared households or trips cannot view, search, or infer
            these private one-to-one records.
          </span>
        </div>

        {inviteLink && (
          <div className="ws-invite-reveal mb-5" role="status" aria-live="polite">
            <strong>Send this one-time private link to your friend (shown once only):</strong>
            <div className="ws-invite-field">
              <span className="ws-invite-code-box">{inviteLink}</span>
              <Button
                onClick={() => {
                  void navigator.clipboard.writeText(inviteLink).then(
                    () => notify({ kind: 'success', title: 'Private IOU link copied' }),
                    () => notify({ kind: 'error', title: 'Copy failed — select manually' }),
                  );
                }}
              >
                <Copy size={15} aria-hidden="true" /> Copy link
              </Button>
            </div>
          </div>
        )}

        {error && <Feedback kind="error" title="Private IOUs unavailable" description={error} />}
        {!error && ious === null && (
          <div className="ws-skeleton-card" style={{ height: 140 }} aria-busy="true" />
        )}
        {!error && ious !== null && ious.length === 0 && (
          <Feedback
            kind="empty"
            title="No private IOUs yet"
            description="Create a private 1-to-1 IOU request and share its one-time link with your friend."
          />
        )}

        {!error && ious !== null && ious.length > 0 && (
          <div className="money-stack">
            {ious.map((iou) => {
              const principal = parsePaiseString(iou.principal_minor);
              const remaining = parsePaiseString(iou.remaining_minor);
              return (
                <Card key={iou.id}>
                  <div className="money-row-top">
                    <div>
                      <CardHeading>{iou.title}</CardHeading>
                      <div className="money-meta">
                        <span className="ws-role-pill">
                          {iou.caller_role === 'lender' ? 'You lent' : 'You borrowed'}
                        </span>
                        <span
                          className={`ws-role-pill ${
                            iou.status === 'active' || iou.status === 'settled'
                              ? 'ws-role-owner'
                              : iou.status === 'pending'
                                ? 'ws-role-admin'
                                : 'ws-status-archived'
                          }`}
                        >
                          {iou.status}
                        </span>
                        {iou.due_on && <span>Due {iou.due_on}</span>}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`money-amount tabular-nums ${
                          iou.caller_role === 'lender' ? 'money-positive' : 'money-negative'
                        }`}
                      >
                        {formatPaiseToInr(remaining)} open
                      </span>
                      <p className="kit-caption tabular-nums">of {formatPaiseToInr(principal)}</p>
                    </div>
                  </div>

                  <div className="money-actions">
                    {iou.status === 'pending' && iou.created_by === userId && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          void respondIou(token, iou.id, 'cancel').then(() => {
                            notify({ kind: 'success', title: 'IOU cancelled' });
                            return load();
                          })
                        }
                      >
                        Cancel request
                      </Button>
                    )}
                    {iou.status === 'active' &&
                      iou.caller_role === 'borrower' &&
                      remaining > 0n && (
                        <Button
                          onClick={() => {
                            setRepayTarget(iou);
                            setRepayAmount('');
                            setRepayIdem(crypto.randomUUID());
                            setRepayError('');
                          }}
                        >
                          <Send size={15} aria-hidden="true" /> Record repayment
                        </Button>
                      )}
                  </div>

                  {iou.repayments.length > 0 && (
                    <ul className="money-list">
                      {iou.repayments.map((r) => (
                        <li key={r.id} className="money-row money-row-top">
                          <div>
                            <strong className="tabular-nums">
                              {formatPaiseToInr(parsePaiseString(r.amount_minor))}
                            </strong>
                            <div className="money-meta">
                              <span>{r.method.toUpperCase()}</span>
                              <span>{r.paid_on}</span>
                              <span className="ws-role-pill">{r.status}</span>
                            </div>
                          </div>
                          {r.status === 'pending' && (
                            <div className="money-actions">
                              {r.recipient_id === userId && (
                                <>
                                  <Button
                                    onClick={() =>
                                      void respondIouRepayment(token, r.id, 'confirm').then(() => {
                                        notify({ kind: 'success', title: 'Repayment confirmed' });
                                        return load();
                                      })
                                    }
                                  >
                                    <Check size={15} aria-hidden="true" /> Confirm
                                  </Button>
                                  <Button
                                    variant="outline"
                                    onClick={() =>
                                      void respondIouRepayment(token, r.id, 'reject').then(() =>
                                        load(),
                                      )
                                    }
                                  >
                                    Reject
                                  </Button>
                                </>
                              )}
                              {r.payer_id === userId && (
                                <Button
                                  variant="ghost"
                                  onClick={() =>
                                    void respondIouRepayment(token, r.id, 'cancel').then(() =>
                                      load(),
                                    )
                                  }
                                >
                                  Cancel
                                </Button>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>
        )}

        <Dialog open={!!repayTarget} onOpenChange={(o) => !o && setRepayTarget(null)}>
          <DialogContent
            title="Record external repayment"
            description="Only confirmable by the lender once received."
          >
            <form className="ws-form" onSubmit={(e) => void handleRepay(e)}>
              <Field label="Amount (INR ₹)">
                {(attrs) => (
                  <Input
                    {...attrs}
                    inputMode="decimal"
                    value={repayAmount}
                    onChange={(e) => setRepayAmount(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Method">
                {(attrs) => (
                  <Select
                    {...attrs}
                    value={repayMethod}
                    onChange={(e) => setRepayMethod(e.target.value as SettlementMethod)}
                  >
                    <option value="upi">UPI</option>
                    <option value="bank">Bank transfer</option>
                    <option value="cash">Cash</option>
                    <option value="other">Other</option>
                  </Select>
                )}
              </Field>
              {repayError && (
                <p className="ws-inline-error" role="alert">
                  {repayError}
                </p>
              )}
              <div className="ws-dialog-actions">
                <Button variant="ghost" onClick={() => setRepayTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={repayBusy}>
                  Record repayment
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageEnter>
    </AppShell>
  );
}
