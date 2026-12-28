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
const m1 = '30000000-0000-4000-8000-000000000001';
const m2 = '30000000-0000-4000-8000-000000000002';
const revId = '40000000-0000-4000-8000-000000000001';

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

describe('Workspace Money API (synthetic upstream)', () => {
  it('computes exact integer-paise splits server-side before RPC', async () => {
    let sent: Record<string, unknown> = {};
    mockAuth((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/create_expense');
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json([{ expense_id: revId, revision_id: revId, created: true }]);
    });

    const r = await app.request(
      `/api/workspaces/${wsId}/expenses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Dinner',
          category: 'Food',
          total_minor: '10000',
          split_method: 'equal',
          payers: [{ member_id: m1, paid_minor: '10000' }],
          splits: [
            { member_id: m1 },
            { member_id: m2 },
            { member_id: '30000000-0000-4000-8000-000000000003' },
          ],
          idempotency_key: 'idem-dinner-001',
        }),
      },
      env,
    );
    expect(r.status).toBe(201);
    const splits = sent.p_splits as { member_id: string; owed_minor: string }[];
    expect(splits.map((s) => s.owed_minor)).toEqual(['3334', '3333', '3333']);
  });

  it('rejects mismatched payer totals before touching DB', async () => {
    const f = mockAuth(() => Response.json([]));
    const r = await app.request(
      `/api/workspaces/${wsId}/expenses`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Dinner',
          total_minor: '10000',
          split_method: 'equal',
          payers: [{ member_id: m1, paid_minor: '9000' }],
          splits: [{ member_id: m1 }],
          idempotency_key: 'idem-dinner-002',
        }),
      },
      env,
    );
    expect(r.status).toBe(400);
    expect(f).toHaveBeenCalledTimes(1); // auth check only
  });

  it('excludes pending settlements from derived balances', async () => {
    mockAuth((url) => {
      if (url.pathname === '/rest/v1/expenses') {
        return Response.json([{ current_revision_id: revId, status: 'active' }]);
      }
      if (url.pathname === '/rest/v1/expense_payers') {
        return Response.json([{ revision_id: revId, member_id: m1, paid_minor: 1000 }]);
      }
      if (url.pathname === '/rest/v1/expense_splits') {
        return Response.json([
          { revision_id: revId, member_id: m1, owed_minor: 500 },
          { revision_id: revId, member_id: m2, owed_minor: 500 },
        ]);
      }
      return Response.json([
        { from_member_id: m2, to_member_id: m1, amount_minor: 500, status: 'pending' },
      ]);
    });

    const r = await app.request(`/api/workspaces/${wsId}/balances`, { headers }, env);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      data: {
        currency: 'INR',
        members: [
          { member_id: m1, net_minor: '500' },
          { member_id: m2, net_minor: '-500' },
        ],
        suggestions: [{ from_member_id: m2, to_member_id: m1, amount_minor: '500' }],
      },
    });
  });

  it('maps unauthorized settlement self-confirmation to 403', async () => {
    mockAuth(() => Response.json({ code: '42501', message: 'FORBIDDEN' }, { status: 403 }));
    const r = await app.request(
      `/api/workspaces/${wsId}/settlements/${revId}/respond`,
      { method: 'POST', headers, body: JSON.stringify({ action: 'confirm' }) },
      env,
    );
    expect(r.status).toBe(403);
  });
});
