/**
 * Runtime-neutral exact integer-paise financial engine.
 * Never uses floating-point arithmetic for monetary splits, sums, or balances.
 */

export type Allocation = {
  member_id: string;
  owed_minor: bigint;
};

export type PayerEntry = {
  member_id: string;
  paid_minor: bigint;
};

export type SettlementRecord = {
  from_member_id: string;
  to_member_id: string;
  amount_minor: bigint;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'recorded_manual';
};

export type SuggestedTransfer = {
  from_member_id: string;
  to_member_id: string;
  amount_minor: bigint;
};

const DECIMAL_INR_RE = /^\d{1,12}(?:\.\d{1,2})?$/;
const INTEGER_MINOR_RE = /^-?\d{1,18}$/;

/** Parse a user-entered rupee string (e.g. "₹1,250.50" or "99.5") into exact bigint paise. */
export function parseInrToPaise(input: string): bigint {
  const cleaned = input.replace(/[₹,\s]/g, '').trim();
  if (!DECIMAL_INR_RE.test(cleaned)) {
    throw new Error('Enter a valid non-negative INR amount with up to 2 decimal places.');
  }
  const [rupees = '0', frac = ''] = cleaned.split('.');
  const paise = BigInt(rupees) * 100n + BigInt(frac.padEnd(2, '0'));
  if (paise < 0n) throw new Error('Amount cannot be negative.');
  return paise;
}

/** Parse a decimal integer string from the API boundary into bigint paise. */
export function parsePaiseString(value: string): bigint {
  const trimmed = value.trim();
  if (!INTEGER_MINOR_RE.test(trimmed)) {
    throw new Error('Invalid integer paise string.');
  }
  return BigInt(trimmed);
}

/** Serialize bigint paise safely as a decimal integer string. */
export function serializePaise(paise: bigint): string {
  return paise.toString(10);
}

/** Format bigint paise as Indian Rupees without converting large values to float. */
export function formatPaiseToInr(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  const rupeeText = new Intl.NumberFormat('en-IN').format(rupees);
  const formatted =
    rem === 0n ? `₹${rupeeText}` : `₹${rupeeText}.${rem.toString().padStart(2, '0')}`;
  return negative ? `-${formatted}` : formatted;
}

function assertUniqueMembers(ids: readonly string[]): void {
  if (ids.length === 0) throw new Error('Select at least one member.');
  if (new Set(ids).size !== ids.length)
    throw new Error('Duplicate member entries are not allowed.');
}

function assertPositiveTotal(total: bigint): void {
  if (total <= 0n) throw new Error('Total amount must be greater than zero.');
}

/** Distribute `total` proportionally by positive integer weights with deterministic remainders. */
function distributeByWeights(
  total: bigint,
  entries: readonly { member_id: string; weight: bigint }[],
): Allocation[] {
  assertPositiveTotal(total);
  assertUniqueMembers(entries.map((e) => e.member_id));

  let weightSum = 0n;
  for (const e of entries) {
    if (e.weight <= 0n) throw new Error('Weights must be positive integers.');
    weightSum += e.weight;
  }

  const parts = entries.map((e) => {
    const numerator = total * e.weight;
    return {
      member_id: e.member_id,
      quotient: numerator / weightSum,
      remainder: numerator % weightSum,
    };
  });

  let leftover = total - parts.reduce((acc, p) => acc + p.quotient, 0n);
  const order = [...parts].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder > a.remainder ? 1 : -1;
    return a.member_id.localeCompare(b.member_id);
  });

  for (const item of order) {
    if (leftover <= 0n) break;
    item.quotient += 1n;
    leftover -= 1n;
  }

  return [...parts]
    .sort((a, b) => a.member_id.localeCompare(b.member_id))
    .map((p) => ({ member_id: p.member_id, owed_minor: p.quotient }));
}

export function splitEqual(total: bigint, memberIds: readonly string[]): Allocation[] {
  return distributeByWeights(
    total,
    memberIds.map((member_id) => ({ member_id, weight: 1n })),
  );
}

