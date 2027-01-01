import { Camera, Download, ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  avatarMaxBytes,
  avatarSize,
  type AvatarColor,
} from '../../../others/shared/schemas/avatar';
import { Button } from '@/components/ui/button';
import './profile.css';

async function preparePhoto(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10_000_000) {
    throw new Error('Choose a JPEG, PNG or WebP image under 10 MB.');
  }
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 20_000_000)
      throw new Error('Choose an image under 20 megapixels.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = avatarSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable.');
    const side = Math.min(image.width, image.height);
    ctx.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      avatarSize,
      avatarSize,
    );
    for (const quality of [0.88, 0.72, 0.55]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality),
      );
      if (blob?.type === 'image/webp' && blob.size <= avatarMaxBytes) return blob;
    }
    throw new Error('Could not compress the photo. Try a smaller image.');
  } finally {
    image.close();
  }
}

export function AvatarEditor({
  token,
  name,
  color,
}: {
  token: string;
  name: string;
  color: AvatarColor;
}) {
  const [saved, setSaved] = useState<Blob | null>(null);
  const [draft, setDraft] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const image = draft ?? saved;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      setBusy(true);
      setError('');
      try {
        const response = await fetch('/api/me/avatar', {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok && response.status !== 404) throw new Error('Could not load your photo.');
        const photo = response.ok ? await response.blob() : null;
        if (!controller.signal.aborted) setSaved(photo);
      } catch {
        if (!controller.signal.aborted) setError('Could not load your photo. Try again.');
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    })();
    return () => controller.abort();
  }, [token, retry]);

  useEffect(() => {
    if (!image) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image]);

  async function choose(file: File) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setDraft(await preparePhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read this image.');
    } finally {
      setBusy(false);
    }
  }

  async function mutate(method: 'PUT' | 'DELETE') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/me/avatar', {
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          ...(method === 'PUT' ? { 'Content-Type': 'image/webp' } : {}),
        },
        body: method === 'PUT' ? draft : null,
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error('Photo could not be updated. Please retry.');
      setSaved(method === 'PUT' ? draft : null);
      setDraft(null);
      setMessage(method === 'PUT' ? 'Photo saved.' : 'Photo removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo update failed.');
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!saved) return;
    const downloadUrl = URL.createObjectURL(saved);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = 'kinspace-profile.webp';
    link.click();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase() || 'K';
  return (
    <section className="profile-photo">
      <div className="profile-photo-visual">
        <div className="profile-portrait" data-color={color}>
          {url ? (
            <img src={url} alt="Your profile photo" />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </div>
        <span className="profile-camera" aria-hidden="true">
          <Camera size={16} />
        </span>
      </div>
      <div className="profile-photo-content">
        <h3>Profile photo</h3>
        <p className="kit-caption">
          Make it yours. Photos stay private to your account. JPEG, PNG or WebP; automatically
          cropped to a square.
        </p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void choose(file);
          }}
        />
        <div className="profile-photo-actions">
          {draft ? (
            <>
              <Button type="button" loading={busy} onClick={() => void mutate('PUT')}>
                Save photo
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setDraft(null)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                <ImagePlus size={16} /> {saved ? 'Change photo' : 'Choose photo'}
              </Button>
              {saved && (
                <>
                  <Button type="button" variant="outline" disabled={busy} onClick={download}>
                    <Download size={16} /> Download
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void mutate('DELETE')}
                  >
                    <Trash2 size={16} /> Remove
                  </Button>
                </>
              )}
            </>
          )}
          {error && !draft && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry
            </Button>
          )}
        </div>
        {draft && <p className="kit-caption">Preview only · Save photo to apply.</p>}
        {error && (
          <p className="ws-inline-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="kit-caption" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
