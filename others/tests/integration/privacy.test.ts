import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const userId = '10000000-0000-4000-8000-000000000001';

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

describe('Privacy, export & account deletion API (synthetic upstream)', () => {
  it('blocks unauthenticated export and deletion requests', async () => {
    expect((await app.request('/api/me/export?format=json', undefined, env)).status).toBe(401);
    expect((await app.request('/api/me/deletion-check', undefined, env)).status).toBe(401);
    expect(
      (
        await app.request(
          '/api/me/delete',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirm_phrase: 'DELETE MY ACCOUNT' }),
          },
          env,
        )
      ).status,
    ).toBe(401);
  });

  it('neutralizes CSV formula injection in /api/me/export?format=csv', async () => {
    mockAuth((url) => {
      switch (url.pathname) {
        case '/rest/v1/profiles':
          return Response.json({
            id: userId,
            display_name: 'Vamshi',
            preferred_timezone: 'Asia/Kolkata',
            deleted_at: null,
            created_at: '2026-12-27T00:00:00Z',
          });
        case '/rest/v1/personal_trip_expenses':
          return Response.json([
            {
              id: '20000000-0000-4000-8000-000000000001',
              workspace_id: '30000000-0000-4000-8000-000000000001',
              title: '=SUM(A1:A2)',
              category: 'Misc',
              amount_minor: 25000,
              currency: 'INR',
              spent_on: '2026-12-28',
              note: '+cmd|calc',
              created_at: '2026-12-28T00:00:00Z',
            },
          ]);
        default:
          return Response.json([]);
      }
    });

    const r = await app.request('/api/me/export?format=csv', { headers }, env);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('text/csv');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const text = await r.text();
    expect(text).toContain('"\'=SUM(A1:A2)"');
    expect(text).toContain('"\'+cmd|calc"');
  });

  it('rejects missing confirmation phrase and maps ownership/reauth errors accurately', async () => {
    const spy = mockAuth((url) => {
      if (url.pathname === '/rest/v1/rpc/delete_my_account') {
        return Response.json(
          { code: 'P0001', message: 'OWNERSHIP_TRANSFER_REQUIRED' },
          { status: 400 },
        );
      }
      return Response.json({}, { status: 404 });
    });

    const bad = await app.request(
      '/api/me/delete',
      { method: 'POST', headers, body: JSON.stringify({ confirm_phrase: 'delete' }) },
      env,
    );
    expect(bad.status).toBe(400);
    expect(spy).toHaveBeenCalledTimes(1);

    const blocked = await app.request(
      '/api/me/delete',
      { method: 'POST', headers, body: JSON.stringify({ confirm_phrase: 'DELETE MY ACCOUNT' }) },
      env,
    );
    expect(blocked.status).toBe(409);
  });
});
