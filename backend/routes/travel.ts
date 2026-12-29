import { Hono } from 'hono';
import { z } from 'zod';
import { parsePaiseString, serializePaise } from '../../others/shared/financial/money';
import {
  addChecklistItemSchema,
  addItineraryDaySchema,
  addItineraryItemSchema,
  addPersonalExpenseSchema,
  addTripPlaceSchema,
  reorderItineraryItemSchema,
  setPlaceStatusSchema,
  toggleChecklistItemSchema,
  updateItineraryItemSchema,
  upsertTripDetailsSchema,
} from '../../others/shared/schemas/travel';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const travel = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return undefined;
  return req.json().catch(() => undefined);
}

function mapTravelError(error: { code?: string; message?: string }): {
  status: 400 | 403 | 404 | 409 | 503;
  code: string;
  message: string;
} {
  switch (error.code) {
    case '42501':
      return error.message?.includes('TRIP_ONLY')
        ? {
            status: 403,
            code: 'TRIP_ONLY',
            message: 'Group Travel tools are only available in Trip workspaces.',
          }
        : { status: 403, code: 'FORBIDDEN', message: 'You are not allowed to do that.' };
    case '23505':
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'A record with that day number already exists.',
      };
    case 'P0002':
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found.' };
    case 'P0001':
      return {
        status: 409,
        code: 'WORKSPACE_ARCHIVED',
        message: 'This trip workspace is archived and read-only.',
      };
    case '22023':
      return { status: 400, code: 'INVALID_INPUT', message: 'Check the details and try again.' };
    default:
      return {
        status: 503,
        code: 'TRAVEL_UNAVAILABLE',
        message: 'Group Travel service is temporarily unavailable.',
      };
  }
}

function normalizeCategoryBudgets(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && /^\d{1,16}$/.test(v)) out[k] = v;
    else if (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0) out[k] = String(v);
  }
  return out;
}

