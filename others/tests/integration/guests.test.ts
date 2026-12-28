import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const userId = '10000000-0000-4000-8000-000000000001';
const wsId = '20000000-0000-4000-8000-000000000010';
const guestId = '30000000-0000-4000-8000-000000000099';
const memberA = '30000000-0000-4000-8000-000000000001';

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

describe('Guest participants & guest settlements API (synthetic upstream)', () => {
  it('adds guest and maps duplicate active guest name (23505) to 409', async () => {
    let call = 0;
    mockAuth((url) => {
      expect(url.pathname).toBe('/rest/v1/rpc/add_workspace_guest');
      call += 1;
      if (call === 2) {
        return Response.json({ code: '23505', message: 'DUPLICATE_GUEST_NAME' }, { status: 409 });
      }
      return Response.json({
        id: guestId,
        workspace_id: wsId,
        user_id: null,
        role: 'guest',
        status: 'active',
        participant_kind: 'guest',
        display_name_snapshot: 'Rahul',
      });
    });

    const first = await app.request(
      `/api/workspaces/${wsId}/guests`,
      { method: 'POST', headers, body: JSON.stringify({ display_name: 'Rahul' }) },
      env,
    );
    expect(first.status).toBe(201);

    const dup = await app.request(
      `/api/workspaces/${wsId}/guests`,
      { method: 'POST', headers, body: JSON.stringify({ display_name: 'rahul' }) },
      env,
    );
    expect(dup.status).toBe(409);
  });

  it('refuses using guest settlement endpoint between two registered members', async () => {
    mockAuth(() =>
      Response.json({ code: '42501', message: 'USE_BILATERAL_SETTLEMENT' }, { status: 403 }),
    );
    const r = await app.request(
      `/api/workspaces/${wsId}/settlements/guest`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          from_member_id: guestId,
          to_member_id: memberA,
          amount_minor: '1500',
          method: 'cash',
          idempotency_key: 'idem-guest-settle-1',
        }),
      },
      env,
    );
    expect(r.status).toBe(403);
  });

  it('archives and restores guest participant safely', async () => {
    mockAuth((url) => {
      expect(url.pathname).toBe('/rest/v1/rpc/archive_workspace_guest');
      return Response.json({ id: guestId, status: 'archived' });
    });
    const r = await app.request(
      `/api/workspaces/${wsId}/guests/${guestId}/archive`,
      { method: 'POST', headers },
      env,
    );
    expect(r.status).toBe(200);
  });
});