export function splitExact(
  total: bigint,
  entries: readonly { member_id: string; owed_minor: bigint }[],
): Allocation[] {
  assertPositiveTotal(total);
  assertUniqueMembers(entries.map((e) => e.member_id));
  let sum = 0n;
  for (const e of entries) {
    if (e.owed_minor < 0n) throw new Error('Split amounts cannot be negative.');
    sum += e.owed_minor;
  }
  if (sum !== total) {
    throw new Error('Exact split amounts must add up to the total expense.');
  }
  return [...entries]
    .sort((a, b) => a.member_id.localeCompare(b.member_id))
    .map((e) => ({ member_id: e.member_id, owed_minor: e.owed_minor }));
}

/** Exact percentage split using basis points (10000 bps = 100.00%). */
export function splitPercentage(
  total: bigint,
  entries: readonly { member_id: string; bps: number }[],
): Allocation[] {
  let bpsSum = 0;
  for (const e of entries) {
    if (!Number.isInteger(e.bps) || e.bps <= 0) {
      throw new Error('Percentages must be positive values up to 2 decimals.');
    }
    bpsSum += e.bps;
  }
  if (bpsSum !== 10_000) {
    throw new Error('Percentages must total exactly 100%.');
  }
  return distributeByWeights(
    total,
    entries.map((e) => ({ member_id: e.member_id, weight: BigInt(e.bps) })),
  );
}

export function splitShares(
  total: bigint,
  entries: readonly { member_id: string; shares: number }[],
): Allocation[] {
  return distributeByWeights(
    total,
    entries.map((e) => {
      if (!Number.isInteger(e.shares) || e.shares <= 0) {
        throw new Error('Share weights must be positive integers.');
      }
      return { member_id: e.member_id, weight: BigInt(e.shares) };
    }),
  );
}

export function validatePayers(total: bigint, payers: readonly PayerEntry[]): void {
  assertPositiveTotal(total);
  assertUniqueMembers(payers.map((p) => p.member_id));
  let sum = 0n;
  for (const p of payers) {
    if (p.paid_minor < 0n) throw new Error('Paid amounts cannot be negative.');
    sum += p.paid_minor;
  }
  if (sum !== total) {
    throw new Error('Total paid by payers must equal the expense total.');
  }
}

/**
 * Derive net member balances strictly from effective revisions, CONFIRMED bilateral
 * settlements, and MANUALLY RECORDED guest settlements.
 * Pending/rejected/cancelled settlements are intentionally excluded.
 * Positive balance = member is owed money; negative = member owes money.
 */
export function computeBalances(params: {
  expenses: readonly {
    payers: readonly PayerEntry[];
    splits: readonly Allocation[];
  }[];
  settlements: readonly SettlementRecord[];
}): Map<string, bigint> {
  const balances = new Map<string, bigint>();
  const add = (id: string, delta: bigint) => balances.set(id, (balances.get(id) ?? 0n) + delta);

  for (const expense of params.expenses) {
    for (const payer of expense.payers) add(payer.member_id, payer.paid_minor);
    for (const split of expense.splits) add(split.member_id, -split.owed_minor);
  }
  for (const s of params.settlements) {
    if (s.status !== 'confirmed' && s.status !== 'recorded_manual') continue;
    add(s.from_member_id, s.amount_minor);
    add(s.to_member_id, -s.amount_minor);
  }
  return balances;
}

/** Deterministic greedy settlement suggestions matching debtors to creditors. */
export function suggestSettlements(balances: ReadonlyMap<string, bigint>): SuggestedTransfer[] {
  const debtors: { id: string; amount: bigint }[] = [];
  const creditors: { id: string; amount: bigint }[] = [];

  for (const [id, net] of balances.entries()) {
    if (net < 0n) debtors.push({ id, amount: -net });
    else if (net > 0n) creditors.push({ id, amount: net });
  }

  debtors.sort((a, b) =>
    b.amount !== a.amount ? (b.amount > a.amount ? 1 : -1) : a.id.localeCompare(b.id),
  );
  creditors.sort((a, b) =>
    b.amount !== a.amount ? (b.amount > a.amount ? 1 : -1) : a.id.localeCompare(b.id),
  );

  const suggestions: SuggestedTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]!;
    const creditor = creditors[j]!;
    const transfer = debtor.amount < creditor.amount ? debtor.amount : creditor.amount;
    if (transfer > 0n) {
      suggestions.push({
        from_member_id: debtor.id,
        to_member_id: creditor.id,
        amount_minor: transfer,
      });
    }
    debtor.amount -= transfer;
    creditor.amount -= transfer;
    if (debtor.amount === 0n) i += 1;
    if (creditor.amount === 0n) j += 1;
  }
  return suggestions;
}

