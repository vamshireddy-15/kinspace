import { z } from 'zod';
import { livingSnapshotSchema, type LivingSnapshot } from '../../../others/shared/schemas/living';
import type { SplitMethod } from '../../../others/shared/schemas/money';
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

const snapshotEnv = z.object({ data: livingSnapshotSchema });

export async function getLivingSnapshot(token: string, wsId: string): Promise<LivingSnapshot> {
  return (await req(token, `/api/workspaces/${wsId}/living`, undefined, snapshotEnv)).data;
}

export async function createBillTemplate(
  token: string,
  wsId: string,
  input: {
    title: string;
    category: string;
    expected_minor: string;
    due_day: number;
    cadence: 'monthly' | 'quarterly' | 'once';
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/bills`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function recordBillPayment(
  token: string,
  wsId: string,
  input: {
    bill_template_id: string;
    payer_member_id: string;
    amount_minor: string;
    billing_period: string;
    note?: string | null;
    split_method: SplitMethod;
    splits: { member_id: string; value?: string }[];
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/bills/payments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createChore(
  token: string,
  wsId: string,
  input: {
    title: string;
    cadence: 'daily' | 'weekly' | 'monthly';
    rotation_member_ids: string[];
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/chores`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function completeChore(
  token: string,
  wsId: string,
  occId: string,
  status: 'done' | 'skipped' = 'done',
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/chores/occurrences/${occId}/complete`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export async function addGroceryItem(
  token: string,
  wsId: string,
  input: { name: string; quantity?: string | null },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/groceries`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function toggleGroceryItem(
  token: string,
  wsId: string,
  itemId: string,
  bought: boolean,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/groceries/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify({ bought }),
  });
}

export async function convertGroceries(
  token: string,
  wsId: string,
  input: {
    item_ids: string[];
    payer_member_id: string;
    total_minor: string;
    split_method: SplitMethod;
    splits: { member_id: string; value?: string }[];
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/groceries/convert`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createMaintenanceRequest(
  token: string,
  wsId: string,
  input: { title: string; description?: string | null; priority: 'low' | 'normal' | 'high' },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/maintenance`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateMaintenanceStatus(
  token: string,
  wsId: string,
  reqId: string,
  status: 'open' | 'in_progress' | 'resolved',
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/maintenance/${reqId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function convertMaintenance(
  token: string,
  wsId: string,
  reqId: string,
  input: {
    payer_member_id: string;
    total_minor: string;
    split_method: SplitMethod;
    splits: { member_id: string; value?: string }[];
    idempotency_key: string;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/maintenance/${reqId}/convert`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
