import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';
import { avatarMaxBytes } from '../../shared/schemas/avatar';

const id = '10000000-0000-4000-8000-000000000001';
const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'image/webp' };

afterEach(() => vi.restoreAllMocks());

function mockStorage(deactivated = false) {
  const bytes = new Uint8Array(24);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  new DataView(bytes.buffer).setUint32(4, 16, true);
  bytes.set(new TextEncoder().encode('WEBPVP8 '), 8);
  let exists = true;
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    if (url.pathname === '/auth/v1/user') {
      return Response.json({
        id,
        aud: 'authenticated',
        app_metadata: { provider: 'google' },
        user_metadata: {},
        created_at: '2027-01-01T00:00:00Z',
      });
    }
    if (url.pathname === '/rest/v1/profiles') {
      expect(url.searchParams.get('id')).toBe('eq.' + id);
      return Response.json([{ id, deleted_at: deactivated ? '2027-01-01' : null }]);
    }
    expect(new Headers(init?.headers).get('authorization')).toBe(headers.Authorization);
    if (url.pathname.includes('/object/list/profile-avatars')) {
      expect(JSON.parse(String(init?.body)).prefix).toBe(id);
      return Response.json(exists ? [{ name: 'avatar.webp' }] : []);
    }
    if (init?.method === 'DELETE') {
      expect(JSON.parse(String(init.body)).prefixes).toEqual([id + '/avatar.webp']);
      exists = false;
      return Response.json([]);
    }
    expect(url.pathname.endsWith('/profile-avatars/' + id + '/avatar.webp')).toBe(true);
    if (init?.method === 'POST') {
      exists = true;
      return Response.json({ Key: 'profile-avatars/' + id + '/avatar.webp', Id: id });
    }
    return new Response(bytes, { headers: { 'Content-Type': 'image/webp' } });
  });
  return { spy, bytes };
}

describe('Private avatar API', () => {
  it('reads, replaces and removes only the verified caller photo', async () => {
    const { bytes } = mockStorage();
    const read = await app.request('/api/me/avatar?user_id=spoofed', { headers }, env);
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/webp');
    expect(read.headers.get('cache-control')).toBe('no-store');
    expect(
      (await app.request('/api/me/avatar', { method: 'PUT', headers, body: bytes }, env)).status,
    ).toBe(204);
    expect((await app.request('/api/me/avatar', { method: 'DELETE', headers }, env)).status).toBe(
      204,
    );
    expect((await app.request('/api/me/avatar', { headers }, env)).status).toBe(404);
  });

  it('rejects deleted profiles before accessing storage', async () => {
    const { spy } = mockStorage(true);
    expect((await app.request('/api/me/avatar', { headers }, env)).status).toBe(403);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed and oversized photos', async () => {
    mockStorage();
    expect(
      (await app.request('/api/me/avatar', { method: 'PUT', headers, body: 'not a photo' }, env))
        .status,
    ).toBe(400);
    expect(
      (
        await app.request(
          '/api/me/avatar',
          {
            method: 'PUT',
            headers: { ...headers, 'Content-Length': String(avatarMaxBytes + 1) },
            body: new Uint8Array(avatarMaxBytes + 1),
          },
          env,
        )
      ).status,
    ).toBe(413);
  });
});