const PERCENT_RE = /^\d{1,3}(?:\.\d{1,2})?$/;

/** Convert a percentage string (e.g. "33.33" or "50") into integer basis points without floats. */
export function parsePercentToBps(input: string): number {
  const cleaned = input.replace(/[%\s]/g, '').trim();
  if (!PERCENT_RE.test(cleaned)) {
    throw new Error('Enter a valid percentage with up to 2 decimals.');
  }
  const [whole = '0', frac = ''] = cleaned.split('.');
  const bps = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isInteger(bps) || bps <= 0 || bps > 10_000) {
    throw new Error('Percentages must be greater than 0% and at most 100%.');
  }
  return bps;
}

export type SplitMethodKind = 'equal' | 'exact' | 'percentage' | 'shares';

export type ComputedSplit = {
  member_id: string;
  owed_minor: bigint;
  weight_value: number | null;
};

/** Compute validated integer-paise splits for any supported split method. */
export function computeSplitsFromInputs(
  total: bigint,
  method: SplitMethodKind,
  inputs: readonly { member_id: string; value?: string | undefined }[],
): ComputedSplit[] {
  const weights = new Map<string, number>();
  let computed: Allocation[];

  if (method === 'equal') {
    computed = splitEqual(
      total,
      inputs.map((s) => s.member_id),
    );
  } else if (method === 'exact') {
    computed = splitExact(
      total,
      inputs.map((s) => ({
        member_id: s.member_id,
        owed_minor: parsePaiseString(s.value ?? ''),
      })),
    );
  } else if (method === 'percentage') {
    const entries = inputs.map((s) => {
      const bps = Number.parseInt(s.value ?? '', 10);
      weights.set(s.member_id, bps);
      return { member_id: s.member_id, bps };
    });
    computed = splitPercentage(total, entries);
  } else {
    const entries = inputs.map((s) => {
      const shares = Number.parseInt(s.value ?? '', 10);
      weights.set(s.member_id, shares);
      return { member_id: s.member_id, shares };
    });
    computed = splitShares(total, entries);
  }

  return computed.map((s) => ({
    member_id: s.member_id,
    owed_minor: s.owed_minor,
    weight_value: weights.get(s.member_id) ?? null,
  }));
}

export type BillPeriodSummary = {
  billing_period: string;
  expected_minor: bigint;
  paid_minor: bigint;
  outstanding_minor: bigint;
  overpaid_minor: bigint;
  payment_count: number;
  status: 'unpaid' | 'partial' | 'paid' | 'overpaid';
};

/** Compute exact integer-paise paid and outstanding totals for a single billing period. */
export function summarizeBillForPeriod(
  expectedMinor: bigint,
  payments: readonly { amount_minor: bigint; billing_period: string }[],
  billingPeriod: string,
): BillPeriodSummary {
  let paidMinor = 0n;
  let paymentCount = 0;
  for (const p of payments) {
    if (p.billing_period !== billingPeriod) continue;
    paidMinor += p.amount_minor;
    paymentCount += 1;
  }

  if (paidMinor === 0n) {
    return {
      billing_period: billingPeriod,
      expected_minor: expectedMinor,
      paid_minor: 0n,
      outstanding_minor: expectedMinor,
      overpaid_minor: 0n,
      payment_count: 0,
      status: 'unpaid',
    };
  }
  if (paidMinor < expectedMinor) {
    return {
      billing_period: billingPeriod,
      expected_minor: expectedMinor,
      paid_minor: paidMinor,
      outstanding_minor: expectedMinor - paidMinor,
      overpaid_minor: 0n,
      payment_count: paymentCount,
      status: 'partial',
    };
  }
  if (paidMinor === expectedMinor) {
    return {
      billing_period: billingPeriod,
      expected_minor: expectedMinor,
      paid_minor: paidMinor,
      outstanding_minor: 0n,
      overpaid_minor: 0n,
      payment_count: paymentCount,
      status: 'paid',
    };
  }
  return {
    billing_period: billingPeriod,
    expected_minor: expectedMinor,
    paid_minor: paidMinor,
    outstanding_minor: 0n,
    overpaid_minor: paidMinor - expectedMinor,
    payment_count: paymentCount,
    status: 'overpaid',
  };
}
