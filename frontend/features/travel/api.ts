import { z } from 'zod';
import {
  travelSnapshotSchema,
  type TravelCategory,
  type TravelSnapshot,
} from '../../../others/shared/schemas/travel';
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

const snapshotEnv = z.object({ data: travelSnapshotSchema });

export async function getTravelSnapshot(token: string, wsId: string): Promise<TravelSnapshot> {
  return (await req(token, `/api/workspaces/${wsId}/travel`, undefined, snapshotEnv)).data;
}

export async function saveTripDetails(
  token: string,
  wsId: string,
  input: {
    origin: string | null;
    destinations: string[];
    start_date: string | null;
    end_date: string | null;
    lifecycle: 'planning' | 'upcoming' | 'in_progress' | 'completed';
    budget_minor: string;
    category_budgets: Partial<Record<TravelCategory, string>>;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/details`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function addTripPlace(
  token: string,
  wsId: string,
  input: {
    title: string;
    city: string | null;
    category: 'stay' | 'food' | 'sight' | 'activity' | 'transport' | 'other';
    link_url: string | null;
    note: string | null;
    estimated_minor: string | null;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/places`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function togglePlaceVote(token: string, wsId: string, placeId: string): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/places/${placeId}/vote`, { method: 'POST' });
}

export async function setPlaceStatus(
  token: string,
  wsId: string,
  placeId: string,
  status: 'suggested' | 'shortlisted' | 'selected' | 'archived',
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/places/${placeId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function addItineraryDay(
  token: string,
  wsId: string,
  input: { day_number: number; day_date: string | null; city: string | null; title: string },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/itinerary/days`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function addItineraryItem(
  token: string,
  wsId: string,
  input: {
    day_id: string;
    place_id: string | null;
    title: string;
    start_time: string | null;
    end_time: string | null;
    note: string | null;
    link_url: string | null;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/itinerary/items`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateItineraryItem(
  token: string,
  wsId: string,
  itemId: string,
  input: {
    title: string;
    start_time: string | null;
    end_time: string | null;
    note: string | null;
    status: 'planned' | 'completed' | 'skipped';
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/itinerary/items/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function reorderItineraryItem(
  token: string,
  wsId: string,
  itemId: string,
  direction: 'up' | 'down',
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/itinerary/items/${itemId}/reorder`, {
    method: 'POST',
    body: JSON.stringify({ direction }),
  });
}

export async function addChecklistItem(
  token: string,
  wsId: string,
  input: {
    title: string;
    scope: 'group' | 'personal';
    category: string;
    assigned_member_id?: string | null;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/checklists`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function toggleChecklistItem(
  token: string,
  wsId: string,
  itemId: string,
  done: boolean,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/checklists/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify({ done }),
  });
}

export async function addPersonalExpense(
  token: string,
  wsId: string,
  input: {
    title: string;
    category: TravelCategory;
    amount_minor: string;
    spent_on?: string;
    note?: string | null;
  },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/personal-expenses`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deletePersonalExpense(
  token: string,
  wsId: string,
  expId: string,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/travel/personal-expenses/${expId}`, {
    method: 'DELETE',
  });
}
