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
const itemId = '40000000-0000-4000-8000-000000000001';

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

describe('Shared Living API (synthetic upstream)', () => {
  it('blocks unauthenticated access to household endpoint', async () => {
    const r = await app.request(`/api/workspaces/${wsId}/living`, undefined, env);
    expect(r.status).toBe(401);
  });

  it('returns 403 HOUSEHOLD_ONLY when called on a travel workspace', async () => {
    mockAuth(() => Response.json({ code: '42501', message: 'HOUSEHOLD_ONLY' }, { status: 403 }));
    const r = await app.request(
      `/api/workspaces/${wsId}/bills`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Rent', expected_minor: '2400000', due_day: 1 }),
      },
      env,
    );
    expect(r.status).toBe(403);
  });

  it('splits partial bill payments deterministically in integer paise before RPC', async () => {
    let sent: Record<string, unknown> = {};
    mockAuth((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/record_bill_payment');
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({
        id: itemId,
        amount_minor: 10001,
        linked_expense_id: itemId,
      });
    });

    const r = await app.request(
      `/api/workspaces/${wsId}/bills/payments`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bill_template_id: itemId,
          payer_member_id: m2,
          amount_minor: '10001',
          billing_period: '2026-12',
          split_method: 'equal',
          splits: [{ member_id: m1 }, { member_id: m2 }],
          idempotency_key: 'idem-bill-pay-01',
        }),
      },
      env,
    );
    expect(r.status).toBe(201);
    expect(sent.p_payer_member_id).toBe(m2);
    expect(sent.p_split_method).toBe('equal');
    const splits = sent.p_splits as { owed_minor: string }[];
    expect(splits.map((s) => s.owed_minor)).toEqual(['5001', '5000']);
  });

  it('forwards exact custom bill splits and rejects mismatched sums before RPC', async () => {
    let sent: Record<string, unknown> = {};
    const spy = mockAuth((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/record_bill_payment');
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({
        id: itemId,
        amount_minor: 100000,
        linked_expense_id: itemId,
      });
    });

    const bad = await app.request(
      `/api/workspaces/${wsId}/bills/payments`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bill_template_id: itemId,
          payer_member_id: m1,
          amount_minor: '100000',
          billing_period: '2026-12',
          split_method: 'exact',
          splits: [
            { member_id: m1, value: '60000' },
            { member_id: m2, value: '30000' },
          ],
          idempotency_key: 'idem-bill-bad-01',
        }),
      },
      env,
    );
    expect(bad.status).toBe(400);
    // Only /auth/v1/user was called; RPC was never hit.
    expect(spy).toHaveBeenCalledTimes(1);

    const ok = await app.request(
      `/api/workspaces/${wsId}/bills/payments`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bill_template_id: itemId,
          payer_member_id: m2,
          amount_minor: '100000',
          billing_period: '2026-11',
          split_method: 'exact',
          splits: [
            { member_id: m1, value: '70000' },
            { member_id: m2, value: '30000' },
          ],
          idempotency_key: 'idem-bill-exact-01',
        }),
      },
      env,
    );
    expect(ok.status).toBe(201);
    expect(sent.p_split_method).toBe('exact');
    expect(sent.p_splits).toEqual([
      { member_id: m1, owed_minor: '70000', weight_value: null },
      { member_id: m2, owed_minor: '30000', weight_value: null },
    ]);
  });

  it('forwards percentage splits on grocery conversion and maps duplicates (23505) to 409', async () => {
    let sent: Record<string, unknown> = {};
    mockAuth((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/convert_groceries_to_expense');
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({ code: '23505', message: 'ALREADY_CONVERTED' }, { status: 409 });
    });

    const r = await app.request(
      `/api/workspaces/${wsId}/groceries/convert`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          item_ids: [itemId],
          payer_member_id: m2,
          total_minor: '10000',
          split_method: 'percentage',
          splits: [
            { member_id: m1, value: '6000' },
            { member_id: m2, value: '4000' },
          ],
          idempotency_key: 'idem-groc-dup-01',
        }),
      },
      env,
    );
    expect(r.status).toBe(409);
    expect(sent.p_split_method).toBe('percentage');
    expect(sent.p_splits).toEqual([
      { member_id: m1, owed_minor: '6000', weight_value: 6000 },
      { member_id: m2, owed_minor: '4000', weight_value: 4000 },
    ]);
  });

  it('forwards weighted shares on maintenance repair conversion', async () => {
    let sent: Record<string, unknown> = {};
    mockAuth((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/convert_maintenance_to_expense');
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json(itemId);
    });

    const r = await app.request(
      `/api/workspaces/${wsId}/maintenance/${itemId}/convert`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          payer_member_id: m1,
          total_minor: '9000',
          split_method: 'shares',
          splits: [
            { member_id: m1, value: '2' },
            { member_id: m2, value: '1' },
          ],
          idempotency_key: 'idem-maint-sh-01',
        }),
      },
      env,
    );
    expect(r.status).toBe(201);
    expect(sent.p_split_method).toBe('shares');
    expect(sent.p_splits).toEqual([
      { member_id: m1, owed_minor: '6000', weight_value: 2 },
      { member_id: m2, owed_minor: '3000', weight_value: 1 },
    ]);
  });
});
