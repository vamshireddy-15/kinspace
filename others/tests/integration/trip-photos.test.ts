import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';
import {
  tripPhotoMaxBytes,
  tripPhotoSlots,
  tripPhotoSlotSchema,
} from '../../shared/schemas/trip-photos';

const user = '10000000-0000-4000-8000-000000000001';
const workspace = '20000000-0000-4000-8000-000000000001';
const photoId = '30000000-0000-4000-8000-000000000001';
const path = `/api/workspaces/${workspace}/travel/photos`;
const photoPath = `${path}/01.webp/${photoId}`;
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
const photo = {
  id: photoId,
  slot: '01.webp',
  created_at: '2027-01-02T00:00:00Z',
  can_delete: true,
};
afterEach(() => vi.restoreAllMocks());

function mock({
  denied = false,
  archived = false,
  canDelete = true,
  full = false,
  conflict = false,
}: {
  denied?: boolean;
  archived?: boolean;
  canDelete?: boolean;
  full?: boolean;
  conflict?: boolean;
} = {}) {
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
        created_at: '2027-01-02T00:00:00Z',
      });
    if (url.pathname === '/rest/v1/rpc/list_trip_photos') {
      expect(JSON.parse(String(init?.body))).toEqual({ p_workspace_id: workspace });
      return denied
        ? Response.json({ code: '42501', message: 'FORBIDDEN' }, { status: 403 })
        : Response.json({
            can_upload: !archived,
            photos: full
              ? tripPhotoSlots.map((slot) => ({ ...photo, slot }))
              : [{ ...photo, can_delete: !archived && canDelete }],
          });
    }
    storageCalls++;
    expect(new Headers(init?.headers).get('authorization')).toBe(headers.Authorization);
    if (init?.method === 'POST') {
      expect(url.pathname.endsWith(`/trip-photos/${workspace}/02.webp`)).toBe(true);
      expect(new Headers(init.headers).get('x-upsert')).toBe('false');
      return conflict
        ? Response.json({ message: 'Already exists' }, { status: 409 })
        : Response.json({ Key: `trip-photos/${workspace}/02.webp`, Id: photoId });
    }
    if (init?.method === 'DELETE') {
      expect(JSON.parse(String(init.body)).prefixes).toEqual([`${workspace}/01.webp`]);
      return Response.json([{ name: `${workspace}/01.webp` }]);
    }
    expect(url.pathname.endsWith(`/trip-photos/${workspace}/01.webp`)).toBe(true);
    return new Response(bytes, { headers: { 'Content-Type': 'image/webp' } });
  });
  return () => storageCalls;
}

describe('Trip photos', () => {
  it('has precisely twelve safe slots', () => {
    expect(tripPhotoSlots).toHaveLength(12);
    expect(tripPhotoSlots.every((s) => tripPhotoSlotSchema.safeParse(s).success)).toBe(true);
    expect(tripPhotoSlotSchema.safeParse('13.webp').success).toBe(false);
    expect(tripPhotoSlotSchema.safeParse('../01.webp').success).toBe(false);
  });
  it('requires auth and rejects nonmember listing and download', async () => {
    expect((await app.request(path, undefined, env)).status).toBe(401);
    const calls = mock({ denied: true });
    expect((await app.request(path, { headers }, env)).status).toBe(403);
    expect((await app.request(photoPath, { headers }, env)).status).toBe(403);
    expect(calls()).toBe(0);
  });
  it('lists metadata without caching and returns bytes for a current photo', async () => {
    mock();
    const listing = await app.request(path, { headers }, env);
    expect(await listing.json()).toEqual({ data: { can_upload: true, photos: [photo] } });
    const response = await app.request(photoPath, { headers }, env);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Type')).toBe('image/webp');
  });
  it('uploads without replacement and refuses conflicting uploads', async () => {
    mock();
    expect((await app.request(path, { method: 'POST', headers, body: bytes }, env)).status).toBe(
      201,
    );
    vi.restoreAllMocks();
    mock({ conflict: true });
    expect((await app.request(path, { method: 'POST', headers, body: bytes }, env)).status).toBe(
      409,
    );
  });
  it('rejects a full album and oversized or invalid photos', async () => {
    const calls = mock({ full: true });
    expect((await app.request(path, { method: 'POST', headers, body: bytes }, env)).status).toBe(
      409,
    );
    expect(
      (await app.request(path, { method: 'POST', headers, body: 'not webp' }, env)).status,
    ).toBe(400);
    expect(
      (
        await app.request(
          path,
          {
            method: 'POST',
            headers: { ...headers, 'Content-Length': String(tripPhotoMaxBytes + 1) },
            body: new Uint8Array(tripPhotoMaxBytes + 1),
          },
          env,
        )
      ).status,
    ).toBe(413);
    expect(calls()).toBe(0);
  });
  it('rejects archived mutations, unauthorized deletion and stale IDs', async () => {
    const calls = mock({ archived: true });
    expect((await app.request(path, { method: 'POST', headers, body: bytes }, env)).status).toBe(
      403,
    );
    expect((await app.request(photoPath, { method: 'DELETE', headers }, env)).status).toBe(403);
    expect(calls()).toBe(0);
    vi.restoreAllMocks();
    const memberCalls = mock({ canDelete: false });
    expect((await app.request(photoPath, { method: 'DELETE', headers }, env)).status).toBe(403);
    expect(
      (await app.request(`${path}/01.webp/${user}`, { method: 'DELETE', headers }, env)).status,
    ).toBe(404);
    expect(memberCalls()).toBe(0);
    vi.restoreAllMocks();
    mock();
    expect((await app.request(photoPath, { method: 'DELETE', headers }, env)).status).toBe(204);
  });
});
