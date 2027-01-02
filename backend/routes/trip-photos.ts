import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import {
  isTripPhoto,
  tripGallerySchema,
  tripPhotoMaxBytes,
  tripPhotoSlotSchema,
  tripPhotoSlots,
} from '../../others/shared/schemas/trip-photos';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const tripPhotos = new Hono<{ Bindings: WorkerBindings }>();
type AppContext = Context<{ Bindings: WorkerBindings }>;

async function galleryAccess(c: AppContext) {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = z.uuid().safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 400, 'INVALID_WORKSPACE', 'Invalid trip.');
  const result = await auth.client.rpc('list_trip_photos', { p_workspace_id: id.data });
  if (result.error?.code === '42501')
    return apiFail(c, 403, 'FORBIDDEN', 'Current trip membership is required.');
  const gallery = tripGallerySchema.safeParse(result.data);
  if (result.error || !gallery.success)
    return apiFail(c, 503, 'GALLERY_UNAVAILABLE', 'Could not load the trip gallery.');
  return { ...auth, id: id.data.toLowerCase(), gallery: gallery.data };
}

tripPhotos.get('/:id/travel/photos', async (c) => {
  const access = await galleryAccess(c);
  return access instanceof Response ? access : c.json({ data: access.gallery });
});

tripPhotos.post(
  '/:id/travel/photos',
  bodyLimit({
    maxSize: tripPhotoMaxBytes,
    onError: (c) =>
      c.json({ error: { code: 'PHOTO_TOO_LARGE', message: 'Photo exceeds 500 KB.' } }, 413),
  }),
  async (c) => {
    const access = await galleryAccess(c);
    if (access instanceof Response) return access;
    if (!access.gallery.can_upload) return apiFail(c, 403, 'FORBIDDEN', 'This trip is read-only.');
    const bytes =
      c.req.header('Content-Type') === 'image/webp'
        ? await c.req.arrayBuffer().catch(() => null)
        : null;
    if (!bytes || !isTripPhoto(bytes))
      return apiFail(c, 400, 'INVALID_PHOTO', 'Choose a valid WebP photo.');
    const occupied = new Set(access.gallery.photos.map((p) => p.slot));
    const slot = tripPhotoSlots.find((s) => !occupied.has(s));
    if (!slot) return apiFail(c, 409, 'GALLERY_FULL', 'This trip already has 12 photos.');
    const result = await access.client.storage
      .from('trip-photos')
      .upload(access.id + '/' + slot, bytes, {
        upsert: false,
        contentType: 'image/webp',
        cacheControl: '0',
      });
    if (result.error) {
      // Never overwrite a slot if another member uploaded after the listing.
      return apiFail(
        c,
        409,
        'PHOTO_NOT_SAVED',
        'Photo was not saved. Refresh the gallery and try again.',
      );
    }
    return c.body(null, 201);
  },
);

tripPhotos.on(['GET', 'DELETE'], '/:id/travel/photos/:slot/:photoId', async (c) => {
  const access = await galleryAccess(c);
  if (access instanceof Response) return access;
  const slot = tripPhotoSlotSchema.safeParse(c.req.param('slot'));
  const photoId = z.uuid().safeParse(c.req.param('photoId'));
  if (!slot.success || !photoId.success) return apiFail(c, 400, 'INVALID_PHOTO', 'Invalid photo.');
  const photo = access.gallery.photos.find(
    (item) => item.slot === slot.data && item.id === photoId.data,
  );
  if (!photo) return apiFail(c, 404, 'PHOTO_NOT_FOUND', 'This photo is no longer in the gallery.');
  const bucket = access.client.storage.from('trip-photos');
  const path = access.id + '/' + slot.data;
  if (c.req.method === 'DELETE') {
    if (!photo.can_delete) return apiFail(c, 403, 'FORBIDDEN', 'You cannot remove this photo.');
    const result = await bucket.remove([path]);
    if (result.error || !result.data?.length)
      return apiFail(c, 409, 'PHOTO_NOT_REMOVED', 'Photo was not removed. Refresh and try again.');
    return c.body(null, 204);
  }
  const result = await bucket.download(path);
  if (result.error || !result.data || result.data.size > tripPhotoMaxBytes)
    return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not load this photo.');
  const bytes = await result.data.arrayBuffer();
  if (!isTripPhoto(bytes))
    return apiFail(c, 503, 'PHOTO_UNAVAILABLE', 'Could not load this photo.');
  return c.body(bytes, 200, { 'Content-Type': 'image/webp' });
});
