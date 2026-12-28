import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const userId = '10000000-0000-4000-8000-000000000001';
const wsId = '20000000-0000-4000-8000-000000000099';
const placeId = '40000000-0000-4000-8000-000000000001';
const expId = '50000000-0000-4000-8000-000000000001';

afterEach(() => vi.restoreAllMocks());

function mockAuth(handler: (url: URL, init?: RequestInit) => Response | Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    if (url.pathname === '/auth/v1/user') {
      return Response.json({
        id: userId,
        app_metadata: { provider: 'google' },
        user_metadata: {},
        aud: 'authenticated',
        created_at: '2026-12-27T00:00:00Z',
        is_anonymous: false,
      });
    }
    return handler(url, init);
  });
}

describe('Group Travel API (synthetic upstream)', () => {
  it('blocks unauthenticated access to travel snapshot', async () => {
    const r = await app.request(`/api/workspaces/${wsId}/travel`, undefined, env);
    expect(r.status).toBe(401);
  });

  it('returns 403 TRIP_ONLY when adding places to a household workspace', async () => {
    mockAuth(() => Response.json({ code: '42501', message: 'TRIP_ONLY' }, { status: 403 }));
    const r = await app.request(
      `/api/workspaces/${wsId}/travel/places`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'White Town', category: 'sight' }),
      },
      env,
    );
    expect(r.status).toBe(403);
  });

  it('rejects unsafe javascript: links on place suggestions before hitting upstream', async () => {
    const spy = mockAuth(() => Response.json({}, { status: 201 }));
    const r = await app.request(
      `/api/workspaces/${wsId}/travel/places`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Sneaky',
          category: 'sight',
          link_url: 'javascript:alert(1)',
        }),
      },
      env,
    );
    expect(r.status).toBe(400);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('keeps personal expenses separate from shared_actual_minor and excludes settlements', async () => {
    mockAuth((url) => {
      switch (url.pathname) {
        case '/rest/v1/trip_details':
          return Response.json({
            origin: 'Chennai',
            destinations: ['Pondicherry'],
            start_date: '2026-12-28',
            end_date: '2026-12-30',
            lifecycle: 'upcoming',
            budget_minor: 2000000,
            category_budgets: { Transport: '500000' },
          });
        case '/rest/v1/trip_places':
          return Response.json([
            {
              id: placeId,
              title: 'Promenade',
              city: 'Pondicherry',
              category: 'sight',
              link_url: null,
              note: null,
              estimated_minor: 100000,
              status: 'selected',
              created_by: userId,
            },
          ]);
        case '/rest/v1/trip_place_votes':
          return Response.json([{ place_id: placeId, user_id: userId }]);
        case '/rest/v1/trip_itinerary_days':
        case '/rest/v1/trip_itinerary_items':
        case '/rest/v1/trip_checklist_items':
          return Response.json([]);
        case '/rest/v1/personal_trip_expenses':
          return Response.json([
            {
              id: expId,
              title: 'Private gift',
              category: 'Shopping',
              amount_minor: 250000,
              spent_on: '2026-12-28',
              note: null,
            },
          ]);
        case '/rest/v1/expense_revisions':
          return Response.json([
            { total_minor: 450000, category: 'Transport', status: 'effective' },
            { total_minor: 300000, category: 'Food', status: 'effective' },
          ]);
        default:
          return Response.json([]);
      }
    });

    const r = await app.request(`/api/workspaces/${wsId}/travel`, { headers }, env);
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      data: {
        places: { vote_count: number; caller_voted: boolean }[];
        summary: {
          shared_actual_minor: string;
          personal_total_minor: string;
          budget_minor: string;
          planned_places_minor: string;
        };
      };
    };
    expect(body.data.places[0]?.vote_count).toBe(1);
    expect(body.data.places[0]?.caller_voted).toBe(true);
    expect(body.data.summary.shared_actual_minor).toBe('750000');
    expect(body.data.summary.personal_total_minor).toBe('250000');
    expect(body.data.summary.budget_minor).toBe('2000000');
    expect(body.data.summary.planned_places_minor).toBe('100000');
  });

  it('forwards owner-only personal expense creation and delete safely', async () => {
    mockAuth((url) => {
      if (url.pathname === '/rest/v1/rpc/add_personal_trip_expense') {
        return Response.json({
          id: expId,
          title: 'Souvenir',
          category: 'Shopping',
          amount_minor: 150000,
          spent_on: '2026-12-29',
          note: null,
        });
      }
      if (url.pathname === '/rest/v1/rpc/delete_personal_trip_expense') {
        return Response.json(
          { code: 'P0002', message: 'PERSONAL_EXPENSE_NOT_FOUND' },
          { status: 404 },
        );
      }
      return Response.json({}, { status: 404 });
    });

    const created = await app.request(
      `/api/workspaces/${wsId}/travel/personal-expenses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Souvenir',
          category: 'Shopping',
          amount_minor: '150000',
        }),
      },
      env,
    );
    expect(created.status).toBe(201);

    const del = await app.request(
      `/api/workspaces/${wsId}/travel/personal-expenses/${expId}`,
      { method: 'DELETE', headers },
      env,
    );
    expect(del.status).toBe(404);
  });
});
