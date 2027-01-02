export const avatarMaxBytes = 350_000;
export const avatarSize = 512;
export const avatarColors = ['forest', 'clay', 'plum', 'ocean', 'gold'] as const;
export type AvatarColor = (typeof avatarColors)[number];

/** Check the bounded RIFF container, not a substitute for an image decoder. */
export function isWebp(bytes: ArrayBuffer, maxBytes = avatarMaxBytes): boolean {
  if (bytes.byteLength < 20 || bytes.byteLength > maxBytes) return false;
  const view = new DataView(bytes);
  const tag = (offset: number) => String.fromCharCode(...new Uint8Array(bytes, offset, 4));
  return (
    tag(0) === 'RIFF' &&
    view.getUint32(4, true) === bytes.byteLength - 8 &&
    tag(8) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(tag(12))
  );
}
