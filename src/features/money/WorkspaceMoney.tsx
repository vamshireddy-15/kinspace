import { AlertTriangle, Check, History, Plus, Scale, Send } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  formatPaiseToInr,
  parseInrToPaise,
  parsePaiseString,
  serializePaise,
  splitEqual,
  splitShares,
} from '../../../shared/financial/money';
import type {
  BalancesView,
  ExpenseView,
  SettlementMethod,
  SettlementView,
  SplitMethod,
} from '../../../shared/schemas/money';
import type { WorkspaceMember } from '../../../shared/schemas/workspaces';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { WorkspaceApiError } from '../workspaces/api';
import {
  createExpense,
  getBalances,
  listExpenses,
  listSettlements,
  openDispute,
  proposeRevision,
  recordSettlement,
  resolveDispute,
  respondRevision,
  respondSettlement,
} from './api';
import './money.css';

const categories = ['General', 'Food', 'Groceries', 'Rent', 'Utilities', 'Travel'] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function memberLabel(members: readonly WorkspaceMember[], id: string): string {
  return members.find((m) => m.id === id)?.display_name_snapshot ?? 'Member';
}

export function ExpensesPanel({
  token,
  workspaceId,
  members,
  callerMemberId,
  isAdmin,
  isArchived,
}: {
  token: string;
  workspaceId: string;
  members: readonly WorkspaceMember[];
  callerMemberId: string;
  isAdmin: boolean;
  isArchived: boolean;
}) {
  const { notify } = useToast();
  const [expenses, setExpenses] = useState<ExpenseView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Create / Revision modal
  const [modalOpen, setModalOpen] = useState(false);
  const [revisingExpId, setRevisingExpId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('General');
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [payerId, setPayerId] = useState(callerMemberId);
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>(members.map((m) => m.id));
  const [splitValues, setSplitValues] = useState<Record<string, string>>({});
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  // Dispute modal
  const [disputeExpId, setDisputeExpId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [resolveTarget, setResolveTarget] = useState<string | null>(null);
  const [resolveNote, setResolveNote] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      setExpenses(await listExpenses(token, workspaceId));
    } catch (err) {
      setError(err instanceof WorkspaceApiError ? err.message : 'Could not load expenses.');
    }
  }, [token, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  function openNewExpense() {
    setRevisingExpId(null);
    setTitle('');
    setAmount('');
    setCategory('General');
    setOccurredOn(todayIso());
    setNote('');
    setPayerId(callerMemberId);
    setSplitMethod('equal');
    setSelectedIds(members.map((m) => m.id));
    setSplitValues({});
    setIdemKey(crypto.randomUUID());
    setFormError('');
    setModalOpen(true);
  }

  function openRevise(exp: ExpenseView) {
    const rev = exp.revisions.find((r) => r.id === exp.current_revision_id) ?? exp.revisions[0];
    if (!rev) return;
    setRevisingExpId(exp.id);
    setTitle(rev.title);
    setAmount(serializePaise(parsePaiseString(rev.total_minor) / 100n));
    setCategory(rev.category);
    setOccurredOn(rev.occurred_on);
    setNote('');
    setPayerId(rev.payers[0]?.member_id ?? callerMemberId);
    setSplitMethod('equal');
    setSelectedIds(rev.splits.map((s) => s.member_id));
    setSplitValues({});
    setFormError('');
    setModalOpen(true);
  }

  const previewText = useMemo(() => {
    try {
      const total = parseInrToPaise(amount || '0');
      if (total <= 0n || selectedIds.length === 0) return null;
      if (splitMethod === 'equal') {
        const res = splitEqual(total, selectedIds);
        return res
          .map((a) => `${memberLabel(members, a.member_id)}: ${formatPaiseToInr(a.owed_minor)}`)
          .join(' · ');
      }
      if (splitMethod === 'shares') {
        const entries = selectedIds.map((id) => ({
          member_id: id,
          shares: Number.parseInt(splitValues[id] || '1', 10) || 1,
        }));
        const res = splitShares(total, entries);
        return res
          .map((a) => `${memberLabel(members, a.member_id)}: ${formatPaiseToInr(a.owed_minor)}`)
          .join(' · ');
      }
      return null;
    } catch {
      return null;
    }
  }, [amount, members, selectedIds, splitMethod, splitValues]);

  async function handleSubmitExpense(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    let totalMinor: bigint;
    try {
      totalMinor = parseInrToPaise(amount);
      if (totalMinor <= 0n) throw new Error('Amount must be greater than zero.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Enter a valid amount.');
      return;
    }
    if (title.trim().length < 2) {
      setFormError('Enter an expense title (at least 2 characters).');
      return;
    }
    if (selectedIds.length === 0) {
      setFormError('Select at least one member to split with.');
      return;
    }

    const splits = selectedIds.map((id) => {
      if (splitMethod === 'exact') {
        const minor = parseInrToPaise(splitValues[id] || '0');
        return { member_id: id, value: serializePaise(minor) };
      }
      if (splitMethod === 'percentage') {
        const pct = Number.parseFloat(splitValues[id] || '0');
        return { member_id: id, value: String(Math.round(pct * 100)) };
      }
      if (splitMethod === 'shares') {
        return { member_id: id, value: String(Number.parseInt(splitValues[id] || '1', 10) || 1) };
      }
      return { member_id: id };
    });

    setBusy(true);
    setFormError('');
    try {
      const base = {
        title: title.trim(),
        category,
        total_minor: serializePaise(totalMinor),
        occurred_on: occurredOn,
        note: note.trim() ? note.trim() : null,
        split_method: splitMethod,
        payers: [{ member_id: payerId, paid_minor: serializePaise(totalMinor) }],
        splits,
      };
      if (revisingExpId) {
        await proposeRevision(token, workspaceId, revisingExpId, base);
        notify({ kind: 'success', title: 'Revision proposed' });
      } else {
        await createExpense(token, workspaceId, { ...base, idempotency_key: idemKey });
        notify({ kind: 'success', title: 'Expense recorded' });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof WorkspaceApiError ? err.message : 'Could not save expense.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevisionDecision(revId: string, decision: 'approved' | 'rejected') {
    try {
      await respondRevision(token, workspaceId, revId, decision);
      notify({
        kind: 'success',
        title: decision === 'approved' ? 'Revision approved' : 'Revision rejected',
      });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not record decision',
      });
    }
  }

  async function handleOpenDispute(e: FormEvent) {
    e.preventDefault();
    if (!disputeExpId || disputeReason.trim().length < 3) return;
    try {
      await openDispute(token, workspaceId, disputeExpId, disputeReason.trim());
      setDisputeExpId(null);
      setDisputeReason('');
      notify({ kind: 'success', title: 'Dispute flagged' });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not open dispute',
      });
    }
  }

  async function handleResolveDispute(e: FormEvent) {
    e.preventDefault();
    if (!resolveTarget || !resolveNote.trim()) return;
    try {
      await resolveDispute(token, workspaceId, resolveTarget, resolveNote.trim());
      setResolveTarget(null);
      setResolveNote('');
      notify({ kind: 'success', title: 'Dispute resolved' });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Could not resolve dispute',
      });
    }
  }

  return (
    <div className="money-stack">
      <Card>
        <div className="money-head-row">
          <CardHeading>Shared expenses</CardHeading>
          {!isArchived && (
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
              <DialogTrigger asChild>
                <Button onClick={openNewExpense}>
                  <Plus size={17} aria-hidden="true" /> Add expense
                </Button>
              </DialogTrigger>
              <DialogContent
                title={revisingExpId ? 'Propose correction' : 'Add shared expense'}
                description={
                  revisingExpId
                    ? 'Affected members must approve before the current effective amount changes.'
                    : 'All splits are computed in exact integer paise (INR).'
                }
              >
                <form
                  className="ws-form money-dialog-scroll"
                  onSubmit={(e) => {
                    void handleSubmitExpense(e);
                  }}
                >
                  <Field label="Title">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={title}
                        maxLength={100}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Sunday groceries"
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
                          placeholder="1250.00"
                        />
                      )}
                    </Field>
                    <Field label="Category">
                      {(attrs) => (
                        <Select
                          {...attrs}
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </div>
                  <div className="ws-form-row">
                    <Field label="Paid by">
                      {(attrs) => (
                        <Select
                          {...attrs}
                          value={payerId}
                          onChange={(e) => setPayerId(e.target.value)}
                        >
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.display_name_snapshot ?? 'Member'}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label="Date">
                      {(attrs) => (
                        <Input
                          {...attrs}
                          type="date"
                          value={occurredOn}
                          onChange={(e) => setOccurredOn(e.target.value)}
                        />
                      )}
                    </Field>
                  </div>
                  <Field label="Split method">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={splitMethod}
                        onChange={(e) => setSplitMethod(e.target.value as SplitMethod)}
                      >
                        <option value="equal">Equal</option>
                        <option value="exact">Exact INR</option>
                        <option value="percentage">Percentage (%)</option>
                        <option value="shares">Weighted shares</option>
                      </Select>
                    )}
                  </Field>
                  <div className="money-split-list">
                    {members.map((m) => {
                      const checked = selectedIds.includes(m.id);
                      return (
                        <div key={m.id} className="money-split-row">
                          <label className="inline-flex items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedIds((cur) =>
                                  cur.includes(m.id)
                                    ? cur.filter((x) => x !== m.id)
                                    : [...cur, m.id],
                                )
                              }
                            />
                            {m.display_name_snapshot ?? 'Member'}
                          </label>
                          {checked && splitMethod !== 'equal' && (
                            <Input
                              className="money-split-value"
                              inputMode="decimal"
                              placeholder={
                                splitMethod === 'exact'
                                  ? '₹'
                                  : splitMethod === 'percentage'
                                    ? '%'
                                    : 'Shares'
                              }
                              value={splitValues[m.id] ?? ''}
                              onChange={(e) =>
                                setSplitValues((prev) => ({ ...prev, [m.id]: e.target.value }))
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {previewText && (
                    <div className="money-preview-box">
                      <strong>Exact preview</strong>
                      <span className="tabular-nums">{previewText}</span>
                    </div>
                  )}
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
                    <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>
                      Cancel
                    </Button>
                    <Button type="submit" loading={busy}>
                      {revisingExpId ? 'Submit proposal' : 'Save expense'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {error && (
          <Feedback
            kind="error"
            title="Expenses unavailable"
            description={error}
            action={
              <Button variant="outline" onClick={() => void load()}>
                Retry
              </Button>
            }
          />
        )}

        {!error && expenses === null && (
          <div className="ws-skeleton-card" style={{ height: 140 }} aria-busy="true" />
        )}

        {!error && expenses !== null && expenses.length === 0 && (
          <Feedback
            kind="empty"
            title="No shared expenses yet"
            description="Record your first flat or trip expense. Balances update automatically using exact integer paise."
          />
        )}

        {!error && expenses !== null && expenses.length > 0 && (
          <ul className="money-list">
            {expenses.map((exp) => {
              const eff =
                exp.revisions.find((r) => r.id === exp.current_revision_id) ?? exp.revisions[0];
              if (!eff) return null;
              const openDisputes = exp.disputes.filter((d) => d.status === 'open');
              const pendingRevs = exp.revisions.filter((r) => r.status === 'pending_approval');
              const isOpen = expandedId === exp.id;
              return (
                <li key={exp.id} className="money-row">
                  <div className="money-row-top">
                    <div>
                      <p className="money-title">{eff.title}</p>
                      <div className="money-meta">
                        <span className="ws-role-pill">{eff.category}</span>
                        <span>{eff.occurred_on}</span>
                        <span>· {eff.split_method}</span>
                        {openDisputes.length > 0 && (
                          <span className="money-dispute-badge">
                            <AlertTriangle size={13} aria-hidden="true" /> Disputed
                          </span>
                        )}
                        {pendingRevs.length > 0 && (
                          <span className="ws-role-pill ws-role-admin">Approval pending</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="money-amount tabular-nums">
                        {formatPaiseToInr(parsePaiseString(eff.total_minor))}
                      </span>
                      <Button variant="ghost" onClick={() => setExpandedId(isOpen ? null : exp.id)}>
                        {isOpen ? 'Hide' : 'Details'}
                      </Button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="money-breakdown">
                      <div className="money-chip-row">
                        {eff.payers.map((p) => (
                          <span key={p.member_id} className="ws-role-pill tabular-nums">
                            Paid: {memberLabel(members, p.member_id)}{' '}
                            {formatPaiseToInr(parsePaiseString(p.paid_minor))}
                          </span>
                        ))}
                      </div>
                      <div className="money-chip-row">
                        {eff.splits.map((s) => (
                          <span key={s.member_id} className="ws-role-pill tabular-nums">
                            Owes: {memberLabel(members, s.member_id)}{' '}
                            {formatPaiseToInr(parsePaiseString(s.owed_minor))}
                          </span>
                        ))}
                      </div>

                      {pendingRevs.map((rev) => {
                        const myApproval = rev.approvals.find(
                          (a) => a.member_id === callerMemberId && a.decision === 'pending',
                        );
                        return (
                          <div key={rev.id} className="money-history">
                            <strong>
                              Proposed v{rev.revision_number}:{' '}
                              {formatPaiseToInr(parsePaiseString(rev.total_minor))} ({rev.title})
                            </strong>
                            {myApproval && (
                              <div className="money-actions">
                                <Button
                                  onClick={() => void handleRevisionDecision(rev.id, 'approved')}
                                >
                                  <Check size={15} aria-hidden="true" /> Approve
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={() => void handleRevisionDecision(rev.id, 'rejected')}
                                >
                                  Reject
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {openDisputes.map((d) => (
                        <div key={d.id} className="money-history">
                          <strong>Open dispute:</strong> {d.reason}
                          {isAdmin && (
                            <Button variant="outline" onClick={() => setResolveTarget(d.id)}>
                              Resolve
                            </Button>
                          )}
                        </div>
                      ))}

                      <div className="money-actions">
                        {!isArchived && (
                          <>
                            <Button variant="outline" onClick={() => openRevise(exp)}>
                              <History size={15} aria-hidden="true" /> Propose correction
                            </Button>
                            <Button variant="ghost" onClick={() => setDisputeExpId(exp.id)}>
                              <AlertTriangle size={15} aria-hidden="true" /> Flag dispute
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Dialog open={!!disputeExpId} onOpenChange={(o) => !o && setDisputeExpId(null)}>
        <DialogContent
          title="Flag a dispute"
          description="Disputed expenses stay visible and included in balances until resolved."
        >
          <form className="ws-form" onSubmit={(e) => void handleOpenDispute(e)}>
            <Field label="Reason">
              {(attrs) => (
                <Textarea
                  {...attrs}
                  rows={3}
                  maxLength={280}
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                />
              )}
            </Field>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setDisputeExpId(null)}>
                Cancel
              </Button>
              <Button type="submit">Flag dispute</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resolveTarget} onOpenChange={(o) => !o && setResolveTarget(null)}>
        <DialogContent title="Resolve dispute" description="Add a brief resolution note.">
          <form className="ws-form" onSubmit={(e) => void handleResolveDispute(e)}>
            <Field label="Resolution note">
              {(attrs) => (
                <Textarea
                  {...attrs}
                  rows={2}
                  maxLength={280}
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                />
              )}
            </Field>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setResolveTarget(null)}>
                Cancel
              </Button>
              <Button type="submit">Mark resolved</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function BalancesPanel({
  token,
  workspaceId,
  members,
  callerMemberId,
  isArchived,
}: {
  token: string;
  workspaceId: string;
  members: readonly WorkspaceMember[];
  callerMemberId: string;
  isArchived: boolean;
}) {
  const { notify } = useToast();
  const [balances, setBalances] = useState<BalancesView | null>(null);
  const [settlements, setSettlements] = useState<SettlementView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [settleOpen, setSettleOpen] = useState(false);
  const [toMemberId, setToMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<SettlementMethod>('upi');
  const [note, setNote] = useState('');
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const [b, s] = await Promise.all([
        getBalances(token, workspaceId),
        listSettlements(token, workspaceId),
      ]);
      setBalances(b);
      setSettlements(s);
    } catch (err) {
      setError(err instanceof WorkspaceApiError ? err.message : 'Could not load balances.');
    }
  }, [token, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  function openSettle(targetId?: string, suggestedMinor?: string) {
    const others = members.filter((m) => m.id !== callerMemberId);
    setToMemberId(targetId ?? others[0]?.id ?? '');
    if (suggestedMinor) {
      const p = parsePaiseString(suggestedMinor);
      const r = p / 100n;
      const rem = p % 100n;
      setAmount(rem === 0n ? r.toString() : `${r}.${rem.toString().padStart(2, '0')}`);
    } else {
      setAmount('');
    }
    setNote('');
    setIdemKey(crypto.randomUUID());
    setFormError('');
    setSettleOpen(true);
  }

  async function handleRecordSettlement(e: FormEvent) {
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
    setBusy(true);
    setFormError('');
    try {
      await recordSettlement(token, workspaceId, {
        to_member_id: toMemberId,
        amount_minor: serializePaise(minor),
        method,
        note: note.trim() ? note.trim() : null,
        idempotency_key: idemKey,
      });
      setSettleOpen(false);
      notify({ kind: 'success', title: 'Settlement recorded — awaiting recipient confirmation' });
      await load();
    } catch (err) {
      setFormError(err instanceof WorkspaceApiError ? err.message : 'Could not record payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRespond(id: string, action: 'confirm' | 'reject' | 'cancel') {
    try {
      await respondSettlement(token, workspaceId, id, action);
      notify({ kind: 'success', title: `Settlement ${action}ed` });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof WorkspaceApiError ? err.message : 'Action failed',
      });
    }
  }

  return (
    <div className="money-stack">
      <Card>
        <div className="money-head-row">
          <CardHeading>Net balances</CardHeading>
          {!isArchived && members.length > 1 && (
            <Button variant="outline" onClick={() => openSettle()}>
              <Send size={16} aria-hidden="true" /> Record external payment
            </Button>
          )}
        </div>
        <p className="kit-caption">
          Derived from effective revisions and <strong>confirmed</strong> settlements only. Pending
          transfers do not change balances until the recipient confirms.
        </p>

        {error && <Feedback kind="error" title="Balances unavailable" description={error} />}
        {!error && !balances && (
          <div className="ws-skeleton-card" style={{ height: 120 }} aria-busy="true" />
        )}
        {!error && balances && balances.members.length === 0 && (
          <Feedback
            kind="empty"
            title="All settled up"
            description="No shared expenses recorded yet."
          />
        )}
        {!error && balances && balances.members.length > 0 && (
          <ul className="money-list">
            {balances.members.map((row) => {
              const net = parsePaiseString(row.net_minor);
              return (
                <li key={row.member_id} className="money-row">
                  <div className="money-row-top">
                    <span className="money-title">{memberLabel(members, row.member_id)}</span>
                    <span
                      className={`money-amount tabular-nums ${
                        net > 0n ? 'money-positive' : net < 0n ? 'money-negative' : ''
                      }`}
                    >
                      {net > 0n
                        ? `+${formatPaiseToInr(net)}`
                        : net < 0n
                          ? formatPaiseToInr(net)
                          : 'Settled'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {balances && balances.suggestions.length > 0 && (
        <Card>
          <CardHeading>Suggested settlements</CardHeading>
          <ul className="money-list">
            {balances.suggestions.map((s) => (
              <li key={`${s.from_member_id}-${s.to_member_id}`} className="money-row money-row-top">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Scale size={16} aria-hidden="true" />
                  {memberLabel(members, s.from_member_id)} pays{' '}
                  {memberLabel(members, s.to_member_id)}{' '}
                  <strong className="tabular-nums">
                    {formatPaiseToInr(parsePaiseString(s.amount_minor))}
                  </strong>
                </span>
                {!isArchived && s.from_member_id === callerMemberId && (
                  <Button
                    variant="outline"
                    onClick={() => openSettle(s.to_member_id, s.amount_minor)}
                  >
                    Mark paid
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeading>Settlement history</CardHeading>
        {!settlements || settlements.length === 0 ? (
          <p className="kit-caption">No external settlements recorded yet.</p>
        ) : (
          <ul className="money-list">
            {settlements.map((s) => (
              <li key={s.id} className="money-row">
                <div className="money-row-top">
                  <div>
                    <p className="money-title">
                      {memberLabel(members, s.from_member_id)} →{' '}
                      {memberLabel(members, s.to_member_id)}
                    </p>
                    <div className="money-meta">
                      <span className="ws-role-pill">{s.method.toUpperCase()}</span>
                      <span>{s.settled_on}</span>
                      <span
                        className={`ws-role-pill ${
                          s.status === 'confirmed'
                            ? 'ws-role-owner'
                            : s.status === 'pending'
                              ? 'ws-role-admin'
                              : 'ws-status-archived'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>
                  </div>
                  <span className="money-amount tabular-nums">
                    {formatPaiseToInr(parsePaiseString(s.amount_minor))}
                  </span>
                </div>
                {s.status === 'pending' && (
                  <div className="money-actions">
                    {s.to_member_id === callerMemberId && (
                      <>
                        <Button onClick={() => void handleRespond(s.id, 'confirm')}>
                          <Check size={15} aria-hidden="true" /> Confirm received
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => void handleRespond(s.id, 'reject')}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {s.from_member_id === callerMemberId && (
                      <Button variant="ghost" onClick={() => void handleRespond(s.id, 'cancel')}>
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

      <Dialog open={settleOpen} onOpenChange={setSettleOpen}>
        <DialogContent
          title="Record external payment"
          description="Only record a real UPI, bank, or cash transfer you already sent. Kinspace never moves money."
        >
          <form className="ws-form" onSubmit={(e) => void handleRecordSettlement(e)}>
            <Field label="Paid to">
              {(attrs) => (
                <Select
                  {...attrs}
                  value={toMemberId}
                  onChange={(e) => setToMemberId(e.target.value)}
                >
                  {members
                    .filter((m) => m.id !== callerMemberId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.display_name_snapshot ?? 'Member'}
                      </option>
                    ))}
                </Select>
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
                    placeholder="500.00"
                  />
                )}
              </Field>
              <Field label="Method">
                {(attrs) => (
                  <Select
                    {...attrs}
                    value={method}
                    onChange={(e) => setMethod(e.target.value as SettlementMethod)}
                  >
                    <option value="upi">UPI</option>
                    <option value="bank">Bank transfer</option>
                    <option value="cash">Cash</option>
                    <option value="other">Other</option>
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Note (optional)">
              {(attrs) => (
                <Input
                  {...attrs}
                  maxLength={200}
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
              <Button variant="ghost" onClick={() => setSettleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Record payment
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
