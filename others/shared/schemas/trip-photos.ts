import { z } from 'zod';
import { isWebp } from './avatar';

export const tripPhotoMaxBytes = 500_000;
export const tripPhotoMaxSide = 1600;
export const tripPhotoSlots = Array.from(
  { length: 12 },
  (_, i) => String(i + 1).padStart(2, '0') + '.webp',
);
export const tripPhotoSlotSchema = z.string().regex(/^(0[1-9]|1[0-2])\.webp$/);
export const tripPhotoSchema = z.object({
  id: z.uuid(),
  slot: tripPhotoSlotSchema,
  created_at: z.string(),
  can_delete: z.boolean(),
});
export const tripGallerySchema = z.object({
  can_upload: z.boolean(),
  photos: z.array(tripPhotoSchema).max(tripPhotoSlots.length),
});
export type TripPhoto = z.infer<typeof tripPhotoSchema>;
export type TripGallery = z.infer<typeof tripGallerySchema>;

export function isTripPhoto(bytes: ArrayBuffer): boolean {
  return isWebp(bytes, tripPhotoMaxBytes);
}
