/** Decode and resize a user-selected raster photo, then re-encode without metadata. */
export async function prepareWebpPhoto(
  file: File,
  width: number,
  height: number,
  maxBytes: number,
  fit: 'cover' | 'contain' = 'cover',
): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10_000_000)
    throw new Error('Choose a JPEG, PNG or WebP image under 10 MB.');
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 20_000_000)
      throw new Error('Choose an image under 20 megapixels.');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, width / image.width, height / image.height);
    canvas.width = fit === 'contain' ? Math.max(1, Math.round(image.width * scale)) : width;
    canvas.height = fit === 'contain' ? Math.max(1, Math.round(image.height * scale)) : height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable.');
    const aspect = width / height;
    const cropWidth =
      fit === 'contain' ? image.width : Math.min(image.width, image.height * aspect);
    const cropHeight =
      fit === 'contain' ? image.height : Math.min(image.height, image.width / aspect);
    ctx.drawImage(
      image,
      (image.width - cropWidth) / 2,
      (image.height - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    for (const quality of [0.88, 0.72, 0.55, 0.4]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality),
      );
      if (blob?.type === 'image/webp' && blob.size <= maxBytes) return blob;
    }
    throw new Error('Could not compress the photo. Try a smaller image.');
  } finally {
    image.close();
  }
}