// GET /api/workspaces/:id/travel — single parallel snapshot with derived budget vs actual
// Never mixes personal_trip_expenses into shared_actual_minor or balances.
travel.get('/:id/travel', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const [detailsRes, placesRes, votesRes, daysRes, itemsRes, checksRes, personalRes, expRes] =
    await Promise.all([
      auth.client
        .from('trip_details')
        .select('origin,destinations,start_date,end_date,lifecycle,budget_minor,category_budgets')
        .eq('workspace_id', wsId.data)
        .maybeSingle(),
      auth.client
        .from('trip_places')
        .select('id,title,city,category,link_url,note,estimated_minor,status,created_by')
        .eq('workspace_id', wsId.data)
        .order('created_at', { ascending: false }),
      auth.client.from('trip_place_votes').select('place_id,user_id').eq('workspace_id', wsId.data),
      auth.client
        .from('trip_itinerary_days')
        .select('id,day_number,day_date,city,title')
        .eq('workspace_id', wsId.data)
        .order('day_number', { ascending: true }),
      auth.client
        .from('trip_itinerary_items')
        .select('id,day_id,place_id,title,start_time,end_time,note,link_url,position,status')
        .eq('workspace_id', wsId.data)
        .order('position', { ascending: true }),
      auth.client
        .from('trip_checklist_items')
        .select('id,title,scope,owner_user_id,assigned_member_id,category,done')
        .eq('workspace_id', wsId.data)
        .order('created_at', { ascending: true }),
      auth.client
        .from('personal_trip_expenses')
        .select('id,title,category,amount_minor,spent_on,note')
        .eq('workspace_id', wsId.data)
        .order('spent_on', { ascending: false }),
      // Effective shared expenses ONLY (settlements excluded to prevent double-counting!)
      auth.client
        .from('expense_revisions')
        .select('total_minor,category,status')
        .eq('workspace_id', wsId.data)
        .eq('status', 'effective'),
    ]);

  if (
    detailsRes.error ||
    placesRes.error ||
    votesRes.error ||
    daysRes.error ||
    itemsRes.error ||
    checksRes.error ||
    personalRes.error ||
    expRes.error
  ) {
    return apiFail(c, 503, 'TRAVEL_UNAVAILABLE', 'Could not load trip planner.');
  }

  const voteCounts = new Map<string, number>();
  const callerVotes = new Set<string>();
  for (const v of votesRes.data ?? []) {
    const pid = String(v.place_id);
    voteCounts.set(pid, (voteCounts.get(pid) ?? 0) + 1);
    if (v.user_id === auth.user.id) callerVotes.add(pid);
  }

  let sharedActual = 0n;
  const sharedByCategory = new Map<string, bigint>();
  for (const row of expRes.data ?? []) {
    const amt = parsePaiseString(String(row.total_minor));
    sharedActual += amt;
    const cat = String(row.category || 'Misc');
    sharedByCategory.set(cat, (sharedByCategory.get(cat) ?? 0n) + amt);
  }

  let personalTotal = 0n;
  const personalList = (personalRes.data ?? []).map((p) => {
    const amt = parsePaiseString(String(p.amount_minor));
    personalTotal += amt;
    return {
      id: p.id,
      title: p.title,
      category: p.category,
      amount_minor: serializePaise(amt),
      spent_on: p.spent_on,
      note: p.note,
    };
  });

  let plannedPlaces = 0n;
  const placesList = (placesRes.data ?? []).map((pl) => {
    const est = pl.estimated_minor !== null ? parsePaiseString(String(pl.estimated_minor)) : null;
    if (pl.status === 'selected' && est !== null) plannedPlaces += est;
    return {
      id: pl.id,
      title: pl.title,
      city: pl.city,
      category: pl.category,
      link_url: pl.link_url,
      note: pl.note,
      estimated_minor: est !== null ? serializePaise(est) : null,
      status: pl.status,
      created_by: pl.created_by,
      vote_count: voteCounts.get(String(pl.id)) ?? 0,
      caller_voted: callerVotes.has(String(pl.id)),
    };
  });

  const budgetMinor = detailsRes.data ? parsePaiseString(String(detailsRes.data.budget_minor)) : 0n;

  const sharedByCategoryObj: Record<string, string> = {};
  for (const [k, v] of sharedByCategory.entries()) sharedByCategoryObj[k] = serializePaise(v);

  return c.json({
    data: {
      details: detailsRes.data
        ? {
            origin: detailsRes.data.origin,
            destinations: detailsRes.data.destinations ?? [],
            start_date: detailsRes.data.start_date,
            end_date: detailsRes.data.end_date,
            lifecycle: detailsRes.data.lifecycle,
            budget_minor: serializePaise(budgetMinor),
            category_budgets: normalizeCategoryBudgets(detailsRes.data.category_budgets),
          }
        : null,
      places: placesList,
      days: daysRes.data ?? [],
      items: (itemsRes.data ?? []).map((it) => ({
        ...it,
        start_time: it.start_time ? String(it.start_time).slice(0, 5) : null,
        end_time: it.end_time ? String(it.end_time).slice(0, 5) : null,
      })),
      checklists: checksRes.data ?? [],
      personal_expenses: personalList,
      summary: {
        shared_actual_minor: serializePaise(sharedActual),
        shared_by_category: sharedByCategoryObj,
        personal_total_minor: serializePaise(personalTotal),
        budget_minor: serializePaise(budgetMinor),
        planned_places_minor: serializePaise(plannedPlaces),
      },
    },
  });
});

travel.put('/:id/travel/details', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = upsertTripDetailsSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_DETAILS', 'Check trip dates and budget.');

  const res = await auth.client.rpc('upsert_trip_details', {
    p_workspace_id: wsId.data,
    p_origin: input.data.origin ?? null,
    p_destinations: input.data.destinations,
    p_start_date: input.data.start_date ?? null,
    p_end_date: input.data.end_date ?? null,
    p_lifecycle: input.data.lifecycle,
    p_budget_minor: input.data.budget_minor,
    p_category_budgets: input.data.category_budgets,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json({ data: { ...row, budget_minor: String(row.budget_minor) } });
});

travel.post('/:id/travel/places', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = addTripPlaceSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_PLACE', 'Check place details and URL.');

  const res = await auth.client.rpc('add_trip_place', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_city: input.data.city ?? null,
    p_category: input.data.category,
    p_link_url: input.data.link_url ?? null,
    p_note: input.data.note ?? null,
    p_estimated_minor: input.data.estimated_minor ?? null,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json(
    {
      data: {
        ...row,
        estimated_minor: row.estimated_minor !== null ? String(row.estimated_minor) : null,
      },
    },
    201,
  );
});

travel.post('/:id/travel/places/:placeId/vote', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const placeId = uuidParam.safeParse(c.req.param('placeId'));
  if (!wsId.success || !placeId.success) return apiFail(c, 404, 'NOT_FOUND', 'Place not found.');

  const res = await auth.client.rpc('toggle_trip_place_vote', {
    p_workspace_id: wsId.data,
    p_place_id: placeId.data,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { voted: Boolean(res.data) } });
});

