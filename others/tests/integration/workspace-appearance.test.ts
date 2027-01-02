import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';
import {
  coverMaxBytes,
  isWorkspaceCover,
  workspaceAccentInputSchema,
} from '../../shared/schemas/workspace-appearance';

const user = '10000000-0000-4000-8000-000000000001';
const workspace = '20000000-0000-4000-8000-000000000001';
const path = '/api/workspaces/' + workspace;
const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'image/webp' };
const bytes = new Uint8Array(24);
bytes.set(new TextEncoder().encode('RIFF'), 0);
new DataView(bytes.buffer).setUint32(4, 16, true);
bytes.set(new TextEncoder().encode('WEBPVP8 '), 8);
afterEach(() => vi.restoreAllMocks());

function mockUpstream(role: string | null, archived = false, deleted = false) {
  let exists = true;
  let storageCalls = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    if (url.pathname === '/auth/v1/user')
      return Response.json({
        id: user,
        app_metadata: { provider: 'google' },
        user_metadata: {},
        aud: 'authenticated',
        created_at: '2027-01-01T00:00:00Z',
      });
    if (url.pathname === '/rest/v1/workspace_members') {
      expect(url.searchParams.get('user_id')).toBe('eq.' + user);
      expect(url.searchParams.get('workspace_id')).toBe('eq.' + workspace);
      return Response.json(role ? [{ role, status: 'active', participant_kind: 'member' }] : []);
    }
    if (url.pathname === '/rest/v1/workspaces')
      return Response.json([{ status: archived ? 'archived' : 'active' }]);
    if (url.pathname === '/rest/v1/profiles')
      return Response.json([{ deleted_at: deleted ? '2027-01-01' : null }]);
    if (url.pathname === '/rest/v1/rpc/set_workspace_accent') {
      expect(JSON.parse(String(init?.body))).toEqual({
        p_workspace_id: workspace,
        p_accent_color: 'ocean',
      });
      return Response.json('ocean');
    }
    storageCalls++;
    expect(new Headers(init?.headers).get('authorization')).toBe(headers.Authorization);
    if (url.pathname.includes('/object/list/workspace-covers')) {
      expect(JSON.parse(String(init?.body)).prefix).toBe(workspace);
      return Response.json(exists ? [{ name: 'cover.webp' }] : []);
    }
    if (init?.method === 'DELETE') {
      expect(JSON.parse(String(init.body)).prefixes).toEqual([workspace + '/cover.webp']);
      exists = false;
      return Response.json([]);
    }
    expect(url.pathname.endsWith('/workspace-covers/' + workspace + '/cover.webp')).toBe(true);
    if (init?.method === 'POST') {
      exists = true;
      return Response.json({ Key: 'workspace-covers/' + workspace + '/cover.webp', Id: workspace });
    }
    return new Response(bytes, { headers: { 'Content-Type': 'image/webp' } });
  });
  return () => storageCalls;
}

describe('Workspace appearance', () => {
  it('validates cover containers and a finite accent palette', () => {
    expect(isWorkspaceCover(bytes.buffer)).toBe(true);
    expect(isWorkspaceCover(new ArrayBuffer(coverMaxBytes + 1))).toBe(false);
    expect(workspaceAccentInputSchema.safeParse({ accent_color: 'ocean', id: user }).success).toBe(
      false,
    );
    expect(workspaceAccentInputSchema.safeParse({ accent_color: '#ffffff' }).success).toBe(false);
  });
  it('requires authentication before reading a cover', async () => {
    expect((await app.request(path + '/cover', undefined, env)).status).toBe(401);
  });
  it('allows members to read, but denies member writes and outsider reads', async () => {
    const calls = mockUpstream('member');
    const read = await app.request(path + '/cover', { headers }, env);
    expect(read.status).toBe(200);
    expect(read.headers.get('Cache-Control')).toBe('no-store');
    expect(
      (await app.request(path + '/cover', { method: 'PUT', headers, body: bytes }, env)).status,
    ).toBe(403);
    expect(calls()).toBe(2);
    vi.restoreAllMocks();
    const outside = mockUpstream(null);
    expect((await app.request(path + '/cover', { headers }, env)).status).toBe(403);
    expect(outside()).toBe(0);
  });
  it('lets admins replace, remove and restore a default cover and change the accent', async () => {
    mockUpstream('admin');
    expect(
      (await app.request(path + '/cover', { method: 'PUT', headers, body: bytes }, env)).status,
    ).toBe(204);
    expect((await app.request(path + '/cover', { method: 'DELETE', headers }, env)).status).toBe(
      204,
    );
    expect((await app.request(path + '/cover', { headers }, env)).status).toBe(404);
    expect(
      (
        await app.request(
          path + '/appearance',
          {
            method: 'PATCH',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ accent_color: 'ocean' }),
          },
          env,
        )
      ).status,
    ).toBe(200);
  });
  it('blocks archived mutations and deactivated accounts', async () => {
    const calls = mockUpstream('owner', true);
    expect((await app.request(path + '/cover', { method: 'DELETE', headers }, env)).status).toBe(
      409,
    );
    expect((await app.request(path + '/cover', { headers }, env)).status).toBe(200);
    expect(calls()).toBe(2);
    vi.restoreAllMocks();
    const deactivated = mockUpstream('owner', false, true);
    expect((await app.request(path + '/cover', { headers }, env)).status).toBe(403);
    expect(deactivated()).toBe(0);
  });
  it('rejects invalid and oversized uploads', async () => {
    const calls = mockUpstream('owner');
    expect(
      (await app.request(path + '/cover', { method: 'PUT', headers, body: 'not webp' }, env))
        .status,
    ).toBe(400);
    expect(
      (
        await app.request(
          path + '/cover',
          {
            method: 'PUT',
            headers: { ...headers, 'Content-Length': String(coverMaxBytes + 1) },
            body: new Uint8Array(coverMaxBytes + 1),
          },
          env,
        )
      ).status,
    ).toBe(413);
    expect(calls()).toBe(0);
  });
});
