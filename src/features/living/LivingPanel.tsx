import { Check, Plus, ReceiptText, RotateCw, ShoppingBasket, Wrench } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  formatPaiseToInr,
  parseInrToPaise,
  parsePaiseString,
  serializePaise,
} from '../../../shared/financial/money';
import type { LivingSnapshot } from '../../../shared/schemas/living';
import type { WorkspaceMember } from '../../../shared/schemas/workspaces';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { WorkspaceApiError } from '../workspaces/api';
import {
  addGroceryItem,
  completeChore,
  convertGroceries,
  convertMaintenance,
  createBillTemplate,
  createChore,
  createMaintenanceRequest,
  getLivingSnapshot,
  recordBillPayment,
  toggleGroceryItem,
  updateMaintenanceStatus,
} from './api';
import '@/features/money/money.css';

function memberName(members: readonly WorkspaceMember[], id: string): string {
  return members.find((m) => m.id === id)?.display_name_snapshot ?? 'Member';
}

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

export function LivingPanel({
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
  const [data, setData] = useState<LivingSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);

  // Bill template modal
  const [billOpen, setBillOpen] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('5');
  const [billCadence, setBillCadence] = useState<'monthly' | 'quarterly' | 'once'>('monthly');

  // Bill payment modal
  const [payBillId, setPayBillId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payPeriod, setPayPeriod] = useState(currentPeriod());
  const [payIdem, setPayIdem] = useState(() => crypto.randomUUID());

  // Chore modal
  const [choreOpen, setChoreOpen] = useState(false);
  const [choreTitle, setChoreTitle] = useState('');
  const [choreCadence, setChoreCadence] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  // Groceries
  const [grocName, setGrocName] = useState('');
  const [grocQty, setGrocQty] = useState('');
  const [grocConvertOpen, setGrocConvertOpen] = useState(false);
  const [grocTotal, setGrocTotal] = useState('');
  const [grocIdem, setGrocIdem] = useState(() => crypto.randomUUID());

  // Maintenance
  const [maintOpen, setMaintOpen] = useState(false);
  const [maintTitle, setMaintTitle] = useState('');
  const [maintDesc, setMaintDesc] = useState('');
  const [maintPriority, setMaintPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [convertMaintId, setConvertMaintId] = useState<string | null>(null);
  const [convertMaintAmt, setConvertMaintAmt] = useState('');
  const [maintIdem, setMaintIdem] = useState(() => crypto.randomUUID());

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getLivingSnapshot(token, workspaceId));
    } catch (err) {
      setError(err instanceof WorkspaceApiError ? err.message : 'Could not load household tools.');
    }
  }, [token, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddBill(e: FormEvent) {
    e.preventDefault();
    try {
      const minor = parseInrToPaise(billAmount);
      await createBillTemplate(token, workspaceId, {
        title: billTitle.trim(),
        category: 'Utilities',
        expected_minor: serializePaise(minor),
        due_day: Math.min(28, Math.max(1, Number.parseInt(billDueDay, 10) || 1)),
        cadence: billCadence,
      });
      setBillOpen(false);
      setBillTitle('');
      setBillAmount('');
      notify({ kind: 'success', title: 'Recurring bill added' });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Could not add bill',
      });
    }
  }

  async function handlePayBill(e: FormEvent) {
    e.preventDefault();
    if (!payBillId) return;
    try {
      const minor = parseInrToPaise(payAmount);
      await recordBillPayment(token, workspaceId, {
        bill_template_id: payBillId,
        payer_member_id: callerMemberId,
        amount_minor: serializePaise(minor),
        billing_period: payPeriod,
        split_member_ids: activeMembers.map((m) => m.id),
        idempotency_key: payIdem,
      });
      setPayBillId(null);
      notify({ kind: 'success', title: 'Provider payment recorded & linked to Expenses' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Payment failed' });
    }
  }

  async function handleAddChore(e: FormEvent) {
    e.preventDefault();
    if (choreTitle.trim().length < 2) return;
    try {
      await createChore(token, workspaceId, {
        title: choreTitle.trim(),
        cadence: choreCadence,
        rotation_member_ids: activeMembers.map((m) => m.id),
      });
      setChoreOpen(false);
      setChoreTitle('');
      notify({ kind: 'success', title: 'Rotating chore created' });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Could not create chore',
      });
    }
  }

  async function handleAddGrocery(e: FormEvent) {
    e.preventDefault();
    if (!grocName.trim()) return;
    try {
      await addGroceryItem(token, workspaceId, {
        name: grocName.trim(),
        quantity: grocQty.trim() || null,
      });
      setGrocName('');
      setGrocQty('');
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not add item' });
    }
  }

  async function handleConvertGroceries(e: FormEvent) {
    e.preventDefault();
    const boughtIds = (data?.groceries ?? []).filter((g) => g.status === 'bought').map((g) => g.id);
    if (boughtIds.length === 0) return;
    try {
      const minor = parseInrToPaise(grocTotal);
      await convertGroceries(token, workspaceId, {
        item_ids: boughtIds,
        payer_member_id: callerMemberId,
        total_minor: serializePaise(minor),
        split_member_ids: activeMembers.map((m) => m.id),
        idempotency_key: grocIdem,
      });
      setGrocConvertOpen(false);
      setGrocTotal('');
      notify({ kind: 'success', title: 'Grocery run converted to a shared expense' });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Could not convert groceries',
      });
    }
  }

  async function handleAddMaint(e: FormEvent) {
    e.preventDefault();
    if (maintTitle.trim().length < 2) return;
    try {
      await createMaintenanceRequest(token, workspaceId, {
        title: maintTitle.trim(),
        description: maintDesc.trim() || null,
        priority: maintPriority,
      });
      setMaintOpen(false);
      setMaintTitle('');
      setMaintDesc('');
      notify({ kind: 'success', title: 'Maintenance request logged' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not save' });
    }
  }

  async function handleConvertMaint(e: FormEvent) {
    e.preventDefault();
    if (!convertMaintId) return;
    try {
      const minor = parseInrToPaise(convertMaintAmt);
      await convertMaintenance(token, workspaceId, convertMaintId, {
        payer_member_id: callerMemberId,
        total_minor: serializePaise(minor),
        split_member_ids: activeMembers.map((m) => m.id),
        idempotency_key: maintIdem,
      });
      setConvertMaintId(null);
      setConvertMaintAmt('');
      notify({ kind: 'success', title: 'Repair cost converted to a shared expense' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Conversion failed' });
    }
  }

  if (error) {
    return (
      <Feedback
        kind="error"
        title="Shared Living unavailable"
        description={error}
        action={
          <Button variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!data) {
    return <div className="ws-skeleton-card" style={{ height: 220 }} aria-busy="true" />;
  }

  const boughtGroceries = data.groceries.filter((g) => g.status === 'bought');
  const openChores = data.chore_occurrences.filter((o) => o.status === 'open');

  return (
    <div className="money-stack">
      {/* RECURRING BILLS */}
      <Card>
        <div className="money-head-row">
          <CardHeading>
            <ReceiptText size={18} className="inline mr-1.5" aria-hidden="true" />
            Recurring bills
          </CardHeading>
          {!isArchived && (
            <Dialog open={billOpen} onOpenChange={setBillOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus size={16} aria-hidden="true" /> Add bill
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Add recurring bill"
                description="Bill templates track obligations only — no expense is added until you record an actual provider payment."
              >
                <form className="ws-form" onSubmit={(e) => void handleAddBill(e)}>
                  <Field label="Bill name">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={billTitle}
                        onChange={(e) => setBillTitle(e.target.value)}
                        placeholder="e.g., Electricity"
                      />
                    )}
                  </Field>
                  <div className="ws-form-row">
                    <Field label="Expected INR (₹)">
                      {(attrs) => (
                        <Input
                          {...attrs}
                          inputMode="decimal"
                          value={billAmount}
                          onChange={(e) => setBillAmount(e.target.value)}
                          placeholder="2400"
                        />
                      )}
                    </Field>
                    <Field label="Due day (1–28)">
                      {(attrs) => (
                        <Input
                          {...attrs}
                          type="number"
                          min={1}
                          max={28}
                          value={billDueDay}
                          onChange={(e) => setBillDueDay(e.target.value)}
                        />
                      )}
                    </Field>
                  </div>
                  <Field label="Cadence">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={billCadence}
                        onChange={(e) =>
                          setBillCadence(e.target.value as 'monthly' | 'quarterly' | 'once')
                        }
                      >
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="once">One-time</option>
                      </Select>
                    )}
                  </Field>
                  <div className="ws-dialog-actions">
                    <Button variant="ghost" onClick={() => setBillOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">Save bill</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {data.bills.length === 0 ? (
          <p className="kit-caption">No recurring bills added yet.</p>
        ) : (
          <ul className="money-list">
            {data.bills.map((bill) => {
              const paid = data.bill_payments
                .filter((p) => p.bill_template_id === bill.id)
                .reduce((acc, p) => acc + parsePaiseString(p.amount_minor), 0n);
              return (
                <li key={bill.id} className="money-row money-row-top">
                  <div>
                    <p className="money-title">{bill.title}</p>
                    <div className="money-meta tabular-nums">
                      <span>
                        Expected {formatPaiseToInr(parsePaiseString(bill.expected_minor))}
                      </span>
                      <span>· Due day {bill.due_day}</span>
                      <span>· {bill.cadence}</span>
                      {paid > 0n && <span>· Paid {formatPaiseToInr(paid)}</span>}
                    </div>
                  </div>
                  {!isArchived && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setPayBillId(bill.id);
                        setPayAmount(String(parsePaiseString(bill.expected_minor) / 100n));
                        setPayPeriod(currentPeriod());
                        setPayIdem(crypto.randomUUID());
                      }}
                    >
                      Record payment
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* CHORES & ROTATION */}
      <Card>
        <div className="money-head-row">
          <CardHeading>
            <RotateCw size={18} className="inline mr-1.5" aria-hidden="true" />
            Chores & rotation
          </CardHeading>
          {!isArchived && (
            <Dialog open={choreOpen} onOpenChange={setChoreOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus size={16} aria-hidden="true" /> Add chore
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Add rotating chore"
                description="Completing an occurrence automatically assigns the next turn across active participants."
              >
                <form className="ws-form" onSubmit={(e) => void handleAddChore(e)}>
                  <Field label="Chore name">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={choreTitle}
                        onChange={(e) => setChoreTitle(e.target.value)}
                        placeholder="e.g., Kitchen reset"
                      />
                    )}
                  </Field>
                  <Field label="Cadence">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={choreCadence}
                        onChange={(e) =>
                          setChoreCadence(e.target.value as 'daily' | 'weekly' | 'monthly')
                        }
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </Select>
                    )}
                  </Field>
                  <div className="ws-dialog-actions">
                    <Button variant="ghost" onClick={() => setChoreOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">Create chore</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {openChores.length === 0 ? (
          <p className="kit-caption">No open chores scheduled right now.</p>
        ) : (
          <ul className="money-list">
            {openChores.map((occ) => {
              const tpl = data.chores.find((c) => c.id === occ.chore_template_id);
              return (
                <li key={occ.id} className="money-row money-row-top">
                  <div>
                    <p className="money-title">{tpl?.title ?? 'Chore'}</p>
                    <div className="money-meta">
                      <span className="ws-role-pill">
                        {memberName(members, occ.assigned_member_id)}
                      </span>
                      <span>Due {occ.due_on}</span>
                    </div>
                  </div>
                  {!isArchived && (
                    <Button
                      onClick={() =>
                        void completeChore(token, workspaceId, occ.id, 'done').then(() => {
                          notify({ kind: 'success', title: 'Chore completed & rotated' });
                          return load();
                        })
                      }
                    >
                      <Check size={15} aria-hidden="true" /> Done
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* GROCERIES */}
      <Card>
        <div className="money-head-row">
          <CardHeading>
            <ShoppingBasket size={18} className="inline mr-1.5" aria-hidden="true" />
            Shared groceries
          </CardHeading>
          {!isArchived && boughtGroceries.length > 0 && (
            <Button
              onClick={() => {
                setGrocTotal('');
                setGrocIdem(crypto.randomUUID());
                setGrocConvertOpen(true);
              }}
            >
              Convert {boughtGroceries.length} bought to expense
            </Button>
          )}
        </div>
        {!isArchived && (
          <form className="flex flex-wrap gap-2" onSubmit={(e) => void handleAddGrocery(e)}>
            <Input
              aria-label="Grocery item name"
              value={grocName}
              onChange={(e) => setGrocName(e.target.value)}
              placeholder="Add item (e.g., Milk)…"
              className="flex-1 min-w-[160px]"
            />
            <Input
              aria-label="Quantity"
              value={grocQty}
              onChange={(e) => setGrocQty(e.target.value)}
              placeholder="Qty"
              className="w-28"
            />
            <Button type="submit" variant="outline">
              Add
            </Button>
          </form>
        )}
        {data.groceries.length === 0 ? (
          <p className="kit-caption">Your grocery list is empty.</p>
        ) : (
          <ul className="money-list">
            {data.groceries.map((item) => (
              <li key={item.id} className="money-row money-row-top">
                <label className="inline-flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={item.status !== 'needed'}
                    disabled={isArchived || item.status === 'converted'}
                    onChange={() =>
                      void toggleGroceryItem(
                        token,
                        workspaceId,
                        item.id,
                        item.status === 'needed',
                      ).then(() => load())
                    }
                  />
                  <span className={item.status === 'converted' ? 'line-through opacity-70' : ''}>
                    {item.name}
                    {item.quantity ? ` · ${item.quantity}` : ''}
                  </span>
                </label>
                <span className="ws-role-pill">{item.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* MAINTENANCE */}
      <Card>
        <div className="money-head-row">
          <CardHeading>
            <Wrench size={18} className="inline mr-1.5" aria-hidden="true" />
            Maintenance requests
          </CardHeading>
          {!isArchived && (
            <Dialog open={maintOpen} onOpenChange={setMaintOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus size={16} aria-hidden="true" /> Log issue
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Log maintenance request"
                description="Track flat repairs and optionally convert the cost once into a shared expense."
              >
                <form className="ws-form" onSubmit={(e) => void handleAddMaint(e)}>
                  <Field label="Issue title">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={maintTitle}
                        onChange={(e) => setMaintTitle(e.target.value)}
                        placeholder="e.g., Kitchen tap leak"
                      />
                    )}
                  </Field>
                  <Field label="Description (optional)">
                    {(attrs) => (
                      <Textarea
                        {...attrs}
                        rows={2}
                        value={maintDesc}
                        onChange={(e) => setMaintDesc(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label="Priority">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={maintPriority}
                        onChange={(e) =>
                          setMaintPriority(e.target.value as 'low' | 'normal' | 'high')
                        }
                      >
                        <option value="low">Low</option>
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                      </Select>
                    )}
                  </Field>
                  <div className="ws-dialog-actions">
                    <Button variant="ghost" onClick={() => setMaintOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">Log issue</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {data.maintenance.length === 0 ? (
          <p className="kit-caption">No maintenance issues logged.</p>
        ) : (
          <ul className="money-list">
            {data.maintenance.map((req) => (
              <li key={req.id} className="money-row">
                <div className="money-row-top">
                  <div>
                    <p className="money-title">{req.title}</p>
                    <div className="money-meta">
                      <span className="ws-role-pill">{req.priority}</span>
                      <span className="ws-role-pill">{req.status}</span>
                      {req.converted_expense_id && (
                        <span className="ws-role-pill ws-role-owner">Expense linked</span>
                      )}
                    </div>
                  </div>
                  {!isArchived && (
                    <div className="money-actions">
                      {req.status !== 'resolved' && (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            void updateMaintenanceStatus(
                              token,
                              workspaceId,
                              req.id,
                              req.status === 'open' ? 'in_progress' : 'resolved',
                            ).then(() => load())
                          }
                        >
                          {req.status === 'open' ? 'Start' : 'Mark resolved'}
                        </Button>
                      )}
                      {!req.converted_expense_id && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setConvertMaintId(req.id);
                            setConvertMaintAmt('');
                            setMaintIdem(crypto.randomUUID());
                          }}
                        >
                          Convert cost
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Dialogs */}
      <Dialog open={!!payBillId} onOpenChange={(o) => !o && setPayBillId(null)}>
        <DialogContent
          title="Record provider payment"
          description="Supports full or partial payments. Creates exactly one linked shared expense split equally among active participants."
        >
          <form className="ws-form" onSubmit={(e) => void handlePayBill(e)}>
            <div className="ws-form-row">
              <Field label="Paid amount (INR ₹)">
                {(attrs) => (
                  <Input
                    {...attrs}
                    inputMode="decimal"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Billing month (YYYY-MM)">
                {(attrs) => (
                  <Input
                    {...attrs}
                    value={payPeriod}
                    onChange={(e) => setPayPeriod(e.target.value)}
                    placeholder="2026-12"
                  />
                )}
              </Field>
            </div>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setPayBillId(null)}>
                Cancel
              </Button>
              <Button type="submit">Record & add expense</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={grocConvertOpen} onOpenChange={setGrocConvertOpen}>
        <DialogContent
          title="Convert groceries to expense"
          description="Creates one shared expense and locks the bought items so they cannot be duplicated."
        >
          <form className="ws-form" onSubmit={(e) => void handleConvertGroceries(e)}>
            <Field label="Total bill (INR ₹)">
              {(attrs) => (
                <Input
                  {...attrs}
                  inputMode="decimal"
                  value={grocTotal}
                  onChange={(e) => setGrocTotal(e.target.value)}
                  placeholder="850"
                />
              )}
            </Field>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setGrocConvertOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create grocery expense</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!convertMaintId} onOpenChange={(o) => !o && setConvertMaintId(null)}>
        <DialogContent
          title="Convert repair cost to expense"
          description="Links this repair once to a shared expense."
        >
          <form className="ws-form" onSubmit={(e) => void handleConvertMaint(e)}>
            <Field label="Repair cost (INR ₹)">
              {(attrs) => (
                <Input
                  {...attrs}
                  inputMode="decimal"
                  value={convertMaintAmt}
                  onChange={(e) => setConvertMaintAmt(e.target.value)}
                  placeholder="450"
                />
              )}
            </Field>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setConvertMaintId(null)}>
                Cancel
              </Button>
              <Button type="submit">Convert to expense</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
