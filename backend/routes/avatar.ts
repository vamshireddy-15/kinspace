import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { avatarMaxBytes, isWebp } from '../../others/shared/schemas/avatar';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const avatar = new Hono<{ Bindings: WorkerBindings }>();

avatar.on(
  ['GET', 'PUT', 'DELETE'],
  '/',
  bodyLimit({
    maxSize: avatarMaxBytes,
    onError: (c) =>
      c.json(
        { error: { code: 'PHOTO_TOO_LARGE', message: 'Photo exceeds the upload limit.' } },
        413,
      ),
  }),
  async (c) => {
    const auth = await requireVerifiedUser(c);
    if (auth instanceof Response) return auth;
    const { client, user } = auth;
    const profile = await client
      .from('profiles')
      .select('id,deleted_at')
      .eq('id', user.id)
      .maybeSingle();
    if (profile.error)
      return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not verify your profile.');
    if (!profile.data || profile.data.deleted_at)
      return apiFail(c, 403, 'FORBIDDEN', 'An active profile is required.');
    const bucket = client.storage.from('profile-avatars');
    const path = user.id + '/avatar.webp';

    if (c.req.method === 'PUT') {
      if (c.req.header('Content-Type') !== 'image/webp')
        return apiFail(c, 400, 'INVALID_PHOTO', 'Choose a valid image.');
      const bytes = await c.req.arrayBuffer().catch(() => null);
      if (!bytes || !isWebp(bytes))
        return apiFail(c, 400, 'INVALID_PHOTO', 'Choose a valid WebP image.');
      const result = await bucket.upload(path, bytes, {
        upsert: true,
        contentType: 'image/webp',
        cacheControl: '0',
      });
      if (result.error) return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not save your photo.');
      return c.body(null, 204);
    }
    if (c.req.method === 'DELETE') {
      const result = await bucket.remove([path]);
      if (result.error) return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not remove your photo.');
      return c.body(null, 204);
    }
    const result = await bucket.list(user.id, { search: 'avatar.webp', limit: 1 });
    if (result.error) return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not load your photo.');
    if (!result.data.some((item) => item.name === 'avatar.webp')) return c.body(null, 404);
    const downloaded = await bucket.download(path);
    if (downloaded.error || !downloaded.data)
      return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not load your photo.');
    const bytes = await downloaded.data.arrayBuffer();
    if (!isWebp(bytes)) return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not load your photo.');
    return c.body(bytes, 200, { 'Content-Type': 'image/webp' });
  },
);
