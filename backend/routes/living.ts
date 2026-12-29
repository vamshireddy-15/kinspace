import { Hono } from 'hono';
import { z } from 'zod';
import {
  computeSplitsFromInputs,
  parsePaiseString,
  serializePaise,
  type SplitMethodKind,
} from '../../others/shared/financial/money';
import {
  addGrocerySchema,
  completeChoreSchema,
  convertGroceriesSchema,
  convertMaintenanceSchema,
  createBillTemplateSchema,
  createChoreSchema,
  createMaintenanceSchema,
  recordBillPaymentSchema,
  toggleGrocerySchema,
  updateMaintenanceStatusSchema,
} from '../../others/shared/schemas/living';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const living = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return undefined;
  return req.json().catch(() => undefined);
}

function mapLivingError(error: { code?: string; message?: string }): {
  status: 400 | 403 | 404 | 409 | 503;
  code: string;
  message: string;
} {
  switch (error.code) {
    case '42501':
      return error.message?.includes('HOUSEHOLD_ONLY')
        ? {
            status: 403,
            code: 'HOUSEHOLD_ONLY',
            message: 'Shared Living tools are only available in Household workspaces.',
          }
        : { status: 403, code: 'FORBIDDEN', message: 'You do not have access to this household.' };
    case '23505':
      return {
        status: 409,
        code: 'ALREADY_CONVERTED',
        message: 'This item has already been converted to an expense.',
      };
    case 'P0002':
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found.' };
    case 'P0001':
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'This item cannot be updated in its current state.',
      };
    case '22023':
      return { status: 400, code: 'INVALID_INPUT', message: 'Check the details and try again.' };
    default:
      return {
        status: 503,
        code: 'LIVING_UNAVAILABLE',
        message: 'Shared Living service is temporarily unavailable.',
      };
  }
}

function buildValidatedSplits(
  totalMinor: string,
  method: SplitMethodKind,
  inputs: readonly { member_id: string; value?: string | undefined }[],
) {
  const total = parsePaiseString(totalMinor);
  return computeSplitsFromInputs(total, method, inputs).map((s) => ({
    member_id: s.member_id,
    owed_minor: serializePaise(s.owed_minor),
    weight_value: s.weight_value,
  }));
}

// GET /api/workspaces/:id/living — single parallel read for household dashboard
living.get('/:id/living', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const [bills, payments, chores, occs, groceries, maint] = await Promise.all([
    auth.client
      .from('bill_templates')
      .select('id,title,category,expected_minor,due_day,cadence,active')
      .eq('workspace_id', wsId.data)
      .order('due_day', { ascending: true }),
    auth.client
      .from('bill_payments')
      .select(
        'id,bill_template_id,payer_member_id,amount_minor,paid_on,billing_period,linked_expense_id',
      )
      .eq('workspace_id', wsId.data)
      .order('paid_on', { ascending: false }),
    auth.client
      .from('chore_templates')
      .select('id,title,cadence,rotation_member_ids,active')
      .eq('workspace_id', wsId.data)
      .order('created_at', { ascending: false }),
    auth.client
      .from('chore_occurrences')
      .select('id,chore_template_id,assigned_member_id,due_on,status')
      .eq('workspace_id', wsId.data)
      .order('due_on', { ascending: true }),
    auth.client
      .from('grocery_items')
      .select('id,name,quantity,status,converted_expense_id')
      .eq('workspace_id', wsId.data)
      .order('created_at', { ascending: false }),
    auth.client
      .from('maintenance_requests')
      .select('id,title,description,priority,status,converted_expense_id,created_at')
      .eq('workspace_id', wsId.data)
      .order('created_at', { ascending: false }),
  ]);

  if (
    bills.error ||
    payments.error ||
    chores.error ||
    occs.error ||
    groceries.error ||
    maint.error
  ) {
    return apiFail(c, 503, 'LIVING_UNAVAILABLE', 'Could not load household tools.');
  }

  return c.json({
    data: {
      bills: (bills.data ?? []).map((b) => ({ ...b, expected_minor: String(b.expected_minor) })),
      bill_payments: (payments.data ?? []).map((p) => ({
        ...p,
        amount_minor: String(p.amount_minor),
      })),
      chores: chores.data ?? [],
      chore_occurrences: occs.data ?? [],
      groceries: groceries.data ?? [],
      maintenance: maint.data ?? [],
    },
  });
});

living.post('/:id/bills', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = createBillTemplateSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_BILL', 'Check bill details.');

  const res = await auth.client.rpc('create_bill_template', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_category: input.data.category,
    p_expected_minor: input.data.expected_minor,
    p_due_day: input.data.due_day,
    p_cadence: input.data.cadence,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json({ data: { ...row, expected_minor: String(row.expected_minor) } }, 201);
});

