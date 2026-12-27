import { Hono } from 'hono';
import { z } from 'zod';
import {
  computeBalances,
  parsePaiseString,
  serializePaise,
  splitEqual,
  splitExact,
  splitPercentage,
  splitShares,
  suggestSettlements,
  validatePayers,
  type Allocation,
} from '../../shared/financial/money';
import {
  createExpenseSchema,
  expensePayloadSchema,
  openDisputeSchema,
  recordGuestSettlementSchema,
  recordSettlementSchema,
  resolveDisputeSchema,
  respondRevisionSchema,
  respondSettlementSchema,
} from '../../shared/schemas/money';
import { apiFail, requireGoogleUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const money = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return undefined;
  return req.json().catch(() => undefined);
}

function mapMoneyError(error: { code?: string; message?: string }): {
  status: 400 | 403 | 404 | 409 | 503;
  code: string;
  message: string;
} {
  switch (error.code) {
    case '42501':
      return { status: 403, code: 'FORBIDDEN', message: 'You are not allowed to do that.' };
    case 'P0002':
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found.' };
    case 'P0001':
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'This record can no longer be updated in its current state.',
      };
    case '22023':
      return { status: 400, code: 'INVALID_INPUT', message: 'Check the amounts and members.' };
    default:
      return {
        status: 503,
        code: 'MONEY_UNAVAILABLE',
        message: 'Financial service is temporarily unavailable.',
      };
  }
}

function computeValidatedSplits(input: z.infer<typeof expensePayloadSchema>): {
  total: bigint;
  payers: { member_id: string; paid_minor: string }[];
  splits: { member_id: string; owed_minor: string; weight_value: number | null }[];
} {
  const total = parsePaiseString(input.total_minor);
  const payers = input.payers.map((p) => ({
    member_id: p.member_id,
    paid_minor: parsePaiseString(p.paid_minor),
  }));
  validatePayers(total, payers);

  let computed: Allocation[];
  const weights = new Map<string, number>();

  if (input.split_method === 'equal') {
    computed = splitEqual(
      total,
      input.splits.map((s) => s.member_id),
    );
  } else if (input.split_method === 'exact') {
    computed = splitExact(
      total,
      input.splits.map((s) => ({
        member_id: s.member_id,
        owed_minor: parsePaiseString(s.value ?? ''),
      })),
    );
  } else if (input.split_method === 'percentage') {
    const entries = input.splits.map((s) => {
      const bps = Number.parseInt(s.value ?? '', 10);
      weights.set(s.member_id, bps);
      return { member_id: s.member_id, bps };
    });
    computed = splitPercentage(total, entries);
  } else {
    const entries = input.splits.map((s) => {
      const shares = Number.parseInt(s.value ?? '', 10);
      weights.set(s.member_id, shares);
      return { member_id: s.member_id, shares };
    });
    computed = splitShares(total, entries);
  }

  return {
    total,
    payers: payers.map((p) => ({
      member_id: p.member_id,
      paid_minor: serializePaise(p.paid_minor),
    })),
    splits: computed.map((s) => ({
      member_id: s.member_id,
      owed_minor: serializePaise(s.owed_minor),
      weight_value: weights.get(s.member_id) ?? null,
    })),
  };
}

