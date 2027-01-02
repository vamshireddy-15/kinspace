import { Camera, ImagePlus, LockKeyhole, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  tripGallerySchema,
  tripPhotoMaxBytes,
  tripPhotoMaxSide,
  tripPhotoSlots,
  type TripGallery as Gallery,
  type TripPhoto,
} from '../../../others/shared/schemas/trip-photos';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { prepareWebpPhoto } from '@/lib/prepare-photo';
import './gallery.css';

async function request(url: string, token: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    signal: options.signal ?? AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + token, ...options.headers },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(payload?.error?.message ?? 'Could not load the photo gallery.');
  }
  return response;
}

function PhotoTile({
  photo,
  endpoint,
  token,
  busy,
  onRemove,
}: {
  photo: TripPhoto;
  endpoint: string;
  token: string;
  busy: boolean;
  onRemove: (photo: TripPhoto) => Promise<void>;
}) {
  const [source, setSource] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [retry, setRetry] = useState(0);
  const url = `${endpoint}/${photo.slot}/${photo.id}`;
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setSource(null);
    setFailed(false);
    void (async () => {
      try {
        const response = await request(url, token, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        const blob = await response.blob();
        if (blob.type !== 'image/webp' || blob.size > tripPhotoMaxBytes)
          throw new Error('Invalid photo');
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setSource(objectUrl);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, token, retry]);
  const date = new Date(photo.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' });
  return (
    <figure className="trip-photo-tile">
      <Dialog onOpenChange={() => setConfirm(false)}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="trip-photo-thumb"
            aria-label={`View trip photo added ${date}`}
          >
            {source && !failed ? (
              <img src={source} alt={`Trip photo added ${date}`} onError={() => setFailed(true)} />
            ) : (
              <span className="trip-photo-placeholder">
                <Camera size={24} aria-hidden="true" />
                {failed ? 'Photo unavailable' : 'Loading photo'}
              </span>
            )}
          </button>
        </DialogTrigger>
        <DialogContent
          title="Trip photo"
          description={`Added ${date} · shared with current trip members`}
        >
          {source && !failed ? (
            <img className="trip-photo-full" src={source} alt={`Trip photo added ${date}`} />
          ) : (
            <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>
              Retry photo
            </Button>
          )}
          {photo.can_delete && (
            <div className="trip-gallery-actions">
              {confirm ? (
                <>
                  <p role="alert">Remove this photo for everyone in the trip?</p>
                  <Button disabled={busy} onClick={() => void onRemove(photo)}>
                    Remove photo
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
                    Keep photo
                  </Button>
                </>
              ) : (
                <Button variant="outline" disabled={busy} onClick={() => setConfirm(true)}>
                  <Trash2 size={16} /> Remove photo
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <figcaption>{date}</figcaption>
    </figure>
  );
}

export function TripGallery({ token, workspaceId }: { token: string; workspaceId: string }) {
  const endpoint = `/api/workspaces/${workspaceId}/travel/photos`;
  const fileInput = useRef<HTMLInputElement>(null);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadingError, setLoadingError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setGallery(null);
    setLoadingError('');
    void (async () => {
      try {
        const response = await request(endpoint, token, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        const payload = (await response.json()) as { data?: unknown };
        const parsed = tripGallerySchema.parse(payload.data);
        if (!controller.signal.aborted) setGallery(parsed);
      } catch (err) {
        if (!controller.signal.aborted)
          setLoadingError(err instanceof Error ? err.message : 'Gallery unavailable.');
      }
    })();
    return () => controller.abort();
  }, [endpoint, token, revision]);
  useEffect(() => {
    if (!draft) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(draft);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [draft]);

  async function choose(file: File) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setDraft(
        await prepareWebpPhoto(
          file,
          tripPhotoMaxSide,
          tripPhotoMaxSide,
          tripPhotoMaxBytes,
          'contain',
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare photo.');
    } finally {
      setBusy(false);
    }
  }

  async function mutate(photo?: TripPhoto) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(
        photo ? `${endpoint}/${photo.slot}/${photo.id}` : endpoint,
        token,
        photo
          ? { method: 'DELETE' }
          : { method: 'POST', headers: { 'Content-Type': 'image/webp' }, body: draft },
      );
      setDraft(null);
      setMessage(photo ? 'Photo removed.' : 'Photo added to the trip.');
      setRevision((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the gallery.');
      setRevision((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  const full = (gallery?.photos.length ?? 0) >= tripPhotoSlots.length;
  return (
    <Card>
      <div className="trip-gallery-header">
        <div>
          <CardHeading>Trip memories</CardHeading>
          <p className="kit-caption">
            <LockKeyhole size={13} /> Private to current trip members
          </p>
        </div>
        <Button variant="outline" disabled={busy} onClick={() => setRevision((n) => n + 1)}>
          <RefreshCw size={16} /> Refresh
        </Button>
      </div>
      {loadingError ? (
        <Feedback kind="error" title="Gallery unavailable" description={loadingError} />
      ) : !gallery ? (
        <Feedback kind="loading" title="Loading memories" description="Getting the shared album." />
      ) : (
        <>
          <div className="trip-gallery-actions">
            <span className="trip-photo-count">
              {gallery.photos.length} / {tripPhotoSlots.length} photos
            </span>
            {gallery.can_upload && !full && (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void choose(file);
                  }}
                />
                <Button
                  disabled={busy || Boolean(draft)}
                  onClick={() => fileInput.current?.click()}
                >
                  <ImagePlus size={18} /> {busy ? 'Please wait' : 'Add photo'}
                </Button>
              </>
            )}
          </div>
          {!gallery.can_upload && <p className="kit-caption">This gallery is read-only.</p>}
          {full && gallery.can_upload && (
            <p className="kit-caption">Album full. Remove a photo before adding another.</p>
          )}
          {draft && preview && gallery.can_upload && !full && (
            <div className="trip-upload-preview">
              <img src={preview} alt="Photo to share" />
              <div>
                <strong>Ready to share?</strong>
                <p className="kit-caption">
                  Compressed for the album. Only share images you have permission to share.
                </p>
                <div className="trip-gallery-actions">
                  <Button disabled={busy} onClick={() => void mutate()}>
                    Share photo
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          )}
          {gallery.photos.length ? (
            <div className="trip-photo-grid">
              {gallery.photos.map((photo) => (
                <PhotoTile
                  key={photo.id}
                  photo={photo}
                  endpoint={endpoint}
                  token={token}
                  busy={busy}
                  onRemove={mutate}
                />
              ))}
            </div>
          ) : (
            <div className="trip-gallery-empty">
              <Camera size={34} aria-hidden="true" />
              <strong>No memories yet</strong>
              <p>Bring your trip to life with photos from the group.</p>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="kit-caption">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="kit-caption">
          {message}
        </p>
      )}
    </Card>
  );
}