living.post('/:id/bills/payments', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = recordBillPaymentSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_PAYMENT', 'Check payment details.');

  let splits;
  try {
    splits = buildValidatedSplits(
      input.data.amount_minor,
      input.data.split_method,
      input.data.splits,
    );
  } catch (err) {
    return apiFail(c, 400, 'INVALID_SPLIT', err instanceof Error ? err.message : 'Invalid split.');
  }

  const res = await auth.client.rpc('record_bill_payment', {
    p_workspace_id: wsId.data,
    p_bill_template_id: input.data.bill_template_id,
    p_payer_member_id: input.data.payer_member_id,
    p_amount_minor: input.data.amount_minor,
    p_billing_period: input.data.billing_period,
    p_paid_on: input.data.paid_on ?? null,
    p_note: input.data.note ?? null,
    p_splits: splits,
    p_idempotency_key: input.data.idempotency_key,
    p_split_method: input.data.split_method,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json({ data: { ...row, amount_minor: String(row.amount_minor) } }, 201);
});

living.post('/:id/chores', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = createChoreSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_CHORE', 'Check chore details.');

  const res = await auth.client.rpc('create_chore_template', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_cadence: input.data.cadence,
    p_rotation_member_ids: input.data.rotation_member_ids,
    p_first_due_on: input.data.first_due_on ?? null,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

living.post('/:id/chores/occurrences/:occId/complete', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const occId = uuidParam.safeParse(c.req.param('occId'));
  if (!wsId.success || !occId.success) return apiFail(c, 404, 'NOT_FOUND', 'Chore not found.');
  const input = completeChoreSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_STATUS', 'Choose done or skipped.');

  const res = await auth.client.rpc('complete_chore_occurrence', {
    p_workspace_id: wsId.data,
    p_occurrence_id: occId.data,
    p_status: input.data.status,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

living.post('/:id/groceries', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = addGrocerySchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_ITEM', 'Enter an item name.');

  const res = await auth.client.rpc('add_grocery_item', {
    p_workspace_id: wsId.data,
    p_name: input.data.name,
    p_quantity: input.data.quantity ?? null,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

living.patch('/:id/groceries/:itemId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const itemId = uuidParam.safeParse(c.req.param('itemId'));
  if (!wsId.success || !itemId.success) return apiFail(c, 404, 'NOT_FOUND', 'Item not found.');
  const input = toggleGrocerySchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_ITEM', 'Invalid toggle.');

  const res = await auth.client.rpc('toggle_grocery_item', {
    p_workspace_id: wsId.data,
    p_item_id: itemId.data,
    p_bought: input.data.bought,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

living.post('/:id/groceries/convert', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = convertGroceriesSchema.safeParse(await readJson(c.req.raw));
  if (!input.success)
    return apiFail(c, 400, 'INVALID_CONVERSION', 'Check selected items and total.');

  let splits;
  try {
    splits = buildValidatedSplits(
      input.data.total_minor,
      input.data.split_method,
      input.data.splits,
    );
  } catch (err) {
    return apiFail(c, 400, 'INVALID_SPLIT', err instanceof Error ? err.message : 'Invalid split.');
  }

  const res = await auth.client.rpc('convert_groceries_to_expense', {
    p_workspace_id: wsId.data,
    p_item_ids: input.data.item_ids,
    p_payer_member_id: input.data.payer_member_id,
    p_total_minor: input.data.total_minor,
    p_splits: splits,
    p_idempotency_key: input.data.idempotency_key,
    p_split_method: input.data.split_method,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { expense_id: res.data } }, 201);
});

living.post('/:id/maintenance', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = createMaintenanceSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_REQUEST', 'Check maintenance details.');

  const res = await auth.client.rpc('create_maintenance_request', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_description: input.data.description ?? null,
    p_priority: input.data.priority,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

living.patch('/:id/maintenance/:reqId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const reqId = uuidParam.safeParse(c.req.param('reqId'));
  if (!wsId.success || !reqId.success) return apiFail(c, 404, 'NOT_FOUND', 'Request not found.');
  const input = updateMaintenanceStatusSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_STATUS', 'Choose a valid status.');

  const res = await auth.client.rpc('update_maintenance_status', {
    p_workspace_id: wsId.data,
    p_request_id: reqId.data,
    p_status: input.data.status,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

living.post('/:id/maintenance/:reqId/convert', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const reqId = uuidParam.safeParse(c.req.param('reqId'));
  if (!wsId.success || !reqId.success) return apiFail(c, 404, 'NOT_FOUND', 'Request not found.');
  const input = convertMaintenanceSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_CONVERSION', 'Check repair cost details.');

  let splits;
  try {
    splits = buildValidatedSplits(
      input.data.total_minor,
      input.data.split_method,
      input.data.splits,
    );
  } catch (err) {
    return apiFail(c, 400, 'INVALID_SPLIT', err instanceof Error ? err.message : 'Invalid split.');
  }

  const res = await auth.client.rpc('convert_maintenance_to_expense', {
    p_workspace_id: wsId.data,
    p_request_id: reqId.data,
    p_payer_member_id: input.data.payer_member_id,
    p_total_minor: input.data.total_minor,
    p_splits: splits,
    p_idempotency_key: input.data.idempotency_key,
    p_split_method: input.data.split_method,
  });
  if (res.error) {
    const m = mapLivingError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { expense_id: res.data } }, 201);
});