// GET /api/workspaces/:id/expenses — full revision history & disputes
money.get('/:id/expenses', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const [expRes, revRes, payRes, splitRes, appRes, dispRes] = await Promise.all([
    auth.client
      .from('expenses')
      .select('id,workspace_id,current_revision_id,status,created_at')
      .eq('workspace_id', wsId.data)
      .order('created_at', { ascending: false }),
    auth.client
      .from('expense_revisions')
      .select(
        'id,expense_id,revision_number,total_minor,currency,title,category,occurred_on,due_on,note,split_method,status,created_by,created_at',
      )
      .eq('workspace_id', wsId.data)
      .order('revision_number', { ascending: false }),
    auth.client
      .from('expense_payers')
      .select('revision_id,member_id,paid_minor')
      .eq('workspace_id', wsId.data),
    auth.client
      .from('expense_splits')
      .select('revision_id,member_id,owed_minor,weight_value')
      .eq('workspace_id', wsId.data),
    auth.client
      .from('expense_revision_approvals')
      .select('revision_id,member_id,decision,decided_at')
      .eq('workspace_id', wsId.data),
    auth.client
      .from('disputes')
      .select('id,expense_id,opened_by,reason,status,resolution_note,resolved_at,created_at')
      .eq('workspace_id', wsId.data)
      .order('created_at', { ascending: false }),
  ]);

  if (
    expRes.error ||
    revRes.error ||
    payRes.error ||
    splitRes.error ||
    appRes.error ||
    dispRes.error
  ) {
    return apiFail(c, 503, 'MONEY_UNAVAILABLE', 'Could not load expenses.');
  }

  const groupBy = <T extends Record<string, unknown>>(rows: T[], key: string) => {
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const k = String(row[key]);
      const list = map.get(k) ?? [];
      list.push(row);
      map.set(k, list);
    }
    return map;
  };

  const payersByRev = groupBy(payRes.data ?? [], 'revision_id');
  const splitsByRev = groupBy(splitRes.data ?? [], 'revision_id');
  const approvalsByRev = groupBy(appRes.data ?? [], 'revision_id');
  const disputesByExp = groupBy(dispRes.data ?? [], 'expense_id');
  const revsByExp = groupBy(revRes.data ?? [], 'expense_id');

  const data = (expRes.data ?? []).map((exp) => ({
    ...exp,
    revisions: (revsByExp.get(String(exp.id)) ?? []).map((rev) => ({
      ...rev,
      total_minor: String(rev.total_minor),
      payers: (payersByRev.get(String(rev.id)) ?? []).map((p) => ({
        member_id: String(p.member_id),
        paid_minor: String(p.paid_minor),
      })),
      splits: (splitsByRev.get(String(rev.id)) ?? []).map((s) => ({
        member_id: String(s.member_id),
        owed_minor: String(s.owed_minor),
        weight_value: s.weight_value === null ? null : Number(s.weight_value),
      })),
      approvals: (approvalsByRev.get(String(rev.id)) ?? []).map((a) => ({
        member_id: String(a.member_id),
        decision: String(a.decision),
        decided_at: a.decided_at === null ? null : String(a.decided_at),
      })),
    })),
    disputes: disputesByExp.get(String(exp.id)) ?? [],
  }));

  return c.json({ data });
});

// POST /api/workspaces/:id/expenses — exact integer-paise calculation + idempotent DB RPC
money.post('/:id/expenses', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const input = createExpenseSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_EXPENSE', 'Check the expense fields and try again.');
  }

  let computed: ReturnType<typeof computeValidatedSplits>;
  try {
    computed = computeValidatedSplits(input.data);
  } catch (err) {
    return apiFail(
      c,
      400,
      'INVALID_SPLIT',
      err instanceof Error ? err.message : 'Invalid expense split.',
    );
  }

  const res = await auth.client.rpc('create_expense', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_category: input.data.category,
    p_total_minor: serializePaise(computed.total),
    p_occurred_on: input.data.occurred_on ?? null,
    p_note: input.data.note ?? null,
    p_split_method: input.data.split_method,
    p_payers: computed.payers,
    p_splits: computed.splits,
    p_idempotency_key: input.data.idempotency_key,
    p_due_on: input.data.due_on ?? null,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = Array.isArray(res.data) ? res.data[0] : res.data;
  return c.json({ data: row }, 201);
});

