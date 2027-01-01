import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const id = '10000000-0000-4000-8000-000000000001';
const profile = {
  id,
  display_name: null,
  preferred_timezone: 'Asia/Kolkata',
  bio: '',
  avatar_color: 'forest',
  deleted_at: null,
  created_at: '2026-12-26T00:00:00Z',
};
const user = {
  id,
  app_metadata: { provider: 'google' },
  user_metadata: {},
  aud: 'authenticated',
  created_at: profile.created_at,
  is_anonymous: false,
};

afterEach(() => vi.restoreAllMocks());

function upstream(
  options: {
    authStatus?: number;
    provider?: string;
    anonymous?: boolean;
    confirmed?: boolean;
  } = {},
) {
  let saved = false;
  let label: string | null = null;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    expect(url.hostname).toBe('synthetic.supabase.co');
    const h = new Headers(init?.headers);
    expect(h.get('Authorization')).toBe(headers.Authorization);
    if (url.pathname === '/auth/v1/user') {
      if (options.authStatus)
        return Response.json({ message: 'synthetic rejection' }, { status: options.authStatus });
      return Response.json({
        ...user,
        app_metadata: { provider: options.provider ?? 'google' },
        is_anonymous: options.anonymous ?? false,
        ...(options.confirmed ? { email_confirmed_at: profile.created_at } : {}),
      });
    }
    expect(url.pathname).toBe('/rest/v1/profiles');
    const method = init?.method ?? 'GET';
    if (method === 'POST') {
      expect(JSON.parse(String(init?.body))).toEqual({ id });
      expect(h.get('Prefer')).toContain('resolution=ignore-duplicates');
      if (saved) return Response.json([]);
      saved = true;
      return Response.json([profile]);
    }
    expect(url.searchParams.get('id')).toBe('eq.' + id);
    if (method === 'PATCH') {
      expect(JSON.parse(String(init?.body))).toEqual({ display_name: 'Vamshi' });
      label = 'Vamshi';
      return Response.json([{ ...profile, display_name: label }]);
    }
    return Response.json(saved ? [{ ...profile, display_name: label }] : []);
  });
}

describe('Identity API (synthetic upstream, no real auth)', () => {
  it('rejects missing token before any upstream call', async () => {
    const f = upstream();
    const r = await app.request('/api/me', undefined, env);
    expect(r.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('fails closed with missing auth config', async () => {
    const r = await app.request('/api/me', { headers }, { APP_ENV: 'test' });
    expect(r.status).toBe(503);
  });

  it.each([
    { authStatus: 401 },
    { authStatus: 503 },
    { provider: 'email' },
    { provider: 'github', confirmed: true },
    { anonymous: true },
  ])('rejects unauthorized or invalid upstream state %j', async (options) => {
    const f = upstream(options);
    const r = await app.request('/api/me', { method: 'POST', headers }, env);
    expect(r.status).toBe(options.authStatus === 503 ? 503 : options.authStatus ? 401 : 403);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('accepts verified email accounts through the same profile bootstrap', async () => {
    upstream({ provider: 'email', confirmed: true });
    const response = await app.request('/api/me', { method: 'POST', headers }, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: profile, created: true });
  });

  it('GET does not create a profile; repeated POST creates once and ignores caller IDs', async () => {
    upstream();
    expect((await app.request('/api/me', { headers }, env)).status).toBe(404);
    const request = () =>
      app.request(
        '/api/me',
        { method: 'POST', headers, body: JSON.stringify({ id: 'spoofed' }) },
        env,
      );
    const first = await request();
    expect(await first.json()).toEqual({ data: profile, created: true });
    const second = await request();
    expect(await second.json()).toEqual({ data: profile, created: false });
    expect(first.headers.get('cache-control')).toBe('no-store');
  });

  it('validates display name and denies extra fields', async () => {
    upstream();
    await app.request('/api/me', { method: 'POST', headers }, env);
    const patch = (body: object) =>
      app.request('/api/me', { method: 'PATCH', headers, body: JSON.stringify(body) }, env);
    expect((await patch({ display_name: ' ' })).status).toBe(400);
    expect((await patch({ display_name: 'Vamshi', id: 'spoofed' })).status).toBe(400);
    expect(await (await patch({ display_name: '  Vamshi ' })).json()).toEqual({
      data: { ...profile, display_name: 'Vamshi' },
      created: false,
    });
  });
});
