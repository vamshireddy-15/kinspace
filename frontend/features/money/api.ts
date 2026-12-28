import { z } from 'zod';
import { iouViewSchema, type IouView } from '../../../others/shared/schemas/ious';
import {
  balancesViewSchema,
  expenseViewSchema,
  settlementViewSchema,
  type BalancesView,
  type ExpenseView,
  type SettlementMethod,
  type SettlementView,
  type SplitMethod,
} from '../../../others/shared/schemas/money';
import { WorkspaceApiError } from '../workspaces/api';

const errSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

async function req<T>(
  token: string,
  path: string,
  init?: RequestInit,
  schema?: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: 'no-store',
    signal: init?.signal ?? AbortSignal.timeout(12000),
    headers: {
      Authorization: 'Bearer ' + token,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errSchema.safeParse(payload);
    throw new WorkspaceApiError(
      response.status,
      parsed.success ? parsed.data.error.code : 'REQUEST_FAILED',
      parsed.success ? parsed.data.error.message : 'Something went wrong. Please try again.',
    );
  }
  return schema ? schema.parse(payload) : (payload as T);
}

const expensesEnv = z.object({ data: z.array(expenseViewSchema) });
const balancesEnv = z.object({ data: balancesViewSchema });
const settlementsEnv = z.object({ data: z.array(settlementViewSchema) });
const iousEnv = z.object({ data: z.array(iouViewSchema) });

export async function listExpenses(token: string, wsId: string): Promise<ExpenseView[]> {
  return (await req(token, `/api/workspaces/${wsId}/expenses`, undefined, expensesEnv)).data;
}

export async function createExpense(
  token: string,
  wsId: string,
  input: {
    title: string;
    category: string;
    total_minor: string;
    occurred_on?: string;
    due_on?: string | null;
    note?: string | null;
    split_method: SplitMethod;
    payers: { member_id: string; paid_minor: string }[];
    splits: { member_id: string; value?: string }[];
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/expenses`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function proposeRevision(
  token: string,
  wsId: string,
  expenseId: string,
  input: {
    title: string;
    category: string;
    total_minor: string;
    occurred_on?: string;
    due_on?: string | null;
    note?: string | null;
    split_method: SplitMethod;
    payers: { member_id: string; paid_minor: string }[];
    splits: { member_id: string; value?: string }[];
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/expenses/${expenseId}/revisions`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function respondRevision(
  token: string,
  wsId: string,
  revisionId: string,
  decision: 'approved' | 'rejected',
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/revisions/${revisionId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export async function getBalances(token: string, wsId: string): Promise<BalancesView> {
  return (await req(token, `/api/workspaces/${wsId}/balances`, undefined, balancesEnv)).data;
}

export async function listSettlements(token: string, wsId: string): Promise<SettlementView[]> {
  return (await req(token, `/api/workspaces/${wsId}/settlements`, undefined, settlementsEnv)).data;
}

export async function recordSettlement(
  token: string,
  wsId: string,
  input: {
    to_member_id: string;
    amount_minor: string;
    method: SettlementMethod;
    settled_on?: string;
    note?: string | null;
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/settlements`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function recordGuestSettlement(
  token: string,
  wsId: string,
  input: {
    from_member_id: string;
    to_member_id: string;
    amount_minor: string;
    method: SettlementMethod;
    settled_on?: string;
    note?: string | null;
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/settlements/guest`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function respondSettlement(
  token: string,
  wsId: string,
  settlementId: string,
  action: 'confirm' | 'reject' | 'cancel',
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/settlements/${settlementId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export async function openDispute(
  token: string,
  wsId: string,
  expenseId: string,
  reason: string,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/expenses/${expenseId}/disputes`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function resolveDispute(
  token: string,
  wsId: string,
  disputeId: string,
  resolution_note: string,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/disputes/${disputeId}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ resolution_note }),
  });
}

export async function listIous(token: string): Promise<IouView[]> {
  return (await req(token, '/api/ious', undefined, iousEnv)).data;
}

export async function createIou(
  token: string,
  input: {
    direction: 'lent' | 'borrowed';
    principal_minor: string;
    title: string;
    note?: string | null;
    due_on?: string | null;
    idempotency_key: string;
  },
): Promise<{ id: string; invite_path: string }> {
  const res = await req<{ data: { id: string; invite_path: string } }>(token, '/api/ious', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function claimIou(
  token: string,
  inviteToken: string,
): Promise<{ id: string; title: string; status: string }> {
  const res = await req<{ data: { id: string; title: string; status: string } }>(
    token,
    '/api/ious/claim',
    { method: 'POST', body: JSON.stringify({ token: inviteToken }) },
  );
  return res.data;
}

export async function respondIou(
  token: string,
  iouId: string,
  action: 'cancel' | 'reject',
): Promise<void> {
  await req(token, `/api/ious/${iouId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export async function recordIouRepayment(
  token: string,
  iouId: string,
  input: {
    amount_minor: string;
    method: SettlementMethod;
    paid_on?: string;
    note?: string | null;
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/ious/${iouId}/repayments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function respondIouRepayment(
  token: string,
  repaymentId: string,
  action: 'confirm' | 'reject' | 'cancel',
): Promise<void> {
  await req(token, `/api/ious/repayments/${repaymentId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}