// POST /api/workspaces/:id/expenses/:expenseId/revisions — propose immutable correction
money.post('/:id/expenses/:expenseId/revisions', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const expId = uuidParam.safeParse(c.req.param('expenseId'));
  if (!wsId.success || !expId.success) return apiFail(c, 404, 'NOT_FOUND', 'Expense not found.');

  const input = expensePayloadSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_REVISION', 'Check the proposed revision details.');
  }

  let computed: ReturnType<typeof computeValidatedSplits>;
  try {
    computed = computeValidatedSplits(input.data);
  } catch (err) {
    return apiFail(c, 400, 'INVALID_SPLIT', err instanceof Error ? err.message : 'Invalid split.');
  }

  const res = await auth.client.rpc('propose_expense_revision', {
    p_workspace_id: wsId.data,
    p_expense_id: expId.data,
    p_title: input.data.title,
    p_category: input.data.category,
    p_total_minor: serializePaise(computed.total),
    p_occurred_on: input.data.occurred_on ?? null,
    p_note: input.data.note ?? null,
    p_split_method: input.data.split_method,
    p_payers: computed.payers,
    p_splits: computed.splits,
    p_due_on: input.data.due_on ?? null,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = Array.isArray(res.data) ? res.data[0] : res.data;
  return c.json({ data: row }, 201);
});

// POST /api/workspaces/:id/revisions/:revisionId/respond — affected member approve/reject
money.post('/:id/revisions/:revisionId/respond', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const revId = uuidParam.safeParse(c.req.param('revisionId'));
  if (!wsId.success || !revId.success) return apiFail(c, 404, 'NOT_FOUND', 'Revision not found.');

  const input = respondRevisionSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_DECISION', 'Choose approved or rejected.');

  const res = await auth.client.rpc('respond_expense_revision', {
    p_workspace_id: wsId.data,
    p_revision_id: revId.data,
    p_decision: input.data.decision,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: { status: res.data } });
});

// GET /api/workspaces/:id/balances — strictly derived from effective revisions + CONFIRMED settlements
money.get('/:id/balances', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const [expRes, payRes, splitRes, setRes] = await Promise.all([
    auth.client
      .from('expenses')
      .select('current_revision_id,status')
      .eq('workspace_id', wsId.data)
      .eq('status', 'active'),
    auth.client
      .from('expense_payers')
      .select('revision_id,member_id,paid_minor')
      .eq('workspace_id', wsId.data),
    auth.client
      .from('expense_splits')
      .select('revision_id,member_id,owed_minor')
      .eq('workspace_id', wsId.data),
    auth.client
      .from('settlements')
      .select('from_member_id,to_member_id,amount_minor,status')
      .eq('workspace_id', wsId.data),
  ]);
  if (expRes.error || payRes.error || splitRes.error || setRes.error) {
    return apiFail(c, 503, 'MONEY_UNAVAILABLE', 'Could not derive balances.');
  }

  const effectiveIds = new Set(
    (expRes.data ?? [])
      .map((e) => (e.current_revision_id ? String(e.current_revision_id) : ''))
      .filter(Boolean),
  );

  const balanceMap = computeBalances({
    expenses: [...effectiveIds].map((revId) => ({
      payers: (payRes.data ?? [])
        .filter((p) => String(p.revision_id) === revId)
        .map((p) => ({
          member_id: String(p.member_id),
          paid_minor: parsePaiseString(String(p.paid_minor)),
        })),
      splits: (splitRes.data ?? [])
        .filter((s) => String(s.revision_id) === revId)
        .map((s) => ({
          member_id: String(s.member_id),
          owed_minor: parsePaiseString(String(s.owed_minor)),
        })),
    })),
    settlements: (setRes.data ?? []).map((s) => ({
      from_member_id: String(s.from_member_id),
      to_member_id: String(s.to_member_id),
      amount_minor: parsePaiseString(String(s.amount_minor)),
      status: s.status as 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'recorded_manual',
    })),
  });

  return c.json({
    data: {
      currency: 'INR',
      members: [...balanceMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([member_id, net]) => ({ member_id, net_minor: serializePaise(net) })),
      suggestions: suggestSettlements(balanceMap).map((t) => ({
        from_member_id: t.from_member_id,
        to_member_id: t.to_member_id,
        amount_minor: serializePaise(t.amount_minor),
      })),
    },
  });
});

