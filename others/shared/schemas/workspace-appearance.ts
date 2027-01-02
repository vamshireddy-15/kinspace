import { z } from 'zod';
import { avatarColors, isWebp } from './avatar';

export const workspaceAccentSchema = z.enum(avatarColors);
export type WorkspaceAccent = z.infer<typeof workspaceAccentSchema>;
export const workspaceAccentInputSchema = z
  .object({ accent_color: workspaceAccentSchema })
  .strict();
export const coverMaxBytes = 750_000;
export const coverWidth = 1440;
export const coverHeight = 960;

export function isWorkspaceCover(bytes: ArrayBuffer): boolean {
  return isWebp(bytes, coverMaxBytes);
}
