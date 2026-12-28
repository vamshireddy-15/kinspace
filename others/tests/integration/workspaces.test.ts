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
const memberId = '30000000-0000-4000-8000-000000000010';
const invId = '40000000-0000-4000-8000-000000000010';
const nowIso = '2026-12-27T00:00:00Z';

const baseWorkspace = {
  id: wsId,
  name: 'Flat 4B',
  type: 'household',
  description: 'Roommates',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  status: 'active',
  created_by: userId,
  created_at: nowIso,
  updated_at: nowIso,
};

afterEach(() => vi.restoreAllMocks());

function mockAuthAndRpc(handler: (url: URL, init?: RequestInit) => Response | Promise<Response>) {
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
        created_at: nowIso,
        is_anonymous: false,
      });
    }
    return handler(url, init);
  });
}

describe('Workspaces API (synthetic upstream)', () => {
  it('rejects unauthenticated requests before hitting Supabase', async () => {
    const f = mockAuthAndRpc(() => Response.json([]));
    const r = await app.request('/api/workspaces', undefined, env);
    expect(r.status).toBe(401);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(f).not.toHaveBeenCalled();
  });

  it('returns active and archived workspaces with member counts', async () => {
    mockAuthAndRpc((url) => {
      if (url.pathname === '/rest/v1/workspace_members' && url.searchParams.get('user_id')) {
        return Response.json([{ workspace_id: wsId, role: 'owner' }]);
      }
      if (url.pathname === '/rest/v1/workspaces') {
        return Response.json([baseWorkspace]);
      }
      return Response.json([{ workspace_id: wsId }, { workspace_id: wsId }]);
    });
    const r = await app.request('/api/workspaces', { headers }, env);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      data: [{ ...baseWorkspace, role: 'owner', member_count: 2 }],
    });
  });

  it('creates a workspace atomically and rejects extra spoofed keys', async () => {
    mockAuthAndRpc((url) => {
      expect(url.pathname).toBe('/rest/v1/rpc/create_workspace');
      return Response.json(baseWorkspace);
    });
    const bad = await app.request(
      '/api/workspaces',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Flat 4B', type: 'household', created_by: 'spoof' }),
      },
      env,
    );
    expect(bad.status).toBe(400);

    const ok = await app.request(
      '/api/workspaces',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Flat 4B', type: 'household', description: 'Roommates' }),
      },
      env,
    );
    expect(ok.status).toBe(201);
    expect(await ok.json()).toEqual({
      data: { ...baseWorkspace, role: 'owner', member_count: 1 },
    });
  });

  it('returns safe 404 when non-member requests a workspace', async () => {
    mockAuthAndRpc((url) => {
      if (url.pathname === '/rest/v1/workspaces') return Response.json(null);
      return Response.json([]);
    });
    const r = await app.request(`/api/workspaces/${wsId}`, { headers }, env);
    expect(r.status).toBe(404);
  });

  it('hashes invite tokens and codes before sending them to Postgres RPC', async () => {
    let capturedBody: Record<string, unknown> = {};
    mockAuthAndRpc((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/create_workspace_invitation');
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json([
        {
          id: invId,
          workspace_id: wsId,
          code_hint: capturedBody.p_code_hint,
          label: 'Roommates',
          max_uses: 5,
          uses_count: 0,
          expires_at: '2027-01-03T00:00:00Z',
          created_at: nowIso,
        },
      ]);
    });
    const r = await app.request(
      `/api/workspaces/${wsId}/invitations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ label: 'Roommates', expires_in_hours: 168, max_uses: 5 }),
      },
      env,
    );
    expect(r.status).toBe(201);
    const json = (await r.json()) as {
      data: { token: string; code: string; invite_path: string };
    };
    expect(String(capturedBody.p_token_hash)).toMatch(/^[a-f0-9]{64}$/);
    expect(String(capturedBody.p_code_hash)).toMatch(/^[a-f0-9]{64}$/);
    expect(capturedBody.p_token_hash).not.toBe(json.data.token);
    expect(capturedBody.p_code_hash).not.toBe(json.data.code);
    expect(json.data.invite_path).toBe(`/join/${json.data.token}`);
  });

  it('maps duplicate join (23505) to 409 ALREADY_MEMBER and invalid code to 400', async () => {
    mockAuthAndRpc(() =>
      Response.json({ code: '23505', message: 'ALREADY_MEMBER' }, { status: 409 }),
    );
    const bad = await app.request(
      '/api/workspaces/join',
      { method: 'POST', headers, body: JSON.stringify({ code: '0000' }) },
      env,
    );
    expect(bad.status).toBe(400);

    const dup = await app.request(
      '/api/workspaces/join',
      { method: 'POST', headers, body: JSON.stringify({ code: '7K3M-9Z2P' }) },
      env,
    );
    expect(dup.status).toBe(409);
  });

  it('prevents invalid role escalation and maps sole-owner leave error to 409', async () => {
    mockAuthAndRpc(() =>
      Response.json({ code: 'P0001', message: 'OWNER_MUST_TRANSFER' }, { status: 400 }),
    );
    const esc = await app.request(
      `/api/workspaces/${wsId}/members/${memberId}`,
      { method: 'PATCH', headers, body: JSON.stringify({ role: 'owner' }) },
      env,
    );
    expect(esc.status).toBe(400);

    const leave = await app.request(
      `/api/workspaces/${wsId}/leave`,
      { method: 'POST', headers },
      env,
    );
    expect(leave.status).toBe(409);
  });

  it('maps unauthorized revoke to 403 FORBIDDEN', async () => {
    mockAuthAndRpc(() => Response.json({ code: '42501', message: 'FORBIDDEN' }, { status: 403 }));
    const r = await app.request(
      `/api/workspaces/${wsId}/invitations/${invId}`,
      { method: 'DELETE', headers },
      env,
    );
    expect(r.status).toBe(403);
  });
});