// GET/POST /api/workspaces/:id/settlements
money.get('/:id/settlements', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const res = await auth.client
    .from('settlements')
    .select(
      'id,workspace_id,from_member_id,to_member_id,amount_minor,currency,method,settled_on,note,status,entry_mode,created_by,created_at',
    )
    .eq('workspace_id', wsId.data)
    .order('created_at', { ascending: false });
  if (res.error) return apiFail(c, 503, 'MONEY_UNAVAILABLE', 'Could not load settlements.');
  return c.json({
    data: (res.data ?? []).map((s) => ({ ...s, amount_minor: String(s.amount_minor) })),
  });
});

money.post('/:id/settlements', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const input = recordSettlementSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_SETTLEMENT', 'Enter a valid recipient and amount.');
  }

  const res = await auth.client.rpc('record_settlement', {
    p_workspace_id: wsId.data,
    p_to_member_id: input.data.to_member_id,
    p_amount_minor: input.data.amount_minor,
    p_method: input.data.method,
    p_settled_on: input.data.settled_on ?? null,
    p_note: input.data.note ?? null,
    p_idempotency_key: input.data.idempotency_key,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const data = res.data as Record<string, unknown>;
  return c.json({ data: { ...data, amount_minor: String(data.amount_minor) } }, 201);
});

// POST /api/workspaces/:id/settlements/guest — manually recorded guest repayment (never weakens bilateral)
money.post('/:id/settlements/guest', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const input = recordGuestSettlementSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_SETTLEMENT', 'Enter valid participants and amount.');
  }

  const res = await auth.client.rpc('record_guest_settlement', {
    p_workspace_id: wsId.data,
    p_from_member_id: input.data.from_member_id,
    p_to_member_id: input.data.to_member_id,
    p_amount_minor: input.data.amount_minor,
    p_method: input.data.method,
    p_settled_on: input.data.settled_on ?? null,
    p_note: input.data.note ?? null,
    p_idempotency_key: input.data.idempotency_key,
  });
  if (res.error) {
    if (res.error.code === '42501' && res.error.message?.includes('USE_BILATERAL_SETTLEMENT')) {
      return apiFail(
        c,
        403,
        'USE_BILATERAL_SETTLEMENT',
        'Payments between registered members must use bilateral confirmation.',
      );
    }
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const data = res.data as Record<string, unknown>;
  return c.json({ data: { ...data, amount_minor: String(data.amount_minor) } }, 201);
});

money.post('/:id/settlements/:settlementId/respond', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const sId = uuidParam.safeParse(c.req.param('settlementId'));
  if (!wsId.success || !sId.success) return apiFail(c, 404, 'NOT_FOUND', 'Settlement not found.');

  const input = respondSettlementSchema.safeParse(await readJson(c.req.raw));
  if (!input.success)
    return apiFail(c, 400, 'INVALID_ACTION', 'Choose confirm, reject, or cancel.');

  const res = await auth.client.rpc('respond_settlement', {
    p_workspace_id: wsId.data,
    p_settlement_id: sId.data,
    p_action: input.data.action,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const data = res.data as Record<string, unknown>;
  return c.json({ data: { ...data, amount_minor: String(data.amount_minor) } });
});

// Disputes
money.post('/:id/expenses/:expenseId/disputes', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const expId = uuidParam.safeParse(c.req.param('expenseId'));
  if (!wsId.success || !expId.success) return apiFail(c, 404, 'NOT_FOUND', 'Expense not found.');

  const input = openDisputeSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_DISPUTE', 'Describe the issue briefly.');

  const res = await auth.client.rpc('open_expense_dispute', {
    p_workspace_id: wsId.data,
    p_expense_id: expId.data,
    p_reason: input.data.reason,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: res.data }, 201);
});

money.post('/:id/disputes/:disputeId/resolve', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const dId = uuidParam.safeParse(c.req.param('disputeId'));
  if (!wsId.success || !dId.success) return apiFail(c, 404, 'NOT_FOUND', 'Dispute not found.');

  const input = resolveDisputeSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_NOTE', 'Add a resolution note.');

  const res = await auth.client.rpc('resolve_expense_dispute', {
    p_workspace_id: wsId.data,
    p_dispute_id: dId.data,
    p_resolution_note: input.data.resolution_note,
  });
  if (res.error) {
    const mapped = mapMoneyError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: res.data });
});