travel.patch('/:id/travel/places/:placeId/status', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const placeId = uuidParam.safeParse(c.req.param('placeId'));
  if (!wsId.success || !placeId.success) return apiFail(c, 404, 'NOT_FOUND', 'Place not found.');
  const input = setPlaceStatusSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_STATUS', 'Choose a valid place status.');

  const res = await auth.client.rpc('set_trip_place_status', {
    p_workspace_id: wsId.data,
    p_place_id: placeId.data,
    p_status: input.data.status,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

travel.post('/:id/travel/itinerary/days', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = addItineraryDaySchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_DAY', 'Check day number and title.');

  const res = await auth.client.rpc('add_trip_itinerary_day', {
    p_workspace_id: wsId.data,
    p_day_number: input.data.day_number,
    p_day_date: input.data.day_date ?? null,
    p_city: input.data.city ?? null,
    p_title: input.data.title,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

travel.post('/:id/travel/itinerary/items', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = addItineraryItemSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_ITEM', 'Check activity details.');

  const res = await auth.client.rpc('add_trip_itinerary_item', {
    p_workspace_id: wsId.data,
    p_day_id: input.data.day_id,
    p_place_id: input.data.place_id ?? null,
    p_title: input.data.title,
    p_start_time: input.data.start_time ?? null,
    p_end_time: input.data.end_time ?? null,
    p_note: input.data.note ?? null,
    p_link_url: input.data.link_url ?? null,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

travel.patch('/:id/travel/itinerary/items/:itemId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const itemId = uuidParam.safeParse(c.req.param('itemId'));
  if (!wsId.success || !itemId.success) return apiFail(c, 404, 'NOT_FOUND', 'Item not found.');
  const input = updateItineraryItemSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_ITEM', 'Check activity details.');

  const res = await auth.client.rpc('update_trip_itinerary_item', {
    p_workspace_id: wsId.data,
    p_item_id: itemId.data,
    p_title: input.data.title,
    p_start_time: input.data.start_time ?? null,
    p_end_time: input.data.end_time ?? null,
    p_note: input.data.note ?? null,
    p_status: input.data.status,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

travel.post('/:id/travel/itinerary/items/:itemId/reorder', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const itemId = uuidParam.safeParse(c.req.param('itemId'));
  if (!wsId.success || !itemId.success) return apiFail(c, 404, 'NOT_FOUND', 'Item not found.');
  const input = reorderItineraryItemSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_DIRECTION', 'Choose up or down.');

  const res = await auth.client.rpc('reorder_trip_itinerary_item', {
    p_workspace_id: wsId.data,
    p_item_id: itemId.data,
    p_direction: input.data.direction,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { reordered: true } });
});

travel.post('/:id/travel/checklists', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = addChecklistItemSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_CHECKLIST', 'Enter a checklist item.');

  const res = await auth.client.rpc('add_trip_checklist_item', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_scope: input.data.scope,
    p_category: input.data.category,
    p_assigned_member_id: input.data.assigned_member_id ?? null,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

travel.patch('/:id/travel/checklists/:itemId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const itemId = uuidParam.safeParse(c.req.param('itemId'));
  if (!wsId.success || !itemId.success) return apiFail(c, 404, 'NOT_FOUND', 'Item not found.');
  const input = toggleChecklistItemSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_CHECKLIST', 'Invalid toggle.');

  const res = await auth.client.rpc('toggle_trip_checklist_item', {
    p_workspace_id: wsId.data,
    p_item_id: itemId.data,
    p_done: input.data.done,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

// Owner-only personal travel expenses (RLS + RPC enforce auth.uid() strictly)
travel.post('/:id/travel/personal-expenses', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = addPersonalExpenseSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_EXPENSE', 'Check personal expense details.');

  const res = await auth.client.rpc('add_personal_trip_expense', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_category: input.data.category,
    p_amount_minor: input.data.amount_minor,
    p_spent_on: input.data.spent_on ?? null,
    p_note: input.data.note ?? null,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json({ data: { ...row, amount_minor: String(row.amount_minor) } }, 201);
});

travel.delete('/:id/travel/personal-expenses/:expenseId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const expId = uuidParam.safeParse(c.req.param('expenseId'));
  if (!wsId.success || !expId.success) return apiFail(c, 404, 'NOT_FOUND', 'Expense not found.');

  const res = await auth.client.rpc('delete_personal_trip_expense', {
    p_workspace_id: wsId.data,
    p_expense_id: expId.data,
  });
  if (res.error) {
    const m = mapTravelError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { deleted: true } });
});
