import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const userId = '10000000-0000-4000-8000-000000000001';
const iouId = '50000000-0000-4000-8000-000000000001';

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

describe('Private IOUs API (synthetic upstream)', () => {
  it('denies unauthenticated requests immediately', async () => {
    const f = mockAuth(() => Response.json([]));
    const r = await app.request('/api/ious', undefined, env);
    expect(r.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('hashes private IOU invite token with SHA-256 before RPC', async () => {
    let sent: Record<string, unknown> = {};
    mockAuth((url, init) => {
      expect(url.pathname).toBe('/rest/v1/rpc/create_iou_request');
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json([
        {
          id: iouId,
          lender_id: userId,
          borrower_id: null,
          created_by: userId,
          principal_minor: 150000,
          currency: 'INR',
          title: 'Concert ticket',
          note: null,
          due_on: null,
          status: 'pending',
          created_at: '2026-12-27T00:00:00Z',
        },
      ]);
    });

    const r = await app.request(
      '/api/ious',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          direction: 'lent',
          principal_minor: '150000',
          title: 'Concert ticket',
          idempotency_key: 'idem-iou-create-1',
        }),
      },
      env,
    );
    expect(r.status).toBe(201);
    const body = (await r.json()) as { data: { invite_path: string } };
    expect(String(sent.p_invite_token_hash)).toMatch(/^[a-f0-9]{64}$/);
    expect(body.data.invite_path).toMatch(/^\/ious\/invite\/[A-Za-z0-9_-]+$/);
    expect(body.data.invite_path.includes(String(sent.p_invite_token_hash))).toBe(false);
  });

  it('maps self-IOU rejection and third-party forbidden errors cleanly', async () => {
    mockAuth((url) => {
      if (url.pathname === '/rest/v1/rpc/claim_and_accept_iou') {
        return Response.json({ code: '22023', message: 'SELF_IOU_FORBIDDEN' }, { status: 400 });
      }
      return Response.json({ code: '42501', message: 'FORBIDDEN' }, { status: 403 });
    });

    const selfClaim = await app.request(
      '/api/ious/claim',
      { method: 'POST', headers, body: JSON.stringify({ token: 'a'.repeat(43) }) },
      env,
    );
    expect(selfClaim.status).toBe(400);

    const thirdParty = await app.request(
      `/api/ious/repayments/${iouId}/respond`,
      { method: 'POST', headers, body: JSON.stringify({ action: 'confirm' }) },
      env,
    );
    expect(thirdParty.status).toBe(403);
  });
});
