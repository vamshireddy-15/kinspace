import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const userId = '10000000-0000-4000-8000-000000000001';
const ws1 = '20000000-0000-4000-8000-000000000001';
const ws2 = '20000000-0000-4000-8000-000000000002';
const m1 = '30000000-0000-4000-8000-000000000001';
const m2 = '30000000-0000-4000-8000-000000000002';
const mOther = '30000000-0000-4000-8000-000000000009';
const rev1 = '40000000-0000-4000-8000-000000000001';
const rev2 = '40000000-0000-4000-8000-000000000002';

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

describe('Dashboard & guest claiming API (synthetic upstream)', () => {
  it('blocks unauthenticated access to /api/dashboard', async () => {
    const r = await app.request('/api/dashboard', undefined, env);
    expect(r.status).toBe(401);
  });

  it('keeps balances strictly isolated per workspace and excludes pending settlements & IOUs', async () => {
    mockAuth((url) => {
      switch (url.pathname) {
        case '/rest/v1/workspace_members':
          return Response.json([
            { id: m1, workspace_id: ws1, role: 'owner', status: 'active' },
            { id: m2, workspace_id: ws2, role: 'member', status: 'active' },
          ]);
        case '/rest/v1/workspaces':
          return Response.json([
            { id: ws1, name: 'Flat 4B', type: 'household', status: 'active' },
            { id: ws2, name: 'Pondy Trip', type: 'trip', status: 'active' },
          ]);
        case '/rest/v1/ious':
          return Response.json([
            { id: '60000000-0000-4000-8000-000000000001', status: 'pending' },
            { id: '60000000-0000-4000-8000-000000000002', status: 'active' },
          ]);
        case '/rest/v1/expense_revisions':
          return Response.json([
            {
              id: rev1,
              expense_id: '70000000-0000-4000-8000-000000000001',
              workspace_id: ws1,
              title: 'Wi-Fi',
              due_on: '2026-12-30',
              total_minor: 100000,
              status: 'effective',
            },
            {
              id: rev2,
              expense_id: '70000000-0000-4000-8000-000000000002',
              workspace_id: ws2,
              title: 'Cab',
              due_on: null,
              total_minor: 60000,
              status: 'effective',
            },
          ]);
        case '/rest/v1/expense_payers':
          return Response.json([
            { workspace_id: ws1, revision_id: rev1, member_id: m1, paid_minor: 100000 },
            { workspace_id: ws2, revision_id: rev2, member_id: mOther, paid_minor: 60000 },
          ]);
        case '/rest/v1/expense_splits':
          return Response.json([
            { workspace_id: ws1, revision_id: rev1, member_id: m1, owed_minor: 50000 },
            { workspace_id: ws1, revision_id: rev1, member_id: mOther, owed_minor: 50000 },
            { workspace_id: ws2, revision_id: rev2, member_id: m2, owed_minor: 30000 },
            { workspace_id: ws2, revision_id: rev2, member_id: mOther, owed_minor: 30000 },
          ]);
        case '/rest/v1/settlements':
          return Response.json(
            url.searchParams.get('status') === 'eq.pending'
              ? [
                  {
                    id: '80000000-0000-4000-8000-000000000001',
                    workspace_id: ws1,
                    to_member_id: m1,
                    amount_minor: 20000,
                    settled_on: '2026-12-27',
                    status: 'pending',
                  },
                ]
              : [],
          );
        default:
          return Response.json([]);
      }
    });

    const r = await app.request('/api/dashboard', { headers }, env);
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      data: {
        workspace_balances: { workspace_id: string; net_minor: string }[];
        pending_settlements: { settlement_id: string }[];
        iou_counts: { pending: number; active: number };
      };
    };
    const b1 = body.data.workspace_balances.find((b) => b.workspace_id === ws1);
    const b2 = body.data.workspace_balances.find((b) => b.workspace_id === ws2);
    expect(b1?.net_minor).toBe('50000');
    expect(b2?.net_minor).toBe('-30000');
    expect(body.data.pending_settlements).toHaveLength(1);
    expect(body.data.iou_counts).toEqual({ pending: 1, active: 1 });
  });

  it('hashes guest claim tokens and maps ALREADY_MEMBER to 409', async () => {
    let seenHash = '';
    mockAuth((url, init) => {
      const body = JSON.parse(String(init?.body)) as { p_token_hash: string };
      seenHash = body.p_token_hash;
      if (url.pathname === '/rest/v1/rpc/preview_guest_claim') {
        return Response.json([
          {
            workspace_name: 'Coorg Trip',
            workspace_type: 'trip',
            guest_display_name: 'Rahul Guest',
            expense_count: 2,
            settlement_count: 0,
            expires_at: '2026-12-30T00:00:00Z',
          },
        ]);
      }
      return Response.json({ code: '23505', message: 'ALREADY_MEMBER' }, { status: 409 });
    });

    const rawToken = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-ab';
    const preview = await app.request(
      '/api/workspaces/claim-guest/preview',
      { method: 'POST', headers, body: JSON.stringify({ token: rawToken }) },
      env,
    );
    expect(preview.status).toBe(200);
    expect(seenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(seenHash).not.toContain(rawToken);

    const dup = await app.request(
      '/api/workspaces/claim-guest/accept',
      { method: 'POST', headers, body: JSON.stringify({ token: rawToken }) },
      env,
    );
    expect(dup.status).toBe(409);
  });
});
